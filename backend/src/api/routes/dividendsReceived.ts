import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";

export async function dividendsReceivedRoutes(app: FastifyInstance) {
  // GET /dividends-received
  app.get(
    "/",
    {
      schema: {
        summary: "Lista todos los dividendos cobrados",
        tags: ["DividendsReceived"],
        querystring: {
          type: "object",
          properties: {
            symbol: { type: "string", description: "Filtrar por símbolo" },
            year: { type: "number", description: "Filtrar por año" },
          },
        },
      },
    },
    async (req) => {
      const { symbol, year } = req.query as { symbol?: string; year?: number };

      const where: any = {};
      if (symbol) where.symbol = symbol.toUpperCase();
      if (year) {
        where.paymentDate = {
          gte: new Date(`${year}-01-01`),
          lte: new Date(`${year}-12-31`),
        };
      }

      const rows = await prisma.dividendReceived.findMany({
        where,
        orderBy: { paymentDate: "desc" },
      });

      return rows.map(mapRow);
    },
  );

  // GET /dividends-received/summary
  app.get(
    "/summary",
    {
      schema: {
        summary: "Resumen de dividendos cobrados agrupado por símbolo y año",
        tags: ["DividendsReceived"],
      },
    },
    async () => {
      const rows = await prisma.dividendReceived.findMany({
        orderBy: { paymentDate: "desc" },
      });

      // Agrupar por símbolo
      const bySymbol: Record<string, any> = {};

      for (const r of rows) {
        const symbol = r.symbol;
        const year = new Date(r.paymentDate).getFullYear();

        if (!bySymbol[symbol]) {
          bySymbol[symbol] = { symbol, totalNetEur: 0, totalWithheld: 0, byYear: {} };
        }
        if (!bySymbol[symbol].byYear[year]) {
          bySymbol[symbol].byYear[year] = { year, netEur: 0, withheld: 0, payments: 0 };
        }

        bySymbol[symbol].totalNetEur += Number(r.netAmountEur);
        bySymbol[symbol].totalWithheld +=
          Number(r.withheldEur) + Number(r.withheldLocal) * Number(r.exchangeRate);
        bySymbol[symbol].byYear[year].netEur += Number(r.netAmountEur);
        bySymbol[symbol].byYear[year].withheld += Number(r.withheldEur);
        bySymbol[symbol].byYear[year].payments += 1;
      }

      return Object.values(bySymbol).map((s) => ({
        symbol: s.symbol,
        totalNetEur: Math.round(s.totalNetEur * 100) / 100,
        totalWithheld: Math.round(s.totalWithheld * 100) / 100,
        byYear: Object.values(s.byYear).sort((a: any, b: any) => b.year - a.year),
      }));
    },
  );

  // GET /dividends-received/:symbol
  app.get(
    "/:symbol",
    {
      schema: {
        summary: "Dividendos cobrados de un símbolo",
        tags: ["DividendsReceived"],
        params: {
          type: "object",
          properties: { symbol: { type: "string" } },
          required: ["symbol"],
        },
      },
    },
    async (req, reply) => {
      const { symbol } = req.params as { symbol: string };

      const rows = await prisma.dividendReceived.findMany({
        where: { symbol: symbol.toUpperCase() },
        orderBy: { paymentDate: "desc" },
      });

      if (rows.length === 0) {
        return reply.status(404).send({ error: `Sin dividendos cobrados para ${symbol}` });
      }

      return rows.map(mapRow);
    },
  );

  // POST /dividends-received
  app.post(
    "/",
    {
      schema: {
        summary: "Registrar un dividendo cobrado",
        tags: ["DividendsReceived"],
        body: {
          type: "object",
          required: [
            "symbol",
            "paymentDate",
            "exDate",
            "shares",
            "currency",
            "grossPerShare",
            "grossAmountLocal",
            "withheldLocal",
            "exchangeRate",
            "withheldEur",
            "netAmountEur",
          ],
          properties: {
            symbol: { type: "string", description: "Símbolo (ej: AAPL)" },
            paymentDate: {
              type: "string",
              format: "date",
              description: "Fecha de pago (YYYY-MM-DD)",
            },
            exDate: { type: "string", format: "date", description: "Fecha Ex-Date (YYYY-MM-DD)" },
            shares: { type: "number", description: "Nº de acciones" },
            currency: { type: "string", description: "Divisa local (USD, GBP...)" },
            grossPerShare: {
              type: "number",
              description: "Rendimiento por acción en divisa local",
            },
            grossAmountLocal: { type: "number", description: "Total bruto en divisa local" },
            withheldLocal: { type: "number", description: "Retención origen en divisa local" },
            exchangeRate: { type: "number", description: "Cambio divisa local → EUR" },
            withheldEur: { type: "number", description: "Retención destino en EUR" },
            netAmountEur: { type: "number", description: "Cantidad ingresada en cuenta en EUR" },
            notes: { type: "string", description: "Notas opcionales" },
          },
        },
        response: {
          201: { type: "object" },
          404: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const body = req.body as any;
      const upper = body.symbol.toUpperCase().trim();

      const symbolExists = await prisma.symbol.findUnique({ where: { symbol: upper } });
      if (!symbolExists) {
        return reply.status(404).send({
          error: `El símbolo ${upper} no existe`,
        });
      }

      const created = await prisma.dividendReceived.create({
        data: {
          symbol: upper,
          paymentDate: new Date(body.paymentDate),
          exDate: new Date(body.exDate),
          shares: body.shares,
          currency: body.currency.toUpperCase(),
          grossPerShare: body.grossPerShare,
          grossAmountLocal: body.grossAmountLocal,
          withheldLocal: body.withheldLocal,
          exchangeRate: body.exchangeRate,
          withheldEur: body.withheldEur,
          netAmountEur: body.netAmountEur,
          notes: body.notes ?? null,
        },
      });

      return reply.status(201).send(mapRow(created));
    },
  );

  // DELETE /dividends-received/:id
  app.delete(
    "/:id",
    {
      schema: {
        summary: "Eliminar un dividendo cobrado",
        tags: ["DividendsReceived"],
        params: {
          type: "object",
          properties: { id: { type: "number" } },
          required: ["id"],
        },
        response: {
          200: { type: "object", properties: { message: { type: "string" } } },
          404: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };

      const existing = await prisma.dividendReceived.findUnique({ where: { id: Number(id) } });
      if (!existing) {
        return reply.status(404).send({ error: `Dividendo ${id} no encontrado` });
      }

      await prisma.dividendReceived.delete({ where: { id: Number(id) } });
      return { message: `Dividendo ${id} eliminado correctamente` };
    },
  );
}

function mapRow(r: any) {
  return {
    id: r.id,
    symbol: r.symbol,
    paymentDate: r.paymentDate,
    exDate: r.exDate,
    shares: Number(r.shares),
    currency: r.currency,
    grossPerShare: Number(r.grossPerShare),
    grossAmountLocal: Number(r.grossAmountLocal),
    withheldLocal: Number(r.withheldLocal),
    exchangeRate: Number(r.exchangeRate),
    withheldEur: Number(r.withheldEur),
    netAmountEur: Number(r.netAmountEur),
    notes: r.notes,
    createdAt: r.createdAt,
  };
}
