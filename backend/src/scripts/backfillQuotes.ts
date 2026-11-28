import "dotenv/config";
import { prisma } from "../db/prismaClient";
import { backfillSymbolHistory } from "../services/quoteHistory";
import { logger } from "../utils/logger";

function readArg(prefix: string): string | undefined {
  const arg = process.argv.slice(2).find((value) => value.startsWith(`--${prefix}=`));
  return arg?.slice(prefix.length + 3);
}

async function main() {
  const range = readArg("range") ?? "1y";
  const symbolArg =
    readArg("symbol") ?? process.argv.slice(2).find((value) => !value.startsWith("--"));

  let symbols: string[];

  if (symbolArg) {
    symbols = [symbolArg.toUpperCase()];
  } else {
    const rows = await prisma.symbol.findMany({
      where: { active: true },
      select: { symbol: true },
      orderBy: { symbol: "asc" },
    });
    symbols = rows.map((row) => row.symbol);
  }

  if (symbols.length === 0) {
    logger.warn("No hay símbolos para rellenar");
    return;
  }

  logger.info(`Backfill de ${symbols.length} símbolo(s), rango ${range}`);

  let total = 0;

  for (let i = 0; i < symbols.length; i++) {
    const symbol = symbols[i];
    const processed = await backfillSymbolHistory(symbol, range);
    total += processed;

    if (i < symbols.length - 1) {
      // Pausa para no saturar Yahoo Finance
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  logger.info(`Backfill completado: ${total} barras procesadas`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  logger.error((err as Error).message);
  await prisma.$disconnect();
  process.exit(1);
});
