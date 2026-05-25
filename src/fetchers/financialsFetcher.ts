import axios from "axios";
import { logger } from "../utils/logger";

export interface FinancialRecord {
  symbol:               string;
  period:               Date;
  periodType:           "annual" | "quarterly";
  revenue:              number | null;
  netIncome:            number | null;
  eps:                  number | null;
  grossProfit:          number | null;
  ebit:                 number | null;
  totalAssets:          number | null;
  totalLiabilities:     number | null;
  cashAndEquiv:         number | null;
  totalEquity:          number | null;
  longTermDebt:         number | null;
  operatingCashFlow:    number | null;
  capitalExpenditures:  number | null;
  freeCashFlow:         number | null;
}

// Cache de autenticación
let cachedCrumb: string | null = null;
let cachedCookie: string | null = null;

async function getAuth(): Promise<{ crumb: string; cookie: string } | null> {
  if (cachedCrumb && cachedCookie) return { crumb: cachedCrumb, cookie: cachedCookie };

  try {
    // Paso 1 — visitar Yahoo Finance para obtener cookie
    const pageRes = await axios.get("https://finance.yahoo.com", {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
      maxRedirects: 5,
    });

    const cookie = pageRes.headers["set-cookie"]
      ?.map((c: string) => c.split(";")[0])
      .join("; ") ?? "";

    if (!cookie) throw new Error("No se obtuvo cookie");

    // Paso 2 — obtener crumb
    const crumbRes = await axios.get(
      "https://query1.finance.yahoo.com/v1/test/getcrumb",
      {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          "Cookie": cookie,
        },
      }
    );

    const crumb = String(crumbRes.data).trim();
    if (!crumb || crumb.includes("<") || crumb.includes("{")) {
      throw new Error(`Crumb inválido: ${crumb.substring(0, 50)}`);
    }

    cachedCrumb  = crumb;
    cachedCookie = cookie;
    logger.info(`Auth Yahoo Finance OK — crumb: ${crumb}`);
    return { crumb, cookie };

  } catch (err) {
    logger.error(`Error obteniendo auth: ${(err as Error).message}`);
    return null;
  }
}

const ANNUAL_TYPES = [
  "annualTotalRevenue", "annualNetIncome", "annualBasicEPS",
  "annualGrossProfit", "annualEBIT", "annualTotalAssets",
  "annualTotalLiabilitiesNetMinorityInterest", "annualCashAndCashEquivalents",
  "annualStockholdersEquity", "annualLongTermDebt",
  "annualOperatingCashFlow", "annualCapitalExpenditure", "annualFreeCashFlow",
];

const QUARTERLY_TYPES = [
  "quarterlyTotalRevenue", "quarterlyNetIncome", "quarterlyBasicEPS",
  "quarterlyGrossProfit", "quarterlyEBIT", "quarterlyTotalAssets",
  "quarterlyTotalLiabilitiesNetMinorityInterest", "quarterlyCashAndCashEquivalents",
  "quarterlyStockholdersEquity", "quarterlyLongTermDebt",
  "quarterlyOperatingCashFlow", "quarterlyCapitalExpenditure", "quarterlyFreeCashFlow",
];

function val(data: Record<string, any[]>, key: string, date: string): number | null {
  const entry = (data[key] ?? []).find((e: any) => e.date === date);
  return entry?.reportedValue?.raw ?? null;
}

async function fetchPeriodFinancials(
  symbol: string,
  periodType: "annual" | "quarterly",
  auth: { crumb: string; cookie: string }
): Promise<FinancialRecord[]> {
  const types     = periodType === "annual" ? ANNUAL_TYPES : QUARTERLY_TYPES;
  const p         = periodType === "annual" ? "annual" : "quarterly";
  const revenueKey = `${p}TotalRevenue`;

  const url = `https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${symbol}`;
  const { data } = await axios.get(url, {
    params: {
      type:    types.join(","),
      period1: 1546300800, // 2019-01-01
      period2: 9999999999,
      crumb:   auth.crumb,
    },
    headers: {
      "User-Agent": "Mozilla/5.0",
      "Cookie":     auth.cookie,
    },
  });

  const timeseries: any[] = data?.timeseries?.result ?? [];

  // Convertir array de series en objeto { key: entries[] }
  const byKey: Record<string, any[]> = {};
  for (const series of timeseries) {
    for (const key of types) {
      if (series[key]) byKey[key] = series[key];
    }
  }

  const dates: string[] = (byKey[revenueKey] ?? [])
    .map((e: any) => e.date)
    .filter(Boolean);

  if (dates.length === 0) return [];

  return dates.map((date) => ({
    symbol,
    period:              new Date(date),
    periodType,
    revenue:             val(byKey, `${p}TotalRevenue`, date),
    netIncome:           val(byKey, `${p}NetIncome`, date),
    eps:                 val(byKey, `${p}BasicEPS`, date),
    grossProfit:         val(byKey, `${p}GrossProfit`, date),
    ebit:                val(byKey, `${p}EBIT`, date),
    totalAssets:         val(byKey, `${p}TotalAssets`, date),
    totalLiabilities:    val(byKey, `${p}TotalLiabilitiesNetMinorityInterest`, date),
    cashAndEquiv:        val(byKey, `${p}CashAndCashEquivalents`, date),
    totalEquity:         val(byKey, `${p}StockholdersEquity`, date),
    longTermDebt:        val(byKey, `${p}LongTermDebt`, date),
    operatingCashFlow:   val(byKey, `${p}OperatingCashFlow`, date),
    capitalExpenditures: val(byKey, `${p}CapitalExpenditure`, date),
    freeCashFlow:        val(byKey, `${p}FreeCashFlow`, date),
  }));
}

export async function fetchFinancials(symbol: string): Promise<FinancialRecord[]> {
  try {
    const auth = await getAuth();
    if (!auth) throw new Error("No se pudo obtener autenticación de Yahoo Finance");

    const [annuals, quarterlies] = await Promise.all([
      fetchPeriodFinancials(symbol, "annual", auth),
      fetchPeriodFinancials(symbol, "quarterly", auth),
    ]);

    const records = [...annuals, ...quarterlies];
    logger.info(`${symbol} → ${annuals.length} anuales, ${quarterlies.length} trimestrales`);
    return records;

  } catch (err) {
    // Si falla la auth, limpiar cache para reintentar
    cachedCrumb  = null;
    cachedCookie = null;
    logger.error(`Error fetching financials ${symbol}: ${(err as Error).message}`);
    return [];
  }
}