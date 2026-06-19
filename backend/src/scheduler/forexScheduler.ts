import cron from "node-cron";
import { fetchDailyRate, fetchHistoricalRates } from "../fetchers/forexFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";

// Pares de divisas a monitorizar
const PAIRS = [
  { base: "USD", quote: "EUR" },
  { base: "EUR", quote: "USD" },
  { base: "GBP", quote: "EUR" },
  { base: "EUR", quote: "GBP" },
];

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

  for (const { base, quote } of PAIRS) {
    const record = await fetchDailyRate(base, quote);
    if (!record) continue;
    await upsertRate(record);
    logger.info(`✓ ${base}/${quote} → ${record.rate}`);
  }
}

async function importHistoricalRates() {
  // Comprobar si ya tenemos datos históricos
  const count = await prisma.exchangeRate.count();
  if (count > 0) {
    logger.info("Historial de forex ya existente, omitiendo importación inicial");
    return;
  }

  logger.info("Importando historial forex desde 2020...");
  for (const { base, quote } of PAIRS) {
    const records = await fetchHistoricalRates(base, quote, "2020-01-01");
    for (const record of records) {
      await upsertRate(record);
    }
    logger.info(`✓ ${base}/${quote} → ${records.length} registros importados`);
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
