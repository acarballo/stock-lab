import { prisma } from "../db/prismaClient";
import { fetchDailyHistory } from "../fetchers/yahooFetcher";
import { logger } from "../utils/logger";
import { isImportsEnabled } from "./importControl";
import { buildCanonicalDayMap, resolveStorageTimestamp, toDayKey } from "./quoteStorage";

/**
 * Rellena el histórico diario de un símbolo respetando la fila canónica que ya
 * exista para cada día (no crea duplicados si antes había datos intradía).
 */
export async function backfillSymbolHistory(symbol: string, range = "1y"): Promise<number> {
  if (!isImportsEnabled()) {
    logger.info(`Importaciones pausadas; se omite el backfill de ${symbol}`);
    return 0;
  }

  try {
    const bars = await fetchDailyHistory(symbol, range);
    if (bars.length === 0) return 0;

    const existing = await prisma.stock.findMany({
      where: {
        symbol,
        timestamp: { gte: new Date(Date.now() - 3 * 365 * 24 * 60 * 60 * 1000) },
      },
      select: { symbol: true, timestamp: true },
    });
    const existingByDay = buildCanonicalDayMap(existing);

    let processed = 0;

    for (const bar of bars) {
      const timestamp = resolveStorageTimestamp(symbol, bar.timestamp, existingByDay);

      await prisma.stock.upsert({
        where: {
          symbol_timestamp: { symbol, timestamp },
        },
        update: {
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          volume: bar.volume,
        },
        create: {
          symbol,
          timestamp,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
          volume: bar.volume,
        },
      });

      existingByDay.set(`${symbol}|${toDayKey(timestamp)}`, timestamp);
      processed += 1;
    }

    logger.info(`✓ ${symbol} → ${processed} barras diarias procesadas (${range})`);
    return processed;
  } catch (err) {
    logger.error(`Error en backfill de ${symbol}: ${(err as Error).message}`);
    return 0;
  }
}
