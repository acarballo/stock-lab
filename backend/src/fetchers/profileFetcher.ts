import YahooFinance from "yahoo-finance2";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";
import { describeFetchError } from "../utils/fetchError";
import { classifyDividendFrequency } from "../services/dividendFrequency";

const yahooFinance = new YahooFinance();

export interface SymbolProfile {
  symbol: string;
  name: string | null;
  sector: string | null;
  industry: string | null;
  description: string | null;
  employees: number | null;
  website: string | null;
  country: string | null;
  exchange: string | null;
  marketCap: bigint | null;
  peRatio: number | null;
  forwardPeRatio: number | null;
  trailingEps: number | null;
  forwardEps: number | null;
  pegRatio: number | null;
  beta: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  dividendYield: number | null;
  payoutRatio: number | null;
  revenuePerShare: number | null;
  returnOnEquity: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  grossMargin: number | null;
  operatingMargin: number | null;
  profitMargin: number | null;
  currency: string | null;
}

export async function fetchProfile(
  symbol: string,
  onError?: (message: string) => void,
): Promise<SymbolProfile | null> {
  try {
    const summary = await yahooFinance.quoteSummary(symbol, {
      modules: ["assetProfile", "financialData", "defaultKeyStatistics", "summaryDetail", "price"],
    });

    const asset = summary.assetProfile as any;
    const financial = summary.financialData as any;
    const stats = summary.defaultKeyStatistics as any;
    const detail = summary.summaryDetail as any;
    const price = summary.price as any;

    return {
      symbol,
      name: price?.longName ?? price?.shortName ?? null,
      sector: asset?.sector ?? null,
      industry: asset?.industry ?? null,
      description: asset?.longBusinessSummary ?? null,
      employees: asset?.fullTimeEmployees ?? null,
      website: asset?.website ?? null,
      country: asset?.country ?? null,
      exchange: price?.exchangeName ?? null,
      marketCap: price?.marketCap ? BigInt(Math.round(price.marketCap)) : null,
      peRatio: detail?.trailingPE ?? null,
      forwardPeRatio: detail?.forwardPE ?? null,
      trailingEps: stats?.trailingEps ?? null,
      forwardEps: stats?.forwardEps ?? null,
      pegRatio: stats?.pegRatio ?? null,
      beta: stats?.beta ?? null,
      fiftyTwoWeekHigh: detail?.fiftyTwoWeekHigh ?? null,
      fiftyTwoWeekLow: detail?.fiftyTwoWeekLow ?? null,
      dividendYield: detail?.dividendYield ?? null,
      payoutRatio: detail?.payoutRatio ?? null,
      revenuePerShare: financial?.revenuePerShare ?? null,
      returnOnEquity: financial?.returnOnEquity ?? null,
      debtToEquity: financial?.debtToEquity ?? null,
      currentRatio: financial?.currentRatio ?? null,
      grossMargin: financial?.grossMargins ?? null,
      operatingMargin: financial?.operatingMargins ?? null,
      profitMargin: financial?.profitMargins ?? null,
      currency: price?.currency ?? null,
    };
  } catch (err) {
    const message = describeFetchError(err, `Yahoo profile ${symbol}`);
    onError?.(message);
    logger.error(message);
    return null;
  }
}

export async function calculateDividendFrequency(symbol: string): Promise<string> {
  // Obtener los últimos 8 dividendos ordenados por fecha
  const dividends = await prisma.dividend.findMany({
    where: { symbol },
    orderBy: { exDate: "desc" },
    take: 8,
    select: { exDate: true },
  });

  return classifyDividendFrequency(dividends.map((d) => d.exDate));
}
