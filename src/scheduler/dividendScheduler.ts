import cron from "node-cron";
import { fetchDividends } from "../fetchers/dividendFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";

async function getActiveSymbols(): Promise<string[]> {
  const rows = await prisma.symbol.findMany({
    where: { active: true },
    select: { symbol: true },
  });
  return rows.map((r) => r.symbol);
}

async function collectDividends() {
  const symbols = await getActiveSymbols();

  if (symbols.length === 0) {
    logger.warn("No hay símbolos activos");
    return;
  }

  logger.info(`Recopilando dividendos para: ${symbols.join(", ")}`);

  for (const symbol of symbols) {
    const dividends = await fetchDividends(symbol);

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

    if (dividends.length > 0) {
      logger.info(`✓ ${symbol} → ${dividends.length} dividendos almacenados`);
    }
  }
}

export function startDividendScheduler() {
  // Ejecuta al arrancar
  collectDividends();

  // Luego una vez al día a las 6:00 AM
  // Los dividendos no cambian cada minuto, no tiene sentido correrlo más frecuente
  cron.schedule("0 6 * * *", collectDividends);
  logger.info("Dividend scheduler activo. Intervalo: diario a las 06:00");
}
