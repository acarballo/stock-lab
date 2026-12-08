import cron from "node-cron";
import { fetchProfile, calculateDividendFrequency } from "../fetchers/profileFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";
import { recordIncident, runTask, type TaskTrigger } from "../services/taskRunner";
import { registerTask } from "../services/taskRegistry";
import { nextSundayAt } from "../services/schedule";

registerTask({
  name: "profiles",
  label: "Perfiles",
  schedule: "domingos 08:00",
  nextRun: () => nextSundayAt(8),
});

async function getActiveSymbols(): Promise<string[]> {
  const rows = await prisma.symbol.findMany({
    where: { active: true },
    select: { symbol: true },
  });
  return rows.map((r) => r.symbol);
}

async function collectProfiles(trigger: TaskTrigger) {
  await runTask("profiles", trigger, async () => {
    const symbols = await getActiveSymbols();

    if (symbols.length === 0) {
      logger.warn("No hay símbolos activos");
      return { processed: 0, errors: 0, message: "Sin símbolos activos" };
    }

    logger.info(`Actualizando perfiles para: ${symbols.join(", ")}`);

    let processed = 0;
    let errors = 0;

    for (const symbol of symbols) {
      let failed = false;
      const profile = await fetchProfile(symbol, (message) => {
        failed = true;
        void recordIncident({ task: "profiles", symbol, message });
      });

      if (!profile) {
        errors += 1;
        if (!failed) {
          void recordIncident({
            task: "profiles",
            symbol,
            message: "Yahoo no devolvió datos del perfil",
          });
        }
      } else {
        try {
          const frequency = await calculateDividendFrequency(symbol);

          await prisma.symbol.update({
            where: { symbol },
            data: {
              name: profile.name,
              sector: profile.sector,
              industry: profile.industry,
              description: profile.description,
              employees: profile.employees,
              website: profile.website,
              country: profile.country,
              exchange: profile.exchange,
              marketCap: profile.marketCap,
              peRatio: profile.peRatio,
              forwardPeRatio: profile.forwardPeRatio,
              trailingEps: profile.trailingEps,
              forwardEps: profile.forwardEps,
              pegRatio: profile.pegRatio,
              beta: profile.beta,
              fiftyTwoWeekHigh: profile.fiftyTwoWeekHigh,
              fiftyTwoWeekLow: profile.fiftyTwoWeekLow,
              dividendYield: profile.dividendYield,
              payoutRatio: profile.payoutRatio,
              revenuePerShare: profile.revenuePerShare,
              returnOnEquity: profile.returnOnEquity,
              debtToEquity: profile.debtToEquity,
              currentRatio: profile.currentRatio,
              grossMargin: profile.grossMargin,
              operatingMargin: profile.operatingMargin,
              profitMargin: profile.profitMargin,
              frequency,
              profileUpdatedAt: new Date(),
              currency: profile.currency,
            },
          });

          processed += 1;
          logger.info(
            `✓ ${symbol} → ${profile.sector ?? "sin sector"} | P/E: ${profile.peRatio ?? "N/A"} | MarketCap: ${profile.marketCap ?? "N/A"}`,
          );
        } catch (err) {
          errors += 1;
          void recordIncident({
            task: "profiles",
            symbol,
            message: (err as Error).message,
          });
        }
      }

      // Pausa para no saturar Yahoo Finance
      await new Promise((r) => setTimeout(r, 800));
    }

    return { processed, errors };
  });
}

export function startProfileScheduler() {
  collectProfiles("boot");

  // Actualizar perfiles cada domingo a las 8:00 AM. Se comprueba el día en el
  // callback porque node-cron 4.2.1 calcula mal las expresiones con weekday.
  const task = cron.schedule(
    "0 8 * * *",
    () => {
      if (new Date().getDay() !== 0) return;
      void collectProfiles("cron");
    },
    { name: "profiles" },
  );
  registerTask({
    name: "profiles",
    label: "Perfiles",
    schedule: "domingos 08:00",
    scheduledTask: task,
    nextRun: () => nextSundayAt(8),
  });
  logger.info("Profile scheduler activo. Intervalo: semanal (domingos 08:00)");
}
