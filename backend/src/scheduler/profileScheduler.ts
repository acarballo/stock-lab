import cron from "node-cron";
import { fetchProfile, calculateDividendFrequency } from "../fetchers/profileFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";

async function getActiveSymbols(): Promise<string[]> {
  const rows = await prisma.symbol.findMany({
    where: { active: true },
    select: { symbol: true },
  });
  return rows.map((r) => r.symbol);
}

let running = false;

async function collectProfiles() {
  if (running) {
    logger.warn("Actualización de perfiles ya en curso, se omite este ciclo");
    return;
  }

  running = true;

  try {
    const symbols = await getActiveSymbols();

    if (symbols.length === 0) {
      logger.warn("No hay símbolos activos");
      return;
    }

    logger.info(`Actualizando perfiles para: ${symbols.join(", ")}`);

    for (const symbol of symbols) {
      const profile = await fetchProfile(symbol);
      if (!profile) continue;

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

      logger.info(
        `✓ ${symbol} → ${profile.sector ?? "sin sector"} | P/E: ${profile.peRatio ?? "N/A"} | MarketCap: ${profile.marketCap ?? "N/A"}`,
      );

      // Pausa para no saturar Yahoo Finance
      await new Promise((r) => setTimeout(r, 800));
    }
  } catch (err) {
    logger.error(`Error en la actualización de perfiles: ${(err as Error).message}`);
  } finally {
    running = false;
  }
}

export function startProfileScheduler() {
  collectProfiles();

  // Actualizar perfiles cada domingo a las 8:00 AM
  cron.schedule("0 8 * * 0", collectProfiles);
  logger.info("Profile scheduler activo. Intervalo: semanal (domingos 08:00)");
}
