import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";

export async function positionRoutes(app: FastifyInstance) {
  // GET /positions — Lista todas las posiciones
  app.get(
    "/",
    {
      schema: {
        summary: "Lista todas las posiciones de cartera",
        tags: ["Positions"],
      },
    },
    async () => {
      const positions = await prisma.position.findMany({
        orderBy: [{ symbol: "asc" }, { purchaseDate: "asc" }],
      });

      return positions.map((p) => ({
        ...p,
        shares: Number(p.shares),
        pricePerShare: Number(p.pricePerShare),
        amountEur: Number(p.amountEur),
        operationCost: Number(p.operationCost),
      }));
    },
  );

  // GET /positions/summary — Resumen agrupado por símbolo
  app.get(
    "/summary",
    {
      schema: {
        summary: "Resumen de cartera agrupado por símbolo con valor actual",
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
              totalAmountEur: 0,
              totalCost: 0,
              purchases: 0,
            };
          }
          acc[p.symbol].totalShares += Number(p.shares);
          acc[p.symbol].totalAmountEur += Number(p.amountEur);
          acc[p.symbol].totalCost += Number(p.operationCost);
          acc[p.symbol].purchases += 1;
          return acc;
        },
        {} as Record<string, any>,
      );

      // Enriquecer con precio actual y calcular P&L
      const result = await Promise.all(
        Object.values(grouped).map(async (g) => {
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

          const currentPriceUsd = lastQuote ? Number(lastQuote.close) : null;
          const usdEurRate = lastForex ? Number(lastForex.rate) : null;
          const currentPriceEur =
            currentPriceUsd && usdEurRate ? currentPriceUsd * usdEurRate : null;

          const currentValueEur = currentPriceEur ? g.totalShares * currentPriceEur : null;

          const totalInvestedEur = g.totalAmountEur + g.totalCost;

          const plEur = currentValueEur ? currentValueEur - totalInvestedEur : null;

          const plPct =
            plEur && totalInvestedEur ? Math.round((plEur / totalInvestedEur) * 10000) / 100 : null;

          return {
            symbol: g.symbol,
            purchases: g.purchases,
            totalShares: Math.round(g.totalShares * 10000) / 10000,
            totalAmountEur: Math.round(g.totalAmountEur * 100) / 100,
            totalCost: Math.round(g.totalCost * 100) / 100,
            totalInvestedEur: Math.round(totalInvestedEur * 100) / 100,
            currentPriceUsd,
            usdEurRate,
            currentValueEur: currentValueEur ? Math.round(currentValueEur * 100) / 100 : null,
            plEur: plEur ? Math.round(plEur * 100) / 100 : null,
            plPct,
          };
        }),
      );

      return result.sort((a, b) => a.symbol.localeCompare(b.symbol));
    },
  );

  // GET /positions/:symbol — Posiciones de un símbolo concreto
  app.get(
    "/:symbol",
    {
      schema: {
        summary: "Posiciones de un símbolo concreto",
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
        return reply.status(404).send({
          error: `Sin posiciones para ${symbol}`,
        });
      }

      return positions.map((p) => ({
        ...p,
        shares: Number(p.shares),
        pricePerShare: Number(p.pricePerShare),
        amountEur: Number(p.amountEur),
        operationCost: Number(p.operationCost),
      }));
    },
  );

  // POST /positions — Registrar una compra
  app.post(
    "/",
    {
      schema: {
        summary: "Registrar una compra de acciones",
        tags: ["Positions"],
        body: {
          type: "object",
          required: [
            "symbol",
            "purchaseDate",
            "shares",
            "pricePerShare",
            "amountEur",
            "operationCost",
          ],
          properties: {
            symbol: { type: "string", description: "Código del símbolo (ej: AAPL)" },
            purchaseDate: {
              type: "string",
              format: "date",
              description: "Fecha de compra (YYYY-MM-DD)",
            },
            shares: { type: "number", description: "Número de títulos comprados" },
            pricePerShare: { type: "number", description: "Precio por acción en USD" },
            amountEur: { type: "number", description: "Importe total de la compra en EUR" },
            operationCost: {
              type: "number",
              description: "Coste de la operación (comisiones) en EUR",
            },
            notes: { type: "string", description: "Notas opcionales" },
          },
        },
        response: {
          201: {
            type: "object",
            properties: {
              id: { type: "number" },
              symbol: { type: "string" },
              purchaseDate: { type: "string" },
              shares: { type: "number" },
              pricePerShare: { type: "number" },
              amountEur: { type: "number" },
              operationCost: { type: "number" },
              notes: { type: "string", nullable: true },
            },
          },
          404: {
            type: "object",
            properties: { error: { type: "string" } },
          },
        },
      },
    },
    async (req, reply) => {
      const body = req.body as {
        symbol: string;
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

      const position = await prisma.position.create({
        data: {
          symbol: upper,
          purchaseDate: new Date(body.purchaseDate),
          shares: body.shares,
          pricePerShare: body.pricePerShare,
          amountEur: body.amountEur,
          operationCost: body.operationCost,
          notes: body.notes ?? null,
        },
      });

      return reply.status(201).send({
        ...position,
        shares: Number(position.shares),
        pricePerShare: Number(position.pricePerShare),
        amountEur: Number(position.amountEur),
        operationCost: Number(position.operationCost),
      });
    },
  );

  // DELETE /positions/:id — Eliminar una compra
  app.delete(
    "/:id",
    {
      schema: {
        summary: "Eliminar una posición por ID",
        tags: ["Positions"],
        params: {
          type: "object",
          properties: {
            id: { type: "number" },
          },
          required: ["id"],
        },
        response: {
          200: {
            type: "object",
            properties: { message: { type: "string" } },
          },
          404: {
            type: "object",
            properties: { error: { type: "string" } },
          },
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };

      const existing = await prisma.position.findUnique({
        where: { id: Number(id) },
      });

      if (!existing) {
        return reply.status(404).send({ error: `Posición ${id} no encontrada` });
      }

      await prisma.position.delete({ where: { id: Number(id) } });
      return { message: `Posición ${id} eliminada correctamente` };
    },
  );
}
