import cron from "node-cron";
import { fetchFinancials } from "../fetchers/financialsFetcher";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";

async function getActiveSymbols(): Promise<string[]> {
  const rows = await prisma.symbol.findMany({
    where: { active: true },
    select: { symbol: true },
  });
  return rows.map((r) => r.symbol);
}

async function collectFinancials() {
  const symbols = await getActiveSymbols();

  if (symbols.length === 0) {
    logger.warn("No hay símbolos activos");
    return;
  }

  logger.info(`Recopilando fundamentales para: ${symbols.join(", ")}`);

  for (const symbol of symbols) {
    const records = await fetchFinancials(symbol);

    for (const record of records) {
      await prisma.financial.upsert({
        where: {
          symbol_period_periodType: {
            symbol:     record.symbol,
            period:     record.period,
            periodType: record.periodType,
          },
        },
        update: {
          revenue:              record.revenue,
          netIncome:            record.netIncome,
          eps:                  record.eps,
          grossProfit:          record.grossProfit,
          ebit:                 record.ebit,
          totalAssets:          record.totalAssets,
          totalLiabilities:     record.totalLiabilities,
          cashAndEquiv:         record.cashAndEquiv,
          totalEquity:          record.totalEquity,
          longTermDebt:         record.longTermDebt,
          operatingCashFlow:    record.operatingCashFlow,
          capitalExpenditures:  record.capitalExpenditures,
          freeCashFlow:         record.freeCashFlow,
        },
        create: {
          symbol:               record.symbol,
          period:               record.period,
          periodType:           record.periodType,
          revenue:              record.revenue,
          netIncome:            record.netIncome,
          eps:                  record.eps,
          grossProfit:          record.grossProfit,
          ebit:                 record.ebit,
          totalAssets:          record.totalAssets,
          totalLiabilities:     record.totalLiabilities,
          cashAndEquiv:         record.cashAndEquiv,
          totalEquity:          record.totalEquity,
          longTermDebt:         record.longTermDebt,
          operatingCashFlow:    record.operatingCashFlow,
          capitalExpenditures:  record.capitalExpenditures,
          freeCashFlow:         record.freeCashFlow,
        },
      });
    }

    if (records.length > 0) {
      logger.info(`✓ ${symbol} → ${records.length} períodos almacenados`);
    }

    // Pausa entre símbolos para no saturar Yahoo Finance
    await new Promise((r) => setTimeout(r, 1000));
  }
}

export function startFinancialsScheduler() {
  // Ejecuta al arrancar
  collectFinancials();

  // Luego cada domingo a las 7:00 AM
  // Los fundamentales se publican trimestralmente, no tiene sentido correrlo más
  cron.schedule("0 7 * * 0", collectFinancials);
  logger.info("Financials scheduler activo. Intervalo: semanal (domingos 07:00)");
}