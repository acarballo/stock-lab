export type NumericValue = number | string | { toString(): string };

export interface MonthlyDividendRow {
  paymentDate: Date | string;
  grossAmountLocal: NumericValue;
  withheldLocal: NumericValue;
  exchangeRate: NumericValue;
  withheldEur: NumericValue;
  netAmountEur: NumericValue;
}

export interface MonthlyDividendPoint {
  month: string;
  grossEur: number;
  netEur: number;
  taxesEur: number;
  payments: number;
}

export function localToEur(amountLocal: number, exchangeRate: number): number {
  return exchangeRate > 0 ? amountLocal / exchangeRate : 0;
}

export function monthKey(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function buildMonthlyDividendHistory(
  rows: MonthlyDividendRow[],
  now = new Date(),
): MonthlyDividendPoint[] {
  const parsedRows: { date: Date; row: MonthlyDividendRow }[] = [];

  for (const row of rows) {
    const date = row.paymentDate instanceof Date ? row.paymentDate : new Date(row.paymentDate);
    if (!Number.isNaN(date.getTime())) parsedRows.push({ date, row });
  }

  if (parsedRows.length === 0) return [];

  const earliest = new Date(Math.min(...parsedRows.map(({ date }) => date.getTime())));
  const start = new Date(Date.UTC(earliest.getUTCFullYear(), earliest.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  const buckets = new Map<
    string,
    { grossEur: number; netEur: number; taxesEur: number; payments: number }
  >();

  for (
    let cursor = start;
    cursor < end;
    cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1))
  ) {
    buckets.set(monthKey(cursor), { grossEur: 0, netEur: 0, taxesEur: 0, payments: 0 });
  }

  for (const { date, row } of parsedRows) {
    if (date < start || date >= end) continue;

    const bucket = buckets.get(monthKey(date));
    if (!bucket) continue;

    const exchangeRate = Number(row.exchangeRate);
    bucket.grossEur += localToEur(Number(row.grossAmountLocal), exchangeRate);
    bucket.netEur += Number(row.netAmountEur);
    bucket.taxesEur +=
      Number(row.withheldEur) + localToEur(Number(row.withheldLocal), exchangeRate);
    bucket.payments += 1;
  }

  return Array.from(buckets.entries()).map(([month, bucket]) => ({
    month,
    grossEur: roundMoney(bucket.grossEur),
    netEur: roundMoney(bucket.netEur),
    taxesEur: roundMoney(bucket.taxesEur),
    payments: bucket.payments,
  }));
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
