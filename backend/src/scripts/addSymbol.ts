import "dotenv/config";
import axios from "axios";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";

async function getSymbolName(symbol: string): Promise<string> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`;
    const { data } = await axios.get(url, {
      params: { interval: "1d", range: "1d" },
      headers: { "User-Agent": "Mozilla/5.0" },
    });

    const meta = data?.chart?.result?.[0]?.meta;
    return meta?.longName ?? meta?.shortName ?? symbol;
  } catch {
    logger.warn(`No se pudo obtener el nombre de ${symbol}, se usará el símbolo como nombre`);
    return symbol;
  }
}

async function addSymbol(symbol: string) {
  const upper = symbol.toUpperCase().trim();

  // Verificar si ya existe
  const existing = await prisma.symbol.findUnique({
    where: { symbol: upper },
  });

  if (existing) {
    logger.warn(`El símbolo ${upper} ya existe (active: ${existing.active})`);

    // Si existe pero está inactivo, lo reactivamos
    if (!existing.active) {
      await prisma.symbol.update({
        where: { symbol: upper },
        data: { active: true },
      });
      logger.info(`✓ ${upper} reactivado`);
    }

    await prisma.$disconnect();
    return;
  }

  // Buscar nombre en Yahoo Finance
  logger.info(`Buscando información de ${upper} en Yahoo Finance...`);
  const name = await getSymbolName(upper);

  // Insertar en base de datos
  await prisma.symbol.create({
    data: { symbol: upper, name, active: true },
  });

  logger.info(`✓ ${upper} — "${name}" añadido correctamente`);
  await prisma.$disconnect();
}

// Leer argumento de consola
const symbol = process.argv[2];

if (!symbol) {
  console.error("❌ Uso: npm run symbol:add <SYMBOL>");
  console.error("   Ejemplo: npm run symbol:add TSLA");
  process.exit(1);
}

addSymbol(symbol).catch((err) => {
  logger.error(err.message);
  process.exit(1);
});
