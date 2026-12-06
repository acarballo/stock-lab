import "dotenv/config";
import axios from "axios";
import { prisma } from "../db/prismaClient";
import { backfillSymbolHistory } from "../services/quoteHistory";
import { refreshCurrencyPair } from "../services/exchangeRates";
import { logger } from "../utils/logger";

interface SymbolInfo {
  name: string;
  currency: string;
}

async function getSymbolInfo(symbol: string): Promise<SymbolInfo> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`;
    const { data } = await axios.get(url, {
      params: { interval: "1d", range: "1d" },
      headers: { "User-Agent": "Mozilla/5.0" },
    });

    const meta = data?.chart?.result?.[0]?.meta;

    return {
      name: meta?.longName ?? meta?.shortName ?? symbol,
      currency: meta?.currency ?? "USD",
    };
  } catch {
    logger.warn(`No se pudo obtener información de ${symbol}, se usarán valores por defecto`);
    return { name: symbol, currency: "USD" };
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

  // Buscar nombre y divisa en Yahoo Finance
  logger.info(`Buscando información de ${upper} en Yahoo Finance...`);
  const { name, currency } = await getSymbolInfo(upper);

  // Insertar en base de datos
  await prisma.symbol.create({
    data: { symbol: upper, name, active: true, currency },
  });

  logger.info(`✓ ${upper} — "${name}" (${currency}) añadido correctamente`);

  const bars = await backfillSymbolHistory(upper);
  logger.info(`✓ ${upper} → ${bars} barras diarias importadas`);

  await refreshCurrencyPair(currency);
  logger.info(`✓ ${upper} → par de divisa ${currency} actualizado`);

  await prisma.$disconnect();
}

// Leer argumento de consola
const symbol = process.argv[2];

if (!symbol) {
  logger.error("❌ Uso: npm run symbol:add <SYMBOL>");
  logger.error("   Ejemplo: npm run symbol:add TSLA");
  process.exit(1);
}

addSymbol(symbol).catch((err) => {
  logger.error(err.message);
  process.exit(1);
});
