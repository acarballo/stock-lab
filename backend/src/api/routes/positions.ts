import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import { getEurRate } from "../../services/currency";
import type { Position } from "../../generated/prisma/client.js";

type PositionType = "BUY" | "SELL";

interface GroupedPosition {
  symbol: string;
  totalShares: number;
  totalInvestedEur: number;
  totalRecoveredEur: number;
  totalCost: number;
  buys: number;
  sells: number;
}

interface PositionBody {
  symbol: string;
  type: PositionType;
  purchaseDate: string;
  shares: number;
  pricePerShare: number;
  amountEur: number;
  operationCost: number;
  notes?: string;
}

const positionBodySchema = {
  type: "object",
  required: [
    "symbol",
    "type",
    "purchaseDate",
    "shares",
    "pricePerShare",
    "amountEur",
    "operationCost",
  ],
  properties: {
    symbol: {
      type: "string",
      minLength: 1,
      maxLength: 10,
      description: "Código del símbolo (ej: AAPL)",
    },
    type: { type: "string", enum: ["BUY", "SELL"], description: "Tipo de operación" },
    purchaseDate: {
      type: "string",
      format: "date",
      description: "Fecha de la operación (YYYY-MM-DD)",
    },
    shares: { type: "number", exclusiveMinimum: 0, description: "Número de títulos" },
    pricePerShare: {
      type: "number",
      minimum: 0,
      description: "Precio por acción en EUR",
    },
    amountEur: { type: "number", minimum: 0, description: "Importe total en EUR" },
    operationCost: {
      type: "number",
      minimum: 0,
      description: "Coste de la operación en EUR",
    },
    notes: { type: "string", maxLength: 500, description: "Notas opcionales" },
  },
} as const;

function signedShares(rows: { type: string; shares: unknown }[]): number {
  return rows.reduce(
    (total, row) => (row.type === "BUY" ? total + Number(row.shares) : total - Number(row.shares)),
    0,
  );
}

export async function positionRoutes(app: FastifyInstance) {
  // GET /positions
  app.get(
    "/",
    {
      schema: {
        summary: "Lista todas las operaciones de cartera",
        tags: ["Positions"],
        querystring: {
          type: "object",
          properties: {
            type: { type: "string", enum: ["BUY", "SELL"], description: "Filtrar por tipo" },
          },
        },
      },
    },
    async (req) => {
      const { type } = req.query as { type?: PositionType };

      const positions = await prisma.position.findMany({
        where: type ? { type } : undefined,
        orderBy: [{ symbol: "asc" }, { purchaseDate: "asc" }],
      });

      return positions.map(mapPosition);
    },
  );

  // GET /positions/summary
  app.get(
    "/summary",
    {
      schema: {
        summary: "Resumen de cartera agrupado por símbolo con valor actual y P&L",
        tags: ["Positions"],
      },
    },
    async () => {
      const positions = await prisma.position.findMany({
        orderBy: { symbol: "asc" },
      });

      // Agrupar por símbolo
      const grouped = positions.reduce(
        (acc, p) => {
          if (!acc[p.symbol]) {
            acc[p.symbol] = {
              symbol: p.symbol,
              totalShares: 0,
              totalInvestedEur: 0, // Solo compras
              totalRecoveredEur: 0, // Solo ventas
              totalCost: 0,
              buys: 0,
              sells: 0,
            };
          }

          const shares = Number(p.shares);
          const amount = Number(p.amountEur);
          const cost = Number(p.operationCost);

          if (p.type === "BUY") {
            acc[p.symbol].totalShares += shares;
            acc[p.symbol].totalInvestedEur += amount;
            acc[p.symbol].totalCost += cost;
            acc[p.symbol].buys += 1;
          } else {
            acc[p.symbol].totalShares -= shares;
            acc[p.symbol].totalRecoveredEur += amount;
            acc[p.symbol].totalCost += cost; // Las comisiones suman siempre
            acc[p.symbol].sells += 1;
          }

          return acc;
        },
        {} as Record<string, GroupedPosition>,
      );

      // Enriquecer con precio actual y calcular P&L (consultas por lotes, sin N+1)
      const groupedList = Object.values(grouped);
      const symbolCodes = groupedList.map((g) => g.symbol);

      const [symbolRows, quoteMax, dividendGroups] = await Promise.all([
        prisma.symbol.findMany({
          where: { symbol: { in: symbolCodes } },
          select: { symbol: true, name: true, currency: true },
        }),
        prisma.stock.groupBy({
          by: ["symbol"],
          where: { symbol: { in: symbolCodes } },
          _max: { timestamp: true },
        }),
        prisma.dividendReceived.groupBy({
          by: ["symbol"],
          where: { symbol: { in: symbolCodes } },
          _sum: { netAmountEur: true },
          _count: { id: true },
          _max: { paymentDate: true },
        }),
      ]);

      const quoteFilters = quoteMax.flatMap((q) =>
        q._max.timestamp ? [{ symbol: q.symbol, timestamp: q._max.timestamp }] : [],
      );
      const paymentFilters = dividendGroups.flatMap((d) =>
        d._max.paymentDate ? [{ symbol: d.symbol, paymentDate: d._max.paymentDate }] : [],
      );

      const [latestQuotes, lastDividendRows] = await Promise.all([
        quoteFilters.length
          ? prisma.stock.findMany({
              where: { OR: quoteFilters },
              select: { symbol: true, close: true },
            })
          : [],
        paymentFilters.length
          ? prisma.dividendReceived.findMany({
              where: { OR: paymentFilters },
              select: { symbol: true, netAmountEur: true, paymentDate: true },
            })
          : [],
      ]);

      const currencyBySymbol = new Map(symbolRows.map((s) => [s.symbol, s.currency ?? "USD"]));
      const nameBySymbol = new Map(symbolRows.map((s) => [s.symbol, s.name]));
      const quoteBySymbol = new Map(latestQuotes.map((q) => [q.symbol, q]));
      const dividendsBySymbol = new Map(dividendGroups.map((d) => [d.symbol, d]));
      const lastDividendBySymbol = new Map(lastDividendRows.map((d) => [d.symbol, d]));

      // Precargar una sola vez la tasa de cada divisa presente en la cartera
      const rateCache = new Map<string, number | null>();
      const currencies = new Set(groupedList.map((g) => currencyBySymbol.get(g.symbol) ?? "USD"));
      currencies.add("USD");
      await Promise.all([...currencies].map((currency) => getEurRate(currency, rateCache)));

      const result = groupedList.map((g) => {
        const currency = currencyBySymbol.get(g.symbol) ?? "USD";
        const lastQuote = quoteBySymbol.get(g.symbol);
        const dividendGroup = dividendsBySymbol.get(g.symbol);
        const lastDividendReceived = lastDividendBySymbol.get(g.symbol);

        const eurRate = rateCache.get(currency) ?? null;
        const usdEurRate = rateCache.get("USD") ?? null;

        const totalDivEur = Number(dividendGroup?._sum.netAmountEur ?? 0);
        const divPayments = dividendGroup?._count.id ?? 0;
        const yieldReal =
          g.totalInvestedEur > 0
            ? Math.round((totalDivEur / g.totalInvestedEur) * 10000) / 100
            : null;

        const currentPriceRaw = lastQuote ? Number(lastQuote.close) : null;

        const currentPriceEur =
          currentPriceRaw !== null && eurRate !== null ? currentPriceRaw * eurRate : null;

        // Valor actual de las acciones que quedan en cartera
        const currentValueEur =
          currentPriceEur !== null && g.totalShares > 0 ? g.totalShares * currentPriceEur : null;

        // Coste neto = lo invertido - lo recuperado con ventas + comisiones
        const netInvestedEur = g.totalInvestedEur - g.totalRecoveredEur + g.totalCost;

        // P&L = valor actual - coste neto
        const plEur = currentValueEur !== null ? currentValueEur - netInvestedEur : null;

        const plPct =
          plEur !== null && netInvestedEur > 0
            ? Math.round((plEur / netInvestedEur) * 10000) / 100
            : null;

        const totalReturnEur = (plEur ?? 0) + totalDivEur;
        const totalReturnPct =
          netInvestedEur > 0 ? Math.round((totalReturnEur / netInvestedEur) * 10000) / 100 : null;

        return {
          symbol: g.symbol,
          name: nameBySymbol.get(g.symbol) ?? null,
          buys: g.buys,
          sells: g.sells,
          totalShares: Math.round(g.totalShares * 10000) / 10000,
          totalInvestedEur: Math.round(g.totalInvestedEur * 100) / 100,
          totalRecoveredEur: Math.round(g.totalRecoveredEur * 100) / 100,
          totalCost: Math.round(g.totalCost * 100) / 100,
          netInvestedEur: Math.round(netInvestedEur * 100) / 100,
          currency,
          currentPriceRaw,
          currentPriceEur:
            currentPriceEur !== null ? Math.round(currentPriceEur * 100) / 100 : null,
          eurRate,
          usdEurRate,
          currentValueEur:
            currentValueEur !== null ? Math.round(currentValueEur * 100) / 100 : null,
          plEur: plEur !== null ? Math.round(plEur * 100) / 100 : null,
          plPct,
          fullySold: g.totalShares <= 0,
          totalDivEur: Math.round(totalDivEur * 100) / 100,
          divPayments,
          lastDivEur: lastDividendReceived
            ? Math.round(Number(lastDividendReceived.netAmountEur) * 100) / 100
            : null,
          lastDivDate: lastDividendReceived?.paymentDate ?? null,
          yieldReal,
          totalReturnEur: Math.round(totalReturnEur * 100) / 100,
          totalReturnPct,
        };
      });

      return result.sort((a, b) => a.symbol.localeCompare(b.symbol));
    },
  );

  // GET /positions/:symbol
  app.get(
    "/:symbol",
    {
      schema: {
        summary: "Operaciones de un símbolo concreto",
        tags: ["Positions"],
        params: {
          type: "object",
          properties: {
            symbol: { type: "string" },
          },
          required: ["symbol"],
        },
      },
    },
    async (req, reply) => {
      const { symbol } = req.params as { symbol: string };

      const positions = await prisma.position.findMany({
        where: { symbol: symbol.toUpperCase() },
        orderBy: { purchaseDate: "asc" },
      });

      if (positions.length === 0) {
        return reply.status(404).send({ error: `Sin operaciones para ${symbol}` });
      }

      return positions.map(mapPosition);
    },
  );

  // POST /positions
  app.post(
    "/",
    {
      schema: {
        summary: "Registrar una compra o venta de acciones",
        tags: ["Positions"],
        body: positionBodySchema,
        response: {
          201: { type: "object", additionalProperties: true },
          404: { type: "object", properties: { error: { type: "string" } } },
          400: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const body = req.body as PositionBody;

      const upper = body.symbol.toUpperCase().trim();

      // Verificar que el símbolo existe
      const symbolExists = await prisma.symbol.findUnique({
        where: { symbol: upper },
      });
      if (!symbolExists) {
        return reply.status(404).send({
          error: `El símbolo ${upper} no existe. Añádelo primero con POST /symbols`,
        });
      }

      // Si es venta, verificar que hay suficientes acciones
      if (body.type === "SELL") {
        const allPositions = await prisma.position.findMany({
          where: { symbol: upper },
        });

        const currentShares = allPositions.reduce((total, p) => {
          return p.type === "BUY" ? total + Number(p.shares) : total - Number(p.shares);
        }, 0);

        if (body.shares > currentShares) {
          return reply.status(400).send({
            error: `No tienes suficientes acciones. Tienes ${currentShares} títulos de ${upper}`,
          });
        }
      }

      const position = await prisma.position.create({
        data: {
          symbol: upper,
          type: body.type,
          purchaseDate: new Date(body.purchaseDate),
          shares: body.shares,
          pricePerShare: body.pricePerShare,
          amountEur: body.amountEur,
          operationCost: body.operationCost,
          notes: body.notes ?? null,
        },
      });

      return reply.status(201).send(mapPosition(position));
    },
  );

  // PUT /positions/:id
  app.put(
    "/:id",
    {
      schema: {
        summary: "Editar una compra o venta",
        tags: ["Positions"],
        params: {
          type: "object",
          properties: { id: { type: "number" } },
          required: ["id"],
        },
        body: positionBodySchema,
        response: {
          200: { type: "object", additionalProperties: true },
          404: { type: "object", properties: { error: { type: "string" } } },
          400: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };
      const body = req.body as PositionBody;
      const positionId = Number(id);

      const existing = await prisma.position.findUnique({ where: { id: positionId } });
      if (!existing) {
        return reply.status(404).send({ error: `Operación ${positionId} no encontrada` });
      }

      const upper = body.symbol.toUpperCase().trim();
      const symbolExists = await prisma.symbol.findUnique({ where: { symbol: upper } });
      if (!symbolExists) {
        return reply.status(404).send({
          error: `El símbolo ${upper} no existe. Añádelo primero con POST /symbols`,
        });
      }

      const previousSymbol = existing.symbol;

      if (upper !== previousSymbol) {
        const oldRows = await prisma.position.findMany({
          where: { symbol: previousSymbol, id: { not: positionId } },
        });
        const remainingOld = signedShares(oldRows);

        if (remainingOld < 0) {
          return reply.status(400).send({
            error: `No puedes mover esta operación: ${previousSymbol} quedaría con acciones negativas`,
          });
        }
      }

      const otherRows = await prisma.position.findMany({
        where: { symbol: upper, id: { not: positionId } },
      });
      const remainingNew = signedShares(otherRows);
      const newTotal =
        body.type === "BUY" ? remainingNew + body.shares : remainingNew - body.shares;

      if (newTotal < 0) {
        return reply.status(400).send({
          error: `No tienes suficientes acciones. ${upper} quedaría con ${newTotal} títulos`,
        });
      }

      const position = await prisma.position.update({
        where: { id: positionId },
        data: {
          symbol: upper,
          type: body.type,
          purchaseDate: new Date(body.purchaseDate),
          shares: body.shares,
          pricePerShare: body.pricePerShare,
          amountEur: body.amountEur,
          operationCost: body.operationCost,
          notes: body.notes ?? null,
        },
      });

      return mapPosition(position);
    },
  );

  // DELETE /positions/:id
  app.delete(
    "/:id",
    {
      schema: {
        summary: "Eliminar una operación por ID",
        tags: ["Positions"],
        params: {
          type: "object",
          properties: { id: { type: "number" } },
          required: ["id"],
        },
        response: {
          200: { type: "object", properties: { message: { type: "string" } } },
          404: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };

      const existing = await prisma.position.findUnique({
        where: { id: Number(id) },
      });

      if (!existing) {
        return reply.status(404).send({ error: `Operación ${id} no encontrada` });
      }

      await prisma.position.delete({ where: { id: Number(id) } });
      return { message: `Operación ${id} eliminada correctamente` };
    },
  );
}

// Helper para serializar Decimal a number
function mapPosition(p: Position) {
  return {
    ...p,
    shares: Number(p.shares),
    pricePerShare: Number(p.pricePerShare),
    amountEur: Number(p.amountEur),
    operationCost: Number(p.operationCost),
  };
}
