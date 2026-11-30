import cron from "node-cron";
import { fetchDailyRate, fetchHistoricalRates } from "../fetchers/forexFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";
import { recordIncident, runTask, type TaskTrigger } from "../services/taskRunner";
import { registerTask } from "../services/taskRegistry";
import { nextWeekdayAt } from "../services/schedule";

// Pares de divisas base; se amplían con las divisas presentes en los símbolos
const STATIC_PAIRS = [
  { base: "USD", quote: "EUR" },
  { base: "EUR", quote: "USD" },
  { base: "GBP", quote: "EUR" },
  { base: "EUR", quote: "GBP" },
];

registerTask({
  name: "forex",
  label: "Tipos de cambio",
  schedule: "diario 17:00 (L-V)",
  nextRun: () => nextWeekdayAt(17),
});
registerTask({
  name: "forex-history",
  label: "Histórico forex",
  schedule: "al arrancar si está vacío",
});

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

async function collectDailyRates(trigger: TaskTrigger) {
  await runTask("forex", trigger, async () => {
    logger.info("Recopilando tipos de cambio...");

    const pairs = await getTrackedPairs();
    let processed = 0;
    let errors = 0;

    for (const { base, quote } of pairs) {
      let failed = false;
      const record = await fetchDailyRate(base, quote, (message) => {
        failed = true;
        void recordIncident({ task: "forex", symbol: `${base}/${quote}`, message });
      });

      if (!record || failed) {
        errors += 1;
        continue;
      }

      await upsertRate(record);
      processed += 1;
      logger.info(`✓ ${base}/${quote} → ${record.rate}`);
    }

    return { processed, errors };
  });
}

async function importHistoricalRates() {
  const count = await prisma.exchangeRate.count();
  if (count > 0) {
    logger.info("Historial de forex ya existente, omitiendo importación inicial");
    return;
  }

  await runTask("forex-history", "boot", async () => {
    logger.info("Importando historial forex desde 2020...");

    const pairs = await getTrackedPairs();
    let processed = 0;
    let errors = 0;

    for (const { base, quote } of pairs) {
      let failed = false;
      const records = await fetchHistoricalRates(base, quote, "2020-01-01", (message) => {
        failed = true;
        void recordIncident({ task: "forex-history", symbol: `${base}/${quote}`, message });
      });

      if (failed) {
        errors += 1;
        continue;
      }

      for (const record of records) {
        await upsertRate(record);
      }

      processed += records.length;
      logger.info(`✓ ${base}/${quote} → ${records.length} registros importados`);
    }

    return { processed, errors };
  });
}

export async function startForexScheduler() {
  // Importar historial la primera vez
  await importHistoricalRates();

  // Ejecutar hoy al arrancar
  await collectDailyRates("boot");

  // Luego cada día a las 17:00 (el BCE publica a las 16:00 CET). Se comprueba
  // el día en el callback porque node-cron 4.2.1 calcula mal los weekdays.
  const task = cron.schedule(
    "0 17 * * *",
    () => {
      const day = new Date().getDay();
      if (day === 0 || day === 6) return;
      void collectDailyRates("cron");
    },
    { name: "forex" },
  );
  registerTask({
    name: "forex",
    label: "Tipos de cambio",
    schedule: "diario 17:00 (L-V)",
    scheduledTask: task,
    nextRun: () => nextWeekdayAt(17),
  });
  logger.info("Forex scheduler activo. Intervalo: diario a las 17:00 (L-V)");
}
