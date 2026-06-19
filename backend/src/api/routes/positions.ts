import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";

type PositionType = "BUY" | "SELL";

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
        {} as Record<string, any>,
      );

      // Enriquecer con precio actual y calcular P&L
      const result = await Promise.all(
        Object.values(grouped).map(async (g) => {
          const symbolData = await prisma.symbol.findUnique({
            where: { symbol: g.symbol },
            select: { currency: true },
          });

          const currency = symbolData?.currency ?? "USD";

          const lastQuote = await prisma.stock.findFirst({
            where: { symbol: g.symbol },
            orderBy: { timestamp: "desc" },
            select: { close: true },
          });

          const lastForex = await prisma.exchangeRate.findFirst({
            where: { base: "USD", quote: "EUR" },
            orderBy: { date: "desc" },
            select: { rate: true },
          });

          const totalDividendsReceived = await prisma.dividendReceived.aggregate({
            where: { symbol: g.symbol },
            _sum: { netAmountEur: true },
            _count: { id: true },
          });

          const lastDividendReceived = await prisma.dividendReceived.findFirst({
            where: { symbol: g.symbol },
            orderBy: { paymentDate: "desc" },
            select: { netAmountEur: true, paymentDate: true },
          });

          const totalDivEur = Number(totalDividendsReceived._sum.netAmountEur ?? 0);
          const divPayments = totalDividendsReceived._count.id;
          const yieldReal =
            g.totalInvestedEur > 0
              ? Math.round((totalDivEur / g.totalInvestedEur) * 10000) / 100
              : null;

          const currentPriceRaw = lastQuote ? Number(lastQuote.close) : null;
          const usdEurRate = lastForex ? Number(lastForex.rate) : null;

          let currentPriceEur: number | null = null;
          if (currentPriceRaw !== null) {
            if (currency === "EUR") {
              currentPriceEur = currentPriceRaw;
            } else if (currency === "GBX") {
              // Buscar GBP/EUR en base de datos
              const gbpForex = await prisma.exchangeRate.findFirst({
                where: { base: "GBP", quote: "EUR" },
                orderBy: { date: "desc" },
                select: { rate: true },
              });
              const gbpEurRate = gbpForex ? Number(gbpForex.rate) : null;
              currentPriceEur = gbpEurRate ? (currentPriceRaw / 100) * gbpEurRate : null;
            } else {
              // USD u otras divisas → convertir con USD/EUR
              currentPriceEur = usdEurRate ? currentPriceRaw * usdEurRate : null;
            }
          }

          // Valor actual de las acciones que quedan en cartera
          const currentValueEur =
            currentPriceEur && g.totalShares > 0 ? g.totalShares * currentPriceEur : null;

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
            buys: g.buys,
            sells: g.sells,
            totalShares: Math.round(g.totalShares * 10000) / 10000,
            totalInvestedEur: Math.round(g.totalInvestedEur * 100) / 100,
            totalRecoveredEur: Math.round(g.totalRecoveredEur * 100) / 100,
            totalCost: Math.round(g.totalCost * 100) / 100,
            netInvestedEur: Math.round(netInvestedEur * 100) / 100,
            currentPriceRaw,
            currentPriceEur: currentPriceEur ? Math.round(currentPriceEur * 100) / 100 : null,
            usdEurRate,
            currentValueEur: currentValueEur ? Math.round(currentValueEur * 100) / 100 : null,
            plEur: plEur ? Math.round(plEur * 100) / 100 : null,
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
        }),
      );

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
        body: {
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
            symbol: { type: "string", description: "Código del símbolo (ej: AAPL)" },
            type: { type: "string", enum: ["BUY", "SELL"], description: "Tipo de operación" },
            purchaseDate: {
              type: "string",
              format: "date",
              description: "Fecha de la operación (YYYY-MM-DD)",
            },
            shares: { type: "number", description: "Número de títulos" },
            pricePerShare: { type: "number", description: "Precio por acción en USD" },
            amountEur: { type: "number", description: "Importe total en EUR" },
            operationCost: { type: "number", description: "Coste de la operación en EUR" },
            notes: { type: "string", description: "Notas opcionales" },
          },
        },
        response: {
          201: { type: "object" },
          404: { type: "object", properties: { error: { type: "string" } } },
          400: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const body = req.body as {
        symbol: string;
        type: PositionType;
        purchaseDate: string;
        shares: number;
        pricePerShare: number;
        amountEur: number;
        operationCost: number;
        notes?: string;
      };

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
function mapPosition(p: any) {
  return {
    ...p,
    shares: Number(p.shares),
    pricePerShare: Number(p.pricePerShare),
    amountEur: Number(p.amountEur),
    operationCost: Number(p.operationCost),
  };
}
