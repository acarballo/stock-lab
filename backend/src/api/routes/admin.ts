import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import type { Prisma, SyncIncident, SyncRun } from "../../generated/prisma/client.js";
import { computeFreshness, type FreshnessStatus } from "../../services/freshness";
import { getTaskDefinitions, getTaskNextRun } from "../../services/taskRegistry";
import { isTaskRunning } from "../../services/taskRunner";
import { getImportControlState, setImportsEnabled } from "../../services/importControl";
import { envInt } from "../../services/taskStatus";

function readLimit(value: unknown, fallback: number, max: number): number {
  const parsed =
    typeof value === "number" ? value : typeof value === "string" ? parseInt(value, 10) : NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(parsed, max);
}

function readBool(value: unknown): boolean {
  return value === true || value === "1" || value === "true";
}

function readOptionalInt(value: unknown): number | undefined {
  const parsed =
    typeof value === "number" ? value : typeof value === "string" ? parseInt(value, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function mapRun(run: SyncRun) {
  return {
    id: run.id,
    task: run.task,
    trigger: run.trigger,
    status: run.status,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    durationMs: run.durationMs,
    processed: run.processed,
    errors: run.errors,
    message: run.message,
  };
}

function mapIncident(incident: SyncIncident) {
  return {
    id: incident.id,
    task: incident.task,
    level: incident.level,
    symbol: incident.symbol,
    message: incident.message,
    createdAt: incident.createdAt,
    runId: incident.runId,
  };
}

export async function adminRoutes(app: FastifyInstance) {
  // GET /admin/imports
  app.get(
    "/imports",
    {
      schema: {
        summary: "Estado de las importaciones automáticas",
        tags: ["Admin"],
      },
    },
    async () => getImportControlState(),
  );

  // PUT /admin/imports
  app.put(
    "/imports",
    {
      schema: {
        summary: "Activar o pausar las importaciones automáticas",
        tags: ["Admin"],
        body: {
          type: "object",
          required: ["enabled"],
          properties: {
            enabled: {
              type: "boolean",
              description: "true para activar las importaciones, false para pausarlas",
            },
          },
        },
        response: {
          200: {
            type: "object",
            properties: {
              enabled: { type: "boolean" },
              pausedAt: { type: "string", nullable: true },
            },
          },
          500: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { enabled } = req.body as { enabled: boolean };
      try {
        return setImportsEnabled(enabled);
      } catch (err) {
        return reply.status(500).send({
          error: `No se pudo cambiar el estado de las importaciones: ${(err as Error).message}`,
        });
      }
    },
  );

  // GET /admin/overview
  app.get(
    "/overview",
    {
      schema: {
        summary: "Resumen del estado del sistema y de las tareas",
        tags: ["Admin"],
      },
    },
    async () => {
      const now = new Date();
      const since24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

      let dbOk = true;
      try {
        await prisma.$queryRaw`SELECT 1`;
      } catch {
        dbOk = false;
      }

      const [
        symbols,
        stocks,
        dividends,
        exchangeRates,
        positions,
        dividendsReceived,
        incidents24h,
        latestQuote,
        latestDividend,
        latestProfile,
        latestRate,
      ] = await Promise.all([
        prisma.symbol.count({ where: { active: true } }),
        prisma.stock.count(),
        prisma.dividend.count(),
        prisma.exchangeRate.count(),
        prisma.position.count(),
        prisma.dividendReceived.count(),
        prisma.syncIncident.count({ where: { createdAt: { gte: since24h } } }),
        prisma.stock.findFirst({
          orderBy: { timestamp: "desc" },
          select: { symbol: true, timestamp: true, close: true },
        }),
        prisma.dividend.findFirst({
          orderBy: { exDate: "desc" },
          select: { symbol: true, exDate: true, amount: true },
        }),
        prisma.symbol.findFirst({
          where: { profileUpdatedAt: { not: null } },
          orderBy: { profileUpdatedAt: "desc" },
          select: { symbol: true, profileUpdatedAt: true },
        }),
        prisma.exchangeRate.findFirst({
          orderBy: { date: "desc" },
          select: { base: true, quote: true, date: true, rate: true },
        }),
      ]);

      const tasks = await Promise.all(
        getTaskDefinitions().map(async (definition) => {
          const lastRun = await prisma.syncRun.findFirst({
            where: { task: definition.name },
            orderBy: { startedAt: "desc" },
          });

          return {
            name: definition.name,
            label: definition.label,
            schedule: definition.schedule,
            running: isTaskRunning(definition.name),
            nextRun: getTaskNextRun(definition),
            lastRun: lastRun ? mapRun(lastRun) : null,
          };
        }),
      );

      return {
        generatedAt: now,
        uptimeSeconds: Math.round(process.uptime()),
        nodeVersion: process.version,
        db: dbOk ? "ok" : "down",
        imports: getImportControlState(),
        counts: {
          symbols,
          stocks,
          dividends,
          exchangeRates,
          positions,
          dividendsReceived,
          incidents24h,
        },
        latest: {
          quote: latestQuote
            ? {
                symbol: latestQuote.symbol,
                date: latestQuote.timestamp,
                close: Number(latestQuote.close),
              }
            : null,
          dividend: latestDividend
            ? {
                symbol: latestDividend.symbol,
                date: latestDividend.exDate,
                amount: Number(latestDividend.amount),
              }
            : null,
          profile: latestProfile
            ? { symbol: latestProfile.symbol, updatedAt: latestProfile.profileUpdatedAt }
            : null,
          forex: latestRate
            ? {
                pair: `${latestRate.base}/${latestRate.quote}`,
                date: latestRate.date,
                rate: Number(latestRate.rate),
              }
            : null,
        },
        tasks,
      };
    },
  );

  // GET /admin/freshness
  app.get(
    "/freshness",
    {
      schema: {
        summary: "Frescura de los datos por símbolo",
        tags: ["Admin"],
        querystring: {
          type: "object",
          properties: {
            onlyStale: { type: "boolean", default: false },
            limit: { type: "number", default: 500 },
          },
        },
      },
    },
    async (req) => {
      const query = req.query as { onlyStale?: unknown; limit?: unknown };
      const onlyStale = readBool(query.onlyStale);
      const limit = readLimit(query.limit, 500, 2000);
      const now = new Date();
      const quoteStaleDays = envInt("QUOTE_STALE_DAYS", 5, 1, 60);
      const profileStaleDays = envInt("PROFILE_STALE_DAYS", 10, 1, 365);

      const symbols = await prisma.symbol.findMany({
        where: { active: true },
        select: { symbol: true, name: true, currency: true, profileUpdatedAt: true },
        orderBy: { symbol: "asc" },
      });

      const symbolCodes = symbols.map((symbol) => symbol.symbol);

      if (symbolCodes.length === 0) {
        return {
          generatedAt: now,
          thresholds: { quoteStaleDays, profileStaleDays },
          summary: { total: 0, ok: 0, stale: 0, never: 0 },
          rows: [],
        };
      }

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

      const quoteFilters = quoteMax.flatMap((row) =>
        row._max.timestamp ? [{ symbol: row.symbol, timestamp: row._max.timestamp }] : [],
      );
      const dividendFilters = dividendMax.flatMap((row) =>
        row._max.exDate ? [{ symbol: row.symbol, exDate: row._max.exDate }] : [],
      );

      const [quotes, dividends] = await Promise.all([
        quoteFilters.length
          ? prisma.stock.findMany({
              where: { OR: quoteFilters },
              select: { symbol: true, timestamp: true, close: true },
            })
          : [],
        dividendFilters.length
          ? prisma.dividend.findMany({
              where: { OR: dividendFilters },
              select: { symbol: true, exDate: true },
            })
          : [],
      ]);

      const quoteBySymbol = new Map(quotes.map((quote) => [quote.symbol, quote]));
      const dividendBySymbol = new Map(dividends.map((dividend) => [dividend.symbol, dividend]));

      const rows = symbols.map((symbol) => {
        const quote = quoteBySymbol.get(symbol.symbol);
        const dividend = dividendBySymbol.get(symbol.symbol);

        const freshness = computeFreshness({
          lastQuoteAt: quote?.timestamp ?? null,
          profileUpdatedAt: symbol.profileUpdatedAt,
          now,
          quoteStaleDays,
          profileStaleDays,
        });

        return {
          symbol: symbol.symbol,
          name: symbol.name,
          currency: symbol.currency ?? "USD",
          lastQuoteDate: quote?.timestamp ?? null,
          lastQuoteClose: quote ? Number(quote.close) : null,
          lastDividendExDate: dividend?.exDate ?? null,
          profileUpdatedAt: symbol.profileUpdatedAt,
          quoteStatus: freshness.quoteStatus,
          profileStatus: freshness.profileStatus,
          status: freshness.status,
        };
      });

      const summary = {
        total: rows.length,
        ok: 0,
        stale: 0,
        never: 0,
      };

      for (const row of rows) {
        summary[row.status as FreshnessStatus] += 1;
      }

      const filtered = onlyStale ? rows.filter((row) => row.status !== "ok") : rows;

      return {
        generatedAt: now,
        thresholds: { quoteStaleDays, profileStaleDays },
        summary,
        rows: filtered.slice(0, limit),
      };
    },
  );

  // GET /admin/runs
  app.get(
    "/runs",
    {
      schema: {
        summary: "Historial reciente de ejecuciones",
        tags: ["Admin"],
        querystring: {
          type: "object",
          properties: {
            task: { type: "string" },
            limit: { type: "number", default: 20 },
          },
        },
      },
    },
    async (req) => {
      const { task, limit } = req.query as { task?: string; limit?: unknown };

      const runs = await prisma.syncRun.findMany({
        where: task ? { task } : undefined,
        orderBy: { startedAt: "desc" },
        take: readLimit(limit, 20, 100),
      });

      return runs.map(mapRun);
    },
  );

  // GET /admin/runs/:id
  app.get(
    "/runs/:id",
    {
      schema: {
        summary: "Detalle de una ejecución y sus incidencias",
        tags: ["Admin"],
        params: {
          type: "object",
          properties: { id: { type: "number" } },
          required: ["id"],
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };
      const runId = Number(id);

      const [run, incidents] = await Promise.all([
        prisma.syncRun.findUnique({ where: { id: runId } }),
        prisma.syncIncident.findMany({
          where: { runId },
          orderBy: { createdAt: "asc" },
          take: 200,
        }),
      ]);

      if (!run) {
        return reply.status(404).send({ error: `Ejecución ${runId} no encontrada` });
      }

      return { run: mapRun(run), incidents: incidents.map(mapIncident) };
    },
  );

  // GET /admin/incidents
  app.get(
    "/incidents",
    {
      schema: {
        summary: "Incidencias recientes",
        tags: ["Admin"],
        querystring: {
          type: "object",
          properties: {
            task: { type: "string" },
            symbol: { type: "string" },
            level: { type: "string", enum: ["warn", "error"] },
            runId: { type: "number" },
            limit: { type: "number", default: 50 },
          },
        },
      },
    },
    async (req) => {
      const { task, symbol, level, runId, limit } = req.query as {
        task?: string;
        symbol?: string;
        level?: string;
        runId?: unknown;
        limit?: unknown;
      };

      const where: Prisma.SyncIncidentWhereInput = {};
      if (task) where.task = task;
      if (symbol) where.symbol = symbol.toUpperCase();
      if (level === "warn" || level === "error") where.level = level;
      const runIdValue = readOptionalInt(runId);
      if (runIdValue) where.runId = runIdValue;

      const incidents = await prisma.syncIncident.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: readLimit(limit, 50, 200),
      });

      return incidents.map(mapIncident);
    },
  );
}
