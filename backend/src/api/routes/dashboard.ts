import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";

export async function dashboardRoutes(app: FastifyInstance) {
  // GET /dashboard
  app.get(
    "/",
    {
      schema: {
        summary: "Resumen general de todos los símbolos monitorizados",
        tags: ["Dashboard"],
      },
    },
    async () => {
      const symbols = await prisma.symbol.findMany({
        where: { active: true },
        orderBy: { symbol: "asc" },
      });

      const result = await Promise.all(
        symbols.map(async (s) => {
          // Última cotización
          const lastQuote = await prisma.stock.findFirst({
            where: { symbol: s.symbol },
            orderBy: { timestamp: "desc" },
            select: { close: true, timestamp: true },
          });

          // Último dividendo
          const lastDividend = await prisma.dividend.findFirst({
            where: { symbol: s.symbol },
            orderBy: { exDate: "desc" },
            select: { amount: true, exDate: true },
          });

          const multiplier: Record<string, number> = {
            monthly: 12,
            quarterly: 4,
            semiannual: 2,
            annual: 1,
          };
          const mult = multiplier[s.frequency ?? ""] ?? 4;
          const annualDividend = lastDividend ? Number(lastDividend.amount) * mult : null;
          const price = lastQuote ? Number(lastQuote.close) : null;
          const yieldPct =
            annualDividend && price ? Math.round((annualDividend / price) * 10000) / 100 : null;

          return {
            symbol: s.symbol,
            name: s.name,
            sector: s.sector,
            currency: s.currency ?? "USD",
            price,
            lastUpdated: lastQuote?.timestamp ?? null,
            peRatio: s.peRatio ? Number(s.peRatio) : null,
            beta: s.beta ? Number(s.beta) : null,
            marketCap: s.marketCap ? Number(s.marketCap) : null,
            frequency: s.frequency,
            lastDividend: lastDividend ? Number(lastDividend.amount) : null,
            lastExDate: lastDividend?.exDate ?? null,
            annualDividend,
            yieldPct,
          };
        }),
      );

      return result;
    },
  );
}
