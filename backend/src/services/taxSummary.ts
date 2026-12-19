import type { NumericValue } from "./dividendMonthly";
import {
  buildTaxDividendSummary,
  type TaxDividendRow,
  type TaxDividendSourceRow,
  type TaxSymbolInfo,
} from "./taxDividends";

export interface TaxInterestSourceRow {
  id: number;
  entityId: number;
  accrualDate: Date | string;
  paymentDate: Date | string;
  grossAmountEur: NumericValue;
  withheldEur: NumericValue;
  netAmountEur: NumericValue;
  notes: string | null;
  entity?: { name: string } | null;
}

export interface TaxInterestRow {
  id: number;
  entityId: number;
  entityName: string;
  accrualDate: string;
  paymentDate: string;
  grossEur: number;
  withheldEur: number;
  netEur: number;
  notes: string | null;
}

export interface TaxSummary {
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
  interestRows: TaxInterestRow[];
  box0027: {
    grossIncomeEur: number;
    withheldEur: number;
    netEur: number;
  };
}

export interface TaxSummaryInput {
  dividends: TaxDividendSourceRow[];
  symbols: TaxSymbolInfo[];
  interests: TaxInterestSourceRow[];
  requestedYear?: number;
  currentYear?: number;
}

function toUtcDate(value: Date | string): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

export function buildTaxSummary(input: TaxSummaryInput): TaxSummary {
  const currentYear = input.currentYear ?? new Date().getUTCFullYear();
  const years = new Set<number>();

  for (const row of input.dividends) {
    const date = toUtcDate(row.exDate);
    if (date) years.add(date.getUTCFullYear());
  }
  for (const row of input.interests) {
    const date = toUtcDate(row.accrualDate);
    if (date) years.add(date.getUTCFullYear());
  }

  const availableYears = [...years].sort((a, b) => b - a);
  const selectedYear =
    input.requestedYear != null && Number.isFinite(input.requestedYear)
      ? Math.floor(input.requestedYear)
      : availableYears.includes(currentYear)
        ? currentYear
        : (availableYears[0] ?? currentYear);

  const dividendSummary = buildTaxDividendSummary(
    input.dividends,
    input.symbols,
    selectedYear,
    currentYear,
  );

  let grossTotal = 0;
  let withheldTotal = 0;
  let netTotal = 0;
  const interestRows: TaxInterestRow[] = [];

  for (const row of input.interests) {
    const accrualDate = toUtcDate(row.accrualDate);
    const paymentDate = toUtcDate(row.paymentDate);
    if (!accrualDate || !paymentDate || accrualDate.getUTCFullYear() !== selectedYear) continue;

    const gross = Number(row.grossAmountEur);
    const withheld = Number(row.withheldEur);
    const net = Number(row.netAmountEur);

    grossTotal += gross;
    withheldTotal += withheld;
    netTotal += net;

    interestRows.push({
      id: row.id,
      entityId: row.entityId,
      entityName: row.entity?.name ?? "",
      accrualDate: accrualDate.toISOString(),
      paymentDate: paymentDate.toISOString(),
      grossEur: roundMoney(gross),
      withheldEur: roundMoney(withheld),
      netEur: roundMoney(net),
      notes: row.notes,
    });
  }

  interestRows.sort((a, b) => a.accrualDate.localeCompare(b.accrualDate) || a.id - b.id);

  return {
    year: selectedYear,
    availableYears,
    rows: dividendSummary.rows,
    box0029: dividendSummary.box0029,
    box0588: dividendSummary.box0588,
    interestRows,
    box0027: {
      grossIncomeEur: roundMoney(grossTotal),
      withheldEur: roundMoney(withheldTotal),
      netEur: roundMoney(netTotal),
    },
  };
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
