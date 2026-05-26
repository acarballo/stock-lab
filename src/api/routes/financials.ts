import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import { symbolParamSchema, periodTypeSchema } from "../schemas";

export async function financialRoutes(app: FastifyInstance) {

  // GET /financials/:symbol
  app.get("/:symbol", {
    schema: {
      summary: "Datos financieros fundamentales",
      tags: ["Financials"],
      params: symbolParamSchema,
      querystring: periodTypeSchema,
    },
  }, async (req, reply) => {
    const { symbol } = req.params as { symbol: string };
    const { type }   = req.query as { type?: string };

    const where: any = { symbol: symbol.toUpperCase() };
    if (type && type !== "all") where.periodType = type;

    const financials = await prisma.financial.findMany({
      where,
      orderBy: [{ periodType: "asc" }, { period: "desc" }],
    });

    if (financials.length === 0) {
      return reply.status(404).send({ error: `Sin datos financieros para ${symbol}` });
    }

    return financials.map((f) => ({
      period:              f.period,
      periodType:          f.periodType,
      revenue:             f.revenue          ? Number(f.revenue)          : null,
      netIncome:           f.netIncome        ? Number(f.netIncome)        : null,
      eps:                 f.eps              ? Number(f.eps)              : null,
      grossProfit:         f.grossProfit      ? Number(f.grossProfit)      : null,
      ebit:                f.ebit             ? Number(f.ebit)             : null,
      totalAssets:         f.totalAssets      ? Number(f.totalAssets)      : null,
      totalLiabilities:    f.totalLiabilities ? Number(f.totalLiabilities) : null,
      cashAndEquiv:        f.cashAndEquiv     ? Number(f.cashAndEquiv)     : null,
      totalEquity:         f.totalEquity      ? Number(f.totalEquity)      : null,
      longTermDebt:        f.longTermDebt     ? Number(f.longTermDebt)     : null,
      operatingCashFlow:   f.operatingCashFlow   ? Number(f.operatingCashFlow)   : null,
      capitalExpenditures: f.capitalExpenditures ? Number(f.capitalExpenditures) : null,
      freeCashFlow:        f.freeCashFlow     ? Number(f.freeCashFlow)     : null,
    }));
  });
}