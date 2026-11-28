import cron from "node-cron";
import { fetchDividends } from "../fetchers/dividendFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";
import { mapWithConcurrency } from "../utils/concurrency";

async function getActiveSymbols(): Promise<string[]> {
  const rows = await prisma.symbol.findMany({
    where: { active: true },
    select: { symbol: true },
  });
  return rows.map((r) => r.symbol);
}

let running = false;

async function collectDividends() {
  if (running) {
    logger.warn("Recolección de dividendos ya en curso, se omite este ciclo");
    return;
  }

  running = true;

  try {
    const symbols = await getActiveSymbols();

    if (symbols.length === 0) {
      logger.warn("No hay símbolos activos");
      return;
    }

    logger.info(`Recopilando dividendos para: ${symbols.join(", ")}`);

    await mapWithConcurrency(symbols, 3, async (symbol) => {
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
    });
  } catch (err) {
    logger.error(`Error en la recolección de dividendos: ${(err as Error).message}`);
  } finally {
    running = false;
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
