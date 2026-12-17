import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import { getEurRate } from "../../services/currency";
import { buildDividendForecast } from "../../services/dividendForecast";

export async function forecastRoutes(app: FastifyInstance) {
  // GET /forecast/dividends
  app.get(
    "/dividends",
    {
      schema: {
        summary: "Calendario y previsión de próximos dividendos según la cartera actual",
        tags: ["Forecast"],
      },
    },
    async () => {
      const positions = await prisma.position.findMany();
      const sharesBySymbol = new Map<string, number>();

      for (const position of positions) {
        const delta = (position.type === "BUY" ? 1 : -1) * Number(position.shares);
        sharesBySymbol.set(position.symbol, (sharesBySymbol.get(position.symbol) ?? 0) + delta);
      }

      const heldPositions = [...sharesBySymbol.entries()]
        .filter(([, shares]) => shares > 0)
        .map(([symbol, shares]) => ({ symbol, shares }));

      if (heldPositions.length === 0) {
        return buildDividendForecast({
          positions: [],
          symbols: [],
          dividends: [],
          received: [],
          rates: new Map(),
        });
      }

      const symbolCodes = heldPositions.map((position) => position.symbol);
      const [symbols, dividends, received] = await Promise.all([
        prisma.symbol.findMany({
          where: { symbol: { in: symbolCodes } },
          select: { symbol: true, name: true, currency: true, frequency: true },
        }),
        prisma.dividend.findMany({
          where: { symbol: { in: symbolCodes } },
          orderBy: { exDate: "asc" },
          select: { symbol: true, exDate: true, amount: true },
        }),
        prisma.dividendReceived.findMany({
          where: { symbol: { in: symbolCodes } },
          orderBy: { exDate: "asc" },
          select: {
            symbol: true,
            exDate: true,
            paymentDate: true,
            grossAmountLocal: true,
            exchangeRate: true,
            netAmountEur: true,
          },
        }),
      ]);

      const currencies = new Set(symbols.map((symbol) => symbol.currency ?? "USD"));
      const rates = new Map<string, number | null>();
      const rateCache = new Map<string, number | null>();
      await Promise.all(
        [...currencies].map(async (currency) => {
          rates.set(currency, await getEurRate(currency, rateCache));
        }),
      );

      return buildDividendForecast({
        positions: heldPositions,
        symbols,
        dividends,
        received,
        rates,
      });
    },
  );
}
