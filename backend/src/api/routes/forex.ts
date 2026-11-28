import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import { dateRangeSchema } from "../schemas";
import type { Prisma } from "../../generated/prisma/client.js";

export async function forexRoutes(app: FastifyInstance) {
  // GET /forex/USD/EUR
  app.get(
    "/:base/:quote",
    {
      schema: {
        summary: "Historial de tipo de cambio entre dos divisas",
        tags: ["Forex"],
        params: {
          type: "object",
          properties: {
            base: { type: "string", description: "Divisa base (ej: USD)" },
            quote: { type: "string", description: "Divisa cotizada (ej: EUR)" },
          },
          required: ["base", "quote"],
        },
        querystring: dateRangeSchema,
      },
    },
    async (req, reply) => {
      const { base, quote } = req.params as { base: string; quote: string };
      const { from, to, limit } = req.query as {
        from?: string;
        to?: string;
        limit?: number;
      };

      const where: Prisma.ExchangeRateWhereInput = {
        base: base.toUpperCase(),
        quote: quote.toUpperCase(),
      };

      if (from || to) {
        where.date = {};
        if (from) where.date.gte = new Date(from);
        if (to) where.date.lte = new Date(to);
      }

      const rates = await prisma.exchangeRate.findMany({
        where,
        orderBy: { date: "desc" },
        take: limit ?? 100,
        select: { date: true, rate: true },
      });

      if (rates.length === 0) {
        return reply.status(404).send({
          error: `Sin datos para el par ${base}/${quote}`,
        });
      }

      return rates.map((r) => ({
        date: r.date,
        rate: Number(r.rate),
      }));
    },
  );
}
