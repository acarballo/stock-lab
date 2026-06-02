import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import { symbolParamSchema } from "../schemas";

export async function dividendRoutes(app: FastifyInstance) {
  // GET /dividends/:symbol
  app.get(
    "/:symbol",
    {
      schema: {
        summary: "Historial de dividendos",
        tags: ["Dividends"],
        params: symbolParamSchema,
      },
    },
    async (req, reply) => {
      const { symbol } = req.params as { symbol: string };

      const dividends = await prisma.dividend.findMany({
        where: { symbol: symbol.toUpperCase() },
        orderBy: { exDate: "desc" },
        select: { exDate: true, amount: true },
      });

      if (dividends.length === 0) {
        return reply.status(404).send({ error: `Sin dividendos para ${symbol}` });
      }

      return dividends.map((d) => ({
        exDate: d.exDate,
        amount: Number(d.amount),
      }));
    },
  );
}
