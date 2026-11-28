import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import { symbolParamSchema, dateRangeSchema } from "../schemas";
import type { Prisma } from "../../generated/prisma/client.js";

export async function quoteRoutes(app: FastifyInstance) {
  // GET /quotes/:symbol
  app.get(
    "/:symbol",
    {
      schema: {
        summary: "Historial de cotizaciones",
        tags: ["Quotes"],
        params: symbolParamSchema,
        querystring: dateRangeSchema,
      },
    },
    async (req, reply) => {
      const { symbol } = req.params as { symbol: string };
      const { from, to, limit } = req.query as {
        from?: string;
        to?: string;
        limit?: number;
      };

      const where: Prisma.StockWhereInput = { symbol: symbol.toUpperCase() };
      if (from || to) {
        where.timestamp = {};
        if (from) where.timestamp.gte = new Date(from);
        if (to) where.timestamp.lte = new Date(to);
      }

      const quotes = await prisma.stock.findMany({
        where,
        orderBy: { timestamp: "desc" },
        take: limit ?? 100,
        select: {
          timestamp: true,
          open: true,
          high: true,
          low: true,
          close: true,
          volume: true,
        },
      });

      if (quotes.length === 0) {
        return reply.status(404).send({ error: `Sin datos para ${symbol}` });
      }

      return quotes.map((q) => ({
        timestamp: q.timestamp,
        open: Number(q.open),
        high: Number(q.high),
        low: Number(q.low),
        close: Number(q.close),
        volume: Number(q.volume),
      }));
    },
  );
}
