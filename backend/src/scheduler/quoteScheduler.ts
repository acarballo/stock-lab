import cron from "node-cron";
import { fetchQuote } from "../fetchers/yahooFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";
import { mapWithConcurrency } from "../utils/concurrency";
import { buildCanonicalDayMap, resolveStorageTimestamp } from "../services/quoteStorage";

const parsedInterval = parseInt(process.env.FETCH_INTERVAL_MINUTES ?? "5", 10);
const INTERVAL =
  Number.isFinite(parsedInterval) && parsedInterval > 0 && parsedInterval <= 59
    ? parsedInterval
    : 5;

async function getActiveSymbols(): Promise<string[]> {
  const rows = await prisma.symbol.findMany({
    where: { active: true },
    select: { symbol: true },
  });
  return rows.map((r) => r.symbol);
}

let running = false;

async function collectData() {
  if (running) {
    logger.warn("Recolección de cotizaciones ya en curso, se omite este ciclo");
    return;
  }

  running = true;

  try {
    const symbols = await getActiveSymbols();

    if (symbols.length === 0) {
      logger.warn("No hay símbolos activos en la base de datos");
      return;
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

    await mapWithConcurrency(symbols, 5, async (symbol) => {
      const quote = await fetchQuote(symbol);
      if (!quote) return;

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

      logger.info(`✓ ${symbol} → close: ${quote.close}`);
    });
  } catch (err) {
    logger.error(`Error en la recolección de cotizaciones: ${(err as Error).message}`);
  } finally {
    running = false;
  }
}

export function startScheduler() {
  // Ejecuta inmediatamente al arrancar
  collectData();

  // Luego cada N minutos
  const cronExpression = `*/${INTERVAL} * * * *`;
  cron.schedule(cronExpression, collectData);
  logger.info(`Scheduler activo. Intervalo: ${INTERVAL} min`);
}
