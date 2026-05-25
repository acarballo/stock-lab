import cron from "node-cron";
import { fetchQuote } from "../fetchers/yahooFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";

const SYMBOLS = (process.env.SYMBOLS ?? "AAPL,MSFT").split(",");
const INTERVAL = parseInt(process.env.FETCH_INTERVAL_MINUTES ?? "5");

async function getActiveSymbols(): Promise<string[]> {
  const rows = await prisma.symbol.findMany({
    where: { active: true },
    select: { symbol: true },
  });
  return rows.map((r) => r.symbol);
}

async function collectData() {
  const symbols = await getActiveSymbols();

  if (symbols.length === 0) {
    logger.warn("No hay símbolos activos en la base de datos");
    return;
  }

  logger.info(`Iniciando recolección para: ${symbols.join(", ")}`);

  for (const symbol of symbols) {
    const quote = await fetchQuote(symbol);
    if (!quote) continue;

    await prisma.stock.upsert({
      where: {
        symbol_timestamp: {
          symbol:    quote.symbol,
          timestamp: new Date(quote.timestamp * 1000),
        },
      },
      update: {
        open:   quote.open,
        high:   quote.high,
        low:    quote.low,
        close:  quote.close,
        volume: quote.volume,
      },
      create: {
        symbol:    quote.symbol,
        timestamp: new Date(quote.timestamp * 1000),
        open:      quote.open,
        high:      quote.high,
        low:       quote.low,
        close:     quote.close,
        volume:    quote.volume,
      },
    });

    logger.info(`✓ ${symbol} → close: ${quote.close}`);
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