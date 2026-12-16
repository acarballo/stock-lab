import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import type { DividendReceived, Prisma } from "../../generated/prisma/client.js";
import { buildMonthlyDividendHistory, localToEur } from "../../services/dividendMonthly";

interface YearSummary {
  year: number;
  netEur: number;
  withheld: number;
  payments: number;
}

interface SymbolDividendSummary {
  symbol: string;
  totalNetEur: number;
  totalWithheld: number;
  byYear: Record<number, YearSummary>;
}

interface DividendReceivedBody {
  symbol: string;
  paymentDate: string;
  exDate: string;
  shares: number;
  currency: string;
  grossPerShare: number;
  grossAmountLocal: number;
  withheldLocal: number;
  exchangeRate: number;
  withheldEur: number;
  netAmountEur: number;
  notes?: string;
}

const dividendReceivedBodySchema = {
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
    symbol: {
      type: "string",
      minLength: 1,
      maxLength: 10,
      description: "Símbolo (ej: AAPL)",
    },
    paymentDate: {
      type: "string",
      format: "date",
      description: "Fecha de pago (YYYY-MM-DD)",
    },
    exDate: { type: "string", format: "date", description: "Fecha Ex-Date (YYYY-MM-DD)" },
    shares: { type: "number", exclusiveMinimum: 0, description: "Nº de acciones" },
    currency: {
      type: "string",
      pattern: "^[A-Za-z]{3}$",
      description: "Divisa local (USD, GBP...)",
    },
    grossPerShare: {
      type: "number",
      minimum: 0,
      description: "Rendimiento por acción en divisa local",
    },
    grossAmountLocal: {
      type: "number",
      minimum: 0,
      description: "Total bruto en divisa local",
    },
    withheldLocal: {
      type: "number",
      minimum: 0,
      description: "Retención origen en divisa local",
    },
    exchangeRate: {
      type: "number",
      exclusiveMinimum: 0,
      description: "Cambio divisa local → EUR",
    },
    withheldEur: { type: "number", minimum: 0, description: "Retención destino en EUR" },
    netAmountEur: {
      type: "number",
      minimum: 0,
      description: "Cantidad ingresada en cuenta en EUR",
    },
    notes: { type: "string", maxLength: 500, description: "Notas opcionales" },
  },
} as const;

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

      const where: Prisma.DividendReceivedWhereInput = {};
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
      const bySymbol: Record<string, SymbolDividendSummary> = {};

      for (const r of rows) {
        const symbol = r.symbol;
        const year = new Date(r.paymentDate).getFullYear();

        if (!bySymbol[symbol]) {
          bySymbol[symbol] = { symbol, totalNetEur: 0, totalWithheld: 0, byYear: {} };
        }
        if (!bySymbol[symbol].byYear[year]) {
          bySymbol[symbol].byYear[year] = { year, netEur: 0, withheld: 0, payments: 0 };
        }

        const exchangeRate = Number(r.exchangeRate);
        const withheldEur =
          Number(r.withheldEur) + localToEur(Number(r.withheldLocal), exchangeRate);
        bySymbol[symbol].totalNetEur += Number(r.netAmountEur);
        bySymbol[symbol].totalWithheld += withheldEur;
        bySymbol[symbol].byYear[year].netEur += Number(r.netAmountEur);
        bySymbol[symbol].byYear[year].withheld += withheldEur;
        bySymbol[symbol].byYear[year].payments += 1;
      }

      const symbolCodes = Object.keys(bySymbol);
      const symbolRows =
        symbolCodes.length > 0
          ? await prisma.symbol.findMany({
              where: { symbol: { in: symbolCodes } },
              select: { symbol: true, name: true },
            })
          : [];
      const nameBySymbol = new Map(symbolRows.map((row) => [row.symbol, row.name]));

      return Object.values(bySymbol).map((s) => ({
        symbol: s.symbol,
        name: nameBySymbol.get(s.symbol) ?? null,
        totalNetEur: Math.round(s.totalNetEur * 100) / 100,
        totalWithheld: Math.round(s.totalWithheld * 100) / 100,
        byYear: Object.values(s.byYear).sort((a, b) => b.year - a.year),
      }));
    },
  );

  // GET /dividends-received/monthly
  app.get(
    "/monthly",
    {
      schema: {
        summary: "Evolución mensual de dividendos cobrados desde el primer dividendo",
        tags: ["DividendsReceived"],
      },
    },
    async () => {
      const rows = await prisma.dividendReceived.findMany({
        select: {
          paymentDate: true,
          grossAmountLocal: true,
          withheldLocal: true,
          exchangeRate: true,
          withheldEur: true,
          netAmountEur: true,
        },
      });

      return buildMonthlyDividendHistory(rows, new Date());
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
        body: dividendReceivedBodySchema,
        response: {
          201: { type: "object", additionalProperties: true },
          404: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const body = req.body as DividendReceivedBody;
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

  // PUT /dividends-received/:id
  app.put(
    "/:id",
    {
      schema: {
        summary: "Editar un dividendo cobrado",
        tags: ["DividendsReceived"],
        params: {
          type: "object",
          properties: { id: { type: "number" } },
          required: ["id"],
        },
        body: dividendReceivedBodySchema,
        response: {
          200: { type: "object", additionalProperties: true },
          404: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };
      const body = req.body as DividendReceivedBody;
      const dividendId = Number(id);

      const existing = await prisma.dividendReceived.findUnique({ where: { id: dividendId } });
      if (!existing) {
        return reply.status(404).send({ error: `Dividendo ${dividendId} no encontrado` });
      }

      const upper = body.symbol.toUpperCase().trim();
      const symbolExists = await prisma.symbol.findUnique({ where: { symbol: upper } });
      if (!symbolExists) {
        return reply.status(404).send({
          error: `El símbolo ${upper} no existe`,
        });
      }

      const updated = await prisma.dividendReceived.update({
        where: { id: dividendId },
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

      return mapRow(updated);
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

function mapRow(r: DividendReceived) {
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
