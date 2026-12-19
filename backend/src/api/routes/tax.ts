import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import { buildTaxDividendSummary } from "../../services/taxDividends";
import { buildTaxSummary } from "../../services/taxSummary";

const yearQuerySchema = {
  type: "object",
  properties: {
    year: {
      type: "integer",
      minimum: 1900,
      maximum: 2200,
      description: "Ejercicio fiscal",
    },
  },
} as const;

export async function taxRoutes(app: FastifyInstance) {
  // GET /tax/dividends
  app.get(
    "/dividends",
    {
      schema: {
        summary: "Ayuda a la Renta: dividendos por ejercicio según fecha de devengo (ex-date)",
        tags: ["Tax"],
        querystring: yearQuerySchema,
      },
    },
    async (req) => {
      const { year } = req.query as { year?: number | string };
      const parsedYear = year == null ? undefined : Number(year);

      const rows = await prisma.dividendReceived.findMany({
        orderBy: { exDate: "asc" },
      });
      const symbolCodes = [...new Set(rows.map((row) => row.symbol))];
      const symbols =
        symbolCodes.length > 0
          ? await prisma.symbol.findMany({
              where: { symbol: { in: symbolCodes } },
              select: { symbol: true, name: true, country: true },
            })
          : [];

      return buildTaxDividendSummary(rows, symbols, parsedYear);
    },
  );

  // GET /tax/summary
  app.get(
    "/summary",
    {
      schema: {
        summary: "Ayuda a la Renta: dividendos e intereses por ejercicio",
        tags: ["Tax"],
        querystring: yearQuerySchema,
      },
    },
    async (req) => {
      const { year } = req.query as { year?: number | string };
      const parsedYear = year == null ? undefined : Number(year);

      const [dividends, interests] = await Promise.all([
        prisma.dividendReceived.findMany({ orderBy: { exDate: "asc" } }),
        prisma.bankInterest.findMany({
          include: { entity: { select: { name: true } } },
          orderBy: { accrualDate: "asc" },
        }),
      ]);
      const symbolCodes = [...new Set(dividends.map((row) => row.symbol))];
      const symbols =
        symbolCodes.length > 0
          ? await prisma.symbol.findMany({
              where: { symbol: { in: symbolCodes } },
              select: { symbol: true, name: true, country: true },
            })
          : [];

      return buildTaxSummary({
        dividends,
        symbols,
        interests,
        requestedYear: parsedYear,
      });
    },
  );
}
