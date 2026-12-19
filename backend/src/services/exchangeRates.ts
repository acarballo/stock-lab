import { prisma } from "../db/prismaClient";
import { fetchDailyRate, type ExchangeRateRecord } from "../fetchers/forexFetcher";
import { logger } from "../utils/logger";
import { normalizeExchangeCurrency } from "./currencyRates";
import { isImportsEnabled } from "./importControl";

export async function upsertExchangeRate(record: ExchangeRateRecord): Promise<void> {
  await prisma.exchangeRate.upsert({
    where: {
      date_base_quote: {
        date: record.date,
        base: record.base,
        quote: record.quote,
      },
    },
    update: { rate: record.rate },
    create: {
      date: record.date,
      base: record.base,
      quote: record.quote,
      rate: record.rate,
    },
  });
}

/**
 * Descarga el par de una divisa contra EUR (y su inverso) para que esté
 * disponible en cuanto se añade un símbolo con esa divisa.
 */
export async function refreshCurrencyPair(currency: string): Promise<void> {
  const base = normalizeExchangeCurrency(currency);

  if (base === "EUR") return;

  if (!isImportsEnabled()) {
    logger.info(`Importaciones pausadas; se omite la actualización de ${base}/EUR`);
    return;
  }

  try {
    const [direct, inverse] = await Promise.all([
      fetchDailyRate(base, "EUR"),
      fetchDailyRate("EUR", base),
    ]);

    if (direct) await upsertExchangeRate(direct);
    if (inverse) await upsertExchangeRate(inverse);

    if (direct || inverse) {
      logger.info(`✓ Par ${base}/EUR actualizado tras añadir un símbolo`);
    }
  } catch (err) {
    logger.error(`Error actualizando el par ${base}/EUR: ${(err as Error).message}`);
  }
}
