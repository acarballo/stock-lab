import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import { buildTaxDividendSummary } from "../../services/taxDividends";

export async function taxRoutes(app: FastifyInstance) {
  // GET /tax/dividends
  app.get(
    "/dividends",
    {
      schema: {
        summary: "Ayuda a la Renta: dividendos por ejercicio según fecha de devengo (ex-date)",
        tags: ["Tax"],
        querystring: {
          type: "object",
          properties: {
            year: {
              type: "integer",
              minimum: 1900,
              maximum: 2200,
              description: "Ejercicio fiscal (año de la fecha ex-date)",
            },
          },
        },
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
}
