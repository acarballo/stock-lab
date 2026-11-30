import cron from "node-cron";
import { fetchDividends } from "../fetchers/dividendFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";
import { mapWithConcurrency } from "../utils/concurrency";
import { recordIncident, runTask, type TaskTrigger } from "../services/taskRunner";
import { registerTask } from "../services/taskRegistry";

registerTask({ name: "dividends", label: "Dividendos", schedule: "diario 06:00" });

async function getActiveSymbols(): Promise<string[]> {
  const rows = await prisma.symbol.findMany({
    where: { active: true },
    select: { symbol: true },
  });
  return rows.map((r) => r.symbol);
}

async function collectDividends(trigger: TaskTrigger) {
  await runTask("dividends", trigger, async () => {
    const symbols = await getActiveSymbols();

    if (symbols.length === 0) {
      logger.warn("No hay símbolos activos");
      return { processed: 0, errors: 0, message: "Sin símbolos activos" };
    }

    logger.info(`Recopilando dividendos para: ${symbols.join(", ")}`);

    let processed = 0;
    let errors = 0;

    await mapWithConcurrency(symbols, 3, async (symbol) => {
      let failed = false;
      const dividends = await fetchDividends(symbol, (message) => {
        failed = true;
        void recordIncident({ task: "dividends", symbol, message });
      });

      if (failed) {
        errors += 1;
        return;
      }

      for (const div of dividends) {
        await prisma.dividend.upsert({
          where: {
            symbol_exDate: {
              symbol: div.symbol,
              exDate: div.exDate,
            },
          },
          update: {
            amount: div.amount,
          },
          create: {
            symbol: div.symbol,
            exDate: div.exDate,
            amount: div.amount,
          },
        });
      }

      processed += 1;

      if (dividends.length > 0) {
        logger.info(`✓ ${symbol} → ${dividends.length} dividendos almacenados`);
      }
    });

    return { processed, errors };
  });
}

export function startDividendScheduler() {
  // Ejecuta al arrancar
  collectDividends("boot");

  // Luego una vez al día a las 6:00 AM
  // Los dividendos no cambian cada minuto, no tiene sentido correrlo más frecuente
  const task = cron.schedule("0 6 * * *", () => collectDividends("cron"), { name: "dividends" });
  registerTask({
    name: "dividends",
    label: "Dividendos",
    schedule: "diario 06:00",
    scheduledTask: task,
  });
  logger.info("Dividend scheduler activo. Intervalo: diario a las 06:00");
}
