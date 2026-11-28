import cron from "node-cron";
import { fetchDailyRate, fetchHistoricalRates } from "../fetchers/forexFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";

// Pares de divisas base; se amplían con las divisas presentes en los símbolos
const STATIC_PAIRS = [
  { base: "USD", quote: "EUR" },
  { base: "EUR", quote: "USD" },
  { base: "GBP", quote: "EUR" },
  { base: "EUR", quote: "GBP" },
];

interface CurrencyPair {
  base: string;
  quote: string;
}

async function getTrackedPairs(): Promise<CurrencyPair[]> {
  const pairs = [...STATIC_PAIRS];
  const seen = new Set(pairs.map((p) => `${p.base}/${p.quote}`));

  const symbols = await prisma.symbol.findMany({ select: { currency: true } });

  for (const { currency } of symbols) {
    if (!currency) continue;

    const code = currency.toUpperCase();
    const base = code === "GBX" ? "GBP" : code;
    if (base === "EUR") continue;

    const key = `${base}/EUR`;
    if (!seen.has(key)) {
      pairs.push({ base, quote: "EUR" });
      seen.add(key);
    }
  }

  return pairs;
}

async function upsertRate(record: { date: Date; base: string; quote: string; rate: number }) {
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

async function collectDailyRates() {
  logger.info("Recopilando tipos de cambio...");

  try {
    const pairs = await getTrackedPairs();

    for (const { base, quote } of pairs) {
      const record = await fetchDailyRate(base, quote);
      if (!record) continue;
      await upsertRate(record);
      logger.info(`✓ ${base}/${quote} → ${record.rate}`);
    }
  } catch (err) {
    logger.error(`Error recopilando tipos de cambio: ${(err as Error).message}`);
  }
}

async function importHistoricalRates() {
  try {
    // Comprobar si ya tenemos datos históricos
    const count = await prisma.exchangeRate.count();
    if (count > 0) {
      logger.info("Historial de forex ya existente, omitiendo importación inicial");
      return;
    }

    logger.info("Importando historial forex desde 2020...");
    const pairs = await getTrackedPairs();
    for (const { base, quote } of pairs) {
      const records = await fetchHistoricalRates(base, quote, "2020-01-01");
      for (const record of records) {
        await upsertRate(record);
      }
      logger.info(`✓ ${base}/${quote} → ${records.length} registros importados`);
    }
  } catch (err) {
    logger.error(`Error importando historial forex: ${(err as Error).message}`);
  }
}

export async function startForexScheduler() {
  // Importar historial la primera vez
  await importHistoricalRates();

  // Ejecutar hoy al arrancar
  await collectDailyRates();

  // Luego cada día a las 17:00 (el BCE publica a las 16:00 CET)
  cron.schedule("0 17 * * 1-5", collectDailyRates); // Solo días laborables
  logger.info("Forex scheduler activo. Intervalo: diario a las 17:00 (L-V)");
}
