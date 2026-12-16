import type { DividendMonthlyPoint } from "./api";

export function monthIndex(month: string): number {
  const [year, monthNumber] = month.split("-").map(Number);
  return year * 12 + (monthNumber - 1);
}

export function monthFromIndex(index: number): string {
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${year}-${String(month).padStart(2, "0")}`;
}

export interface YearWindow {
  data: DividendMonthlyPoint[];
  maxOffset: number;
}

export function buildYearWindow(history: DividendMonthlyPoint[], offsetMonths: number): YearWindow {
  if (history.length === 0) return { data: [], maxOffset: 0 };

  const byMonth = new Map(history.map((point) => [point.month, point]));
  const indexes = history.map((point) => monthIndex(point.month));
  const earliestIndex = Math.min(...indexes);
  const latestIndex = Math.max(...indexes);
  const maxOffset = Math.max(0, Math.floor((latestIndex - earliestIndex) / 12) * 12);
  const requested = Number.isFinite(offsetMonths) ? Math.round(offsetMonths / 12) * 12 : 0;
  const offset = Math.min(maxOffset, Math.max(0, requested));
  const endIndex = latestIndex - offset;

  const data = Array.from({ length: 12 }, (_, index) => {
    const month = monthFromIndex(endIndex - 11 + index);
    return byMonth.get(month) ?? { month, grossEur: 0, netEur: 0, taxesEur: 0, payments: 0 };
  });

  return { data, maxOffset };
}
