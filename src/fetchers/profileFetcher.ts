import YahooFinance from "yahoo-finance2";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";

const yahooFinance = new YahooFinance();

export interface SymbolProfile {
  symbol:           string;
  name:             string | null;
  sector:           string | null;
  industry:         string | null;
  description:      string | null;
  employees:        number | null;
  website:          string | null;
  country:          string | null;
  exchange:         string | null;
  marketCap:        bigint | null;
  peRatio:          number | null;
  pegRatio:         number | null;
  beta:             number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow:  number | null;
  dividendYield:    number | null;
  payoutRatio:      number | null;
  revenuePerShare:  number | null;
  returnOnEquity:   number | null;
  debtToEquity:     number | null;
  currentRatio:     number | null;
  grossMargin:      number | null;
  operatingMargin:  number | null;
  profitMargin:     number | null;
}

export async function fetchProfile(symbol: string): Promise<SymbolProfile | null> {
  try {
    const summary = await yahooFinance.quoteSummary(symbol, {
      modules: [
        "assetProfile",
        "financialData",
        "defaultKeyStatistics",
        "summaryDetail",
        "price",
      ],
    });

    const asset    = summary.assetProfile      as any;
    const financial = summary.financialData    as any;
    const stats    = summary.defaultKeyStatistics as any;
    const detail   = summary.summaryDetail     as any;
    const price    = summary.price             as any;

    return {
      symbol,
      name:             price?.longName             ?? price?.shortName    ?? null,
      sector:           asset?.sector                                       ?? null,
      industry:         asset?.industry                                     ?? null,
      description:      asset?.longBusinessSummary                          ?? null,
      employees:        asset?.fullTimeEmployees                            ?? null,
      website:          asset?.website                                      ?? null,
      country:          asset?.country                                      ?? null,
      exchange:         price?.exchangeName                                 ?? null,
      marketCap:        price?.marketCap        ? BigInt(Math.round(price.marketCap)) : null,
      peRatio:          detail?.trailingPE                                  ?? null,
      pegRatio:         stats?.pegRatio                                     ?? null,
      beta:             stats?.beta                                         ?? null,
      fiftyTwoWeekHigh: detail?.fiftyTwoWeekHigh                           ?? null,
      fiftyTwoWeekLow:  detail?.fiftyTwoWeekLow                            ?? null,
      dividendYield:    detail?.dividendYield                               ?? null,
      payoutRatio:      detail?.payoutRatio                                 ?? null,
      revenuePerShare:  financial?.revenuePerShare                          ?? null,
      returnOnEquity:   financial?.returnOnEquity                           ?? null,
      debtToEquity:     financial?.debtToEquity                             ?? null,
      currentRatio:     financial?.currentRatio                             ?? null,
      grossMargin:      financial?.grossMargins                             ?? null,
      operatingMargin:  financial?.operatingMargins                         ?? null,
      profitMargin:     financial?.profitMargins                            ?? null,
    };

  } catch (err) {
    logger.error(`Error fetching profile ${symbol}: ${(err as Error).message}`);
    return null;
  }
}

export async function calculateDividendFrequency(symbol: string): Promise<string> {
  // Obtener los últimos 8 dividendos ordenados por fecha
  const dividends = await prisma.dividend.findMany({
    where:   { symbol },
    orderBy: { exDate: "desc" },
    take:    8,
    select:  { exDate: true },
  });

  if (dividends.length < 2) return "unknown";

  // Calcular intervalos en días entre pagos consecutivos
  const intervals: number[] = [];
  for (let i = 0; i < dividends.length - 1; i++) {
    const diffMs   = dividends[i].exDate.getTime() - dividends[i + 1].exDate.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    intervals.push(diffDays);
  }

  // Media de intervalos
  const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;

  if      (avg <= 45)  return "monthly";
  else if (avg <= 105) return "quarterly";
  else if (avg <= 200) return "semiannual";
  else if (avg <= 400) return "annual";
  else                 return "unknown";
}