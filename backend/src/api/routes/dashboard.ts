import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import { calculatePe } from "../../services/valuation";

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

      const symbolCodes = symbols.map((s) => s.symbol);

      const [quoteMax, dividendMax] = await Promise.all([
        prisma.stock.groupBy({
          by: ["symbol"],
          where: { symbol: { in: symbolCodes } },
          _max: { timestamp: true },
        }),
        prisma.dividend.groupBy({
          by: ["symbol"],
          where: { symbol: { in: symbolCodes } },
          _max: { exDate: true },
        }),
      ]);

      const quoteFilters = quoteMax.flatMap((q) =>
        q._max.timestamp ? [{ symbol: q.symbol, timestamp: q._max.timestamp }] : [],
      );
      const dividendFilters = dividendMax.flatMap((d) =>
        d._max.exDate ? [{ symbol: d.symbol, exDate: d._max.exDate }] : [],
      );

      const [latestQuotes, latestDividends] = await Promise.all([
        quoteFilters.length
          ? prisma.stock.findMany({
              where: { OR: quoteFilters },
              select: { symbol: true, close: true, timestamp: true },
            })
          : [],
        dividendFilters.length
          ? prisma.dividend.findMany({
              where: { OR: dividendFilters },
              select: { symbol: true, amount: true, exDate: true },
            })
          : [],
      ]);

      const quoteBySymbol = new Map(latestQuotes.map((q) => [q.symbol, q]));
      const dividendBySymbol = new Map(latestDividends.map((d) => [d.symbol, d]));

      const multiplier: Record<string, number> = {
        monthly: 12,
        quarterly: 4,
        semiannual: 2,
        annual: 1,
      };

      return symbols.map((s) => {
        const lastQuote = quoteBySymbol.get(s.symbol);
        const lastDividend = dividendBySymbol.get(s.symbol);

        const mult = multiplier[s.frequency ?? ""] ?? 4;
        const annualDividend = lastDividend ? Number(lastDividend.amount) * mult : null;
        const price = lastQuote ? Number(lastQuote.close) : null;
        const currency = s.currency ?? "USD";
        const yieldPct =
          annualDividend != null && price
            ? Math.round((annualDividend / price) * 10000) / 100
            : null;

        const trailingPe =
          calculatePe(price, s.trailingEps != null ? Number(s.trailingEps) : null, currency) ??
          (s.peRatio ? Number(s.peRatio) : null);
        const forwardPe =
          calculatePe(price, s.forwardEps != null ? Number(s.forwardEps) : null, currency) ??
          (s.forwardPeRatio ? Number(s.forwardPeRatio) : null);

        return {
          symbol: s.symbol,
          name: s.name,
          sector: s.sector,
          currency,
          price,
          lastUpdated: lastQuote?.timestamp ?? null,
          peRatio: trailingPe,
          forwardPe,
          beta: s.beta ? Number(s.beta) : null,
          marketCap: s.marketCap ? Number(s.marketCap) : null,
          frequency: s.frequency,
          lastDividend: lastDividend ? Number(lastDividend.amount) : null,
          lastExDate: lastDividend?.exDate ?? null,
          annualDividend,
          yieldPct,
        };
      });
    },
  );
}
