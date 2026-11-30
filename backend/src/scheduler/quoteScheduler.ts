import cron from "node-cron";
import { fetchQuote } from "../fetchers/yahooFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";
import { mapWithConcurrency } from "../utils/concurrency";
import { buildCanonicalDayMap, resolveStorageTimestamp } from "../services/quoteStorage";
import { recordIncident, runTask, type TaskTrigger } from "../services/taskRunner";
import { registerTask } from "../services/taskRegistry";

const parsedInterval = parseInt(process.env.FETCH_INTERVAL_MINUTES ?? "5", 10);
const INTERVAL =
  Number.isFinite(parsedInterval) && parsedInterval > 0 && parsedInterval <= 59
    ? parsedInterval
    : 5;

registerTask({ name: "quotes", label: "Cotizaciones", schedule: `cada ${INTERVAL} min` });

async function getActiveSymbols(): Promise<string[]> {
  const rows = await prisma.symbol.findMany({
    where: { active: true },
    select: { symbol: true },
  });
  return rows.map((r) => r.symbol);
}

async function collectData(trigger: TaskTrigger) {
  await runTask("quotes", trigger, async () => {
    const symbols = await getActiveSymbols();

    if (symbols.length === 0) {
      logger.warn("No hay símbolos activos en la base de datos");
      return { processed: 0, errors: 0, message: "Sin símbolos activos" };
    }

    logger.info(`Iniciando recolección para: ${symbols.join(", ")}`);

    // Una sola fila por símbolo y día: reutilizamos el timestamp ya guardado
    // para ese día si existe, en lugar de crear una fila nueva en cada sondeo.
    const existingRows = await prisma.stock.findMany({
      where: {
        symbol: { in: symbols },
        timestamp: { gte: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000) },
      },
      select: { symbol: true, timestamp: true },
    });
    const existingByDay = buildCanonicalDayMap(existingRows);

    let processed = 0;
    let errors = 0;

    await mapWithConcurrency(symbols, 5, async (symbol) => {
      const quote = await fetchQuote(symbol, (message) => {
        void recordIncident({ task: "quotes", symbol, message });
      });
      if (!quote) {
        errors += 1;
        return;
      }

      const timestamp = resolveStorageTimestamp(symbol, quote.timestamp, existingByDay);

      await prisma.stock.upsert({
        where: {
          symbol_timestamp: {
            symbol,
            timestamp,
          },
        },
        update: {
          open: quote.open,
          high: quote.high,
          low: quote.low,
          close: quote.close,
          volume: quote.volume,
        },
        create: {
          symbol,
          timestamp,
          open: quote.open,
          high: quote.high,
          low: quote.low,
          close: quote.close,
          volume: quote.volume,
        },
      });

      processed += 1;
      logger.info(`✓ ${symbol} → close: ${quote.close}`);
    });

    return { processed, errors };
  });
}

export function startScheduler() {
  // Ejecuta inmediatamente al arrancar
  collectData("boot");

  // Luego cada N minutos
  const cronExpression = `*/${INTERVAL} * * * *`;
  const task = cron.schedule(cronExpression, () => collectData("cron"), { name: "quotes" });
  registerTask({
    name: "quotes",
    label: "Cotizaciones",
    schedule: `cada ${INTERVAL} min`,
    scheduledTask: task,
  });
  logger.info(`Scheduler activo. Intervalo: ${INTERVAL} min`);
}
