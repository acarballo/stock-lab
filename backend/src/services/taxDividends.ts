import { localToEur, type NumericValue } from "./dividendMonthly";

export interface TaxDividendSourceRow {
  id: number;
  symbol: string;
  paymentDate: Date | string;
  exDate: Date | string;
  currency: string;
  grossAmountLocal: NumericValue;
  withheldLocal: NumericValue;
  exchangeRate: NumericValue;
  withheldEur: NumericValue;
  netAmountEur: NumericValue;
}

export interface TaxSymbolInfo {
  symbol: string;
  name: string | null;
  country: string | null;
}

export interface TaxDividendRow {
  id: number;
  symbol: string;
  name: string | null;
  country: string | null;
  currency: string;
  exDate: string;
  paymentDate: string;
  grossEur: number;
  originWithheldEur: number;
  destinationWithheldEur: number;
  netEur: number;
  countsFor0588: boolean;
}

export interface TaxDividendSummary {
  year: number;
  availableYears: number[];
  rows: TaxDividendRow[];
  box0029: {
    grossIncomeEur: number;
    destinationWithheldEur: number;
  };
  box0588: {
    foreignGrossEur: number;
    foreignTaxPaidEur: number;
  };
}

function parseDate(value: Date | string): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function buildTaxDividendSummary(
  rows: TaxDividendSourceRow[],
  symbols: TaxSymbolInfo[],
  requestedYear?: number,
  currentYear = new Date().getUTCFullYear(),
): TaxDividendSummary {
  const symbolByCode = new Map(symbols.map((symbol) => [symbol.symbol, symbol]));
  const validRows: { row: TaxDividendSourceRow; exDate: Date; paymentDate: Date }[] = [];
  const years = new Set<number>();

  for (const row of rows) {
    const exDate = parseDate(row.exDate);
    const paymentDate = parseDate(row.paymentDate);
    if (!exDate || !paymentDate) continue;

    validRows.push({ row, exDate, paymentDate });
    years.add(exDate.getUTCFullYear());
  }

  const availableYears = [...years].sort((a, b) => b - a);
  const selectedYear =
    requestedYear != null && Number.isFinite(requestedYear)
      ? Math.floor(requestedYear)
      : availableYears.includes(currentYear)
        ? currentYear
        : (availableYears[0] ?? currentYear);

  let grossIncomeEur = 0;
  let destinationWithheldEur = 0;
  let foreignGrossEur = 0;
  let foreignTaxPaidEur = 0;
  const mappedRows: TaxDividendRow[] = [];

  for (const { row, exDate, paymentDate } of validRows) {
    if (exDate.getUTCFullYear() !== selectedYear) continue;

    const symbolInfo = symbolByCode.get(row.symbol);
    const country = symbolInfo?.country ?? null;
    const exchangeRate = Number(row.exchangeRate);
    const gross = localToEur(Number(row.grossAmountLocal), exchangeRate);
    const originWithheld = localToEur(Number(row.withheldLocal), exchangeRate);
    const destinationWithheld = Number(row.withheldEur);
    const net = Number(row.netAmountEur);
    const isSpanish = country?.trim().toLowerCase() === "spain";
    const countsFor0588 = originWithheld > 0 && !isSpanish;

    grossIncomeEur += gross;
    destinationWithheldEur += destinationWithheld;
    if (countsFor0588) {
      foreignGrossEur += gross;
      foreignTaxPaidEur += originWithheld;
    }

    mappedRows.push({
      id: row.id,
      symbol: row.symbol,
      name: symbolInfo?.name ?? null,
      country,
      currency: row.currency,
      exDate: exDate.toISOString(),
      paymentDate: paymentDate.toISOString(),
      grossEur: roundMoney(gross),
      originWithheldEur: roundMoney(originWithheld),
      destinationWithheldEur: roundMoney(destinationWithheld),
      netEur: roundMoney(net),
      countsFor0588,
    });
  }

  mappedRows.sort((a, b) => a.exDate.localeCompare(b.exDate) || a.symbol.localeCompare(b.symbol));

  return {
    year: selectedYear,
    availableYears,
    rows: mappedRows,
    box0029: {
      grossIncomeEur: roundMoney(grossIncomeEur),
      destinationWithheldEur: roundMoney(destinationWithheldEur),
    },
    box0588: {
      foreignGrossEur: roundMoney(foreignGrossEur),
      foreignTaxPaidEur: roundMoney(foreignTaxPaidEur),
    },
  };
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
