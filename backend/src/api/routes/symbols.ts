import { FastifyInstance } from "fastify";
import YahooFinance from "yahoo-finance2";
import { prisma } from "../../db/prismaClient";
import { symbolParamSchema } from "../schemas";
import { backfillSymbolHistory } from "../../services/quoteHistory";
import { refreshCurrencyPair } from "../../services/exchangeRates";
import { logger } from "../../utils/logger";
import axios from "axios";

const yahooFinance = new YahooFinance();

interface YahooSearchQuote {
  symbol?: string;
  longname?: string;
  shortname?: string;
  exchange?: string;
  quoteType?: string;
}

export async function symbolRoutes(app: FastifyInstance) {
  // GET /symbols
  app.get(
    "/",
    {
      schema: {
        summary: "Lista de símbolos activos",
        tags: ["Symbols"],
        response: {
          200: {
            type: "array",
            items: {
              type: "object",
              properties: {
                symbol: { type: "string" },
                name: { type: "string", nullable: true },
                sector: { type: "string", nullable: true },
                industry: { type: "string", nullable: true },
                country: { type: "string", nullable: true },
                exchange: { type: "string", nullable: true },
                frequency: { type: "string", nullable: true },
                marketCap: { type: "number", nullable: true },
                peRatio: { type: "number", nullable: true },
                beta: { type: "number", nullable: true },
                dividendYield: { type: "number", nullable: true },
              },
            },
          },
        },
      },
    },
    async () => {
      const symbols = await prisma.symbol.findMany({
        where: { active: true },
        select: {
          symbol: true,
          name: true,
          sector: true,
          industry: true,
          country: true,
          exchange: true,
          frequency: true,
          marketCap: true,
          peRatio: true,
          beta: true,
          dividendYield: true,
        },
        orderBy: { symbol: "asc" },
      });

      return symbols.map((s) => ({
        ...s,
        marketCap: s.marketCap ? Number(s.marketCap) : null,
        peRatio: s.peRatio ? Number(s.peRatio) : null,
        beta: s.beta ? Number(s.beta) : null,
        dividendYield: s.dividendYield ? Number(s.dividendYield) : null,
      }));
    },
  );

  // GET /symbols/:symbol
  app.get(
    "/:symbol",
    {
      schema: {
        summary: "Detalle completo de un símbolo",
        tags: ["Symbols"],
        params: symbolParamSchema,
      },
    },
    async (req, reply) => {
      const { symbol } = req.params as { symbol: string };

      const data = await prisma.symbol.findUnique({
        where: { symbol: symbol.toUpperCase() },
      });

      if (!data) return reply.status(404).send({ error: `Símbolo ${symbol} no encontrado` });

      return {
        ...data,
        marketCap: data.marketCap ? Number(data.marketCap) : null,
        peRatio: data.peRatio ? Number(data.peRatio) : null,
        forwardPeRatio: data.forwardPeRatio != null ? Number(data.forwardPeRatio) : null,
        trailingEps: data.trailingEps != null ? Number(data.trailingEps) : null,
        forwardEps: data.forwardEps != null ? Number(data.forwardEps) : null,
        pegRatio: data.pegRatio ? Number(data.pegRatio) : null,
        beta: data.beta ? Number(data.beta) : null,
        fiftyTwoWeekHigh: data.fiftyTwoWeekHigh ? Number(data.fiftyTwoWeekHigh) : null,
        fiftyTwoWeekLow: data.fiftyTwoWeekLow ? Number(data.fiftyTwoWeekLow) : null,
        dividendYield: data.dividendYield ? Number(data.dividendYield) : null,
        payoutRatio: data.payoutRatio ? Number(data.payoutRatio) : null,
        revenuePerShare: data.revenuePerShare ? Number(data.revenuePerShare) : null,
        returnOnEquity: data.returnOnEquity ? Number(data.returnOnEquity) : null,
        debtToEquity: data.debtToEquity ? Number(data.debtToEquity) : null,
        currentRatio: data.currentRatio ? Number(data.currentRatio) : null,
        grossMargin: data.grossMargin ? Number(data.grossMargin) : null,
        operatingMargin: data.operatingMargin ? Number(data.operatingMargin) : null,
        profitMargin: data.profitMargin ? Number(data.profitMargin) : null,
      };
    },
  );

  // GET /symbols/search?q=apple
  app.get(
    "/search",
    {
      schema: {
        summary: "Buscar símbolos en Yahoo Finance",
        tags: ["Symbols"],
        querystring: {
          type: "object",
          required: ["q"],
          properties: {
            q: { type: "string", description: "Nombre o símbolo a buscar" },
          },
        },
      },
    },
    async (req, reply) => {
      const { q } = req.query as { q: string };

      if (q.trim().length < 2) {
        return reply.status(400).send({ error: "Mínimo 2 caracteres" });
      }

      try {
        const results = await yahooFinance.search(q, { newsCount: 0 });

        const quotes = ((results.quotes ?? []) as YahooSearchQuote[])
          .filter((r) => r.quoteType === "EQUITY")
          .slice(0, 8)
          .map((r) => ({
            symbol: r.symbol ?? "",
            name: r.longname ?? r.shortname ?? r.symbol ?? "",
            exchange: r.exchange ?? null,
            type: r.quoteType ?? null,
          }));

        return quotes;
      } catch {
        return reply.status(500).send({ error: "Error buscando en Yahoo Finance" });
      }
    },
  );

  // POST /symbols
  app.post(
    "/",
    {
      schema: {
        summary: "Dar de alta un nuevo símbolo",
        tags: ["Symbols"],
        body: {
          type: "object",
          required: ["symbol"],
          properties: {
            symbol: { type: "string", description: "Código del símbolo (ej: TSLA)" },
          },
        },
        response: {
          201: {
            type: "object",
            properties: {
              symbol: { type: "string" },
              name: { type: "string", nullable: true },
              active: { type: "boolean" },
              message: { type: "string" },
            },
          },
          409: {
            type: "object",
            properties: {
              error: { type: "string" },
            },
          },
          404: {
            type: "object",
            properties: {
              error: { type: "string" },
            },
          },
        },
      },
    },
    async (req, reply) => {
      const { symbol } = req.body as { symbol: string };
      const upper = symbol.toUpperCase().trim();

      // Verificar si ya existe
      const existing = await prisma.symbol.findUnique({
        where: { symbol: upper },
      });

      if (existing) {
        // Si existe pero está inactivo, lo reactivamos
        if (!existing.active) {
          await prisma.symbol.update({
            where: { symbol: upper },
            data: { active: true },
          });

          void refreshCurrencyPair(existing.currency ?? "USD").catch((err) =>
            logger.error(`Error actualizando el par de ${upper}: ${(err as Error).message}`),
          );

          return reply.status(201).send({
            symbol: upper,
            name: existing.name,
            active: true,
            message: `Símbolo ${upper} reactivado correctamente`,
          });
        }

        return reply.status(409).send({
          error: `El símbolo ${upper} ya existe y está activo`,
        });
      }

      // Buscar nombre y divisa en Yahoo Finance
      let name: string | null = null;
      let currency = "USD";

      try {
        const url = `https://query1.finance.yahoo.com/v8/finance/chart/${upper}`;
        const { data } = await axios.get(url, {
          params: { interval: "1d", range: "1d" },
          headers: { "User-Agent": "Mozilla/5.0" },
        });

        const meta = data?.chart?.result?.[0]?.meta;
        name = meta?.longName ?? meta?.shortName ?? null;
        currency = meta?.currency ?? "USD";
      } catch {
        // Si Yahoo no lo encuentra continuamos sin nombre
      }

      if (!name) {
        return reply.status(404).send({
          error: `No se encontró el símbolo ${upper} en Yahoo Finance`,
        });
      }

      const created = await prisma.symbol.create({
        data: { symbol: upper, name, active: true, currency },
      });

      // Rellenar el histórico diario en segundo plano para que la gráfica
      // tenga datos desde el primer momento.
      void backfillSymbolHistory(upper).catch((err) =>
        logger.error(`Error en backfill de ${upper}: ${(err as Error).message}`),
      );

      // Asegurar que el par de la divisa está disponible cuanto antes.
      void refreshCurrencyPair(currency).catch((err) =>
        logger.error(`Error actualizando el par de ${upper}: ${(err as Error).message}`),
      );

      return reply.status(201).send({
        symbol: created.symbol,
        name: created.name,
        active: created.active,
        message: `Símbolo ${upper} — "${name}" dado de alta correctamente`,
      });
    },
  );
}
