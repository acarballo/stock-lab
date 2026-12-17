import { classifyDividendFrequency } from "./dividendFrequency";
import { localToEur, type NumericValue } from "./dividendMonthly";

export interface ForecastPositionInput {
  symbol: string;
  shares: number;
}

export interface ForecastSymbolInput {
  symbol: string;
  name: string | null;
  currency: string | null;
  frequency: string | null;
}

export interface ForecastDividendInput {
  symbol: string;
  exDate: Date | string;
  amount: NumericValue;
}

export interface ForecastReceivedInput {
  symbol: string;
  exDate: Date | string;
  paymentDate: Date | string;
  grossAmountLocal: NumericValue;
  exchangeRate: NumericValue;
  netAmountEur: NumericValue;
}

export interface DividendForecastEvent {
  symbol: string;
  name: string | null;
  exDate: string;
  paymentDate: string | null;
  currency: string;
  shares: number;
  amountPerShare: number;
  grossLocal: number;
  grossEur: number | null;
  netEur: number | null;
  confirmed: boolean;
  pendingPayment: boolean;
  frequency: string;
}

export interface DividendForecastSummary {
  generatedAt: string;
  horizonMonths: number;
  events: DividendForecastEvent[];
  totals: {
    grossEur: number;
    netEur: number;
    events: number;
    symbols: number;
  };
}

export interface DividendForecastInput {
  positions: ForecastPositionInput[];
  symbols: ForecastSymbolInput[];
  dividends: ForecastDividendInput[];
  received: ForecastReceivedInput[];
  rates: Map<string, number | null>;
}

const FREQUENCY_MONTHS: Record<string, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  annual: 12,
};

const HORIZON_MONTHS = 12;
const DAY_MS = 86_400_000;

function toUtcDate(value: Date | string): Date | null {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addMonths(date: Date, months: number): Date {
  const totalMonths = date.getUTCMonth() + months;
  const year = date.getUTCFullYear() + Math.floor(totalMonths / 12);
  const month = ((totalMonths % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(date.getUTCDate(), lastDay);
  return new Date(Date.UTC(year, month, day));
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[middle];
}

function resolveFrequency(frequency: string | null, historyDates: Date[]): string {
  if (frequency && FREQUENCY_MONTHS[frequency]) return frequency;

  const classified = classifyDividendFrequency(historyDates);
  return FREQUENCY_MONTHS[classified] ? classified : "unknown";
}

function estimatedPaymentLag(received: ForecastReceivedInput[]): number | null {
  const lags: number[] = [];

  for (const row of received) {
    const exDate = toUtcDate(row.exDate);
    const paymentDate = toUtcDate(row.paymentDate);
    if (!exDate || !paymentDate) continue;
    const days = Math.round((paymentDate.getTime() - exDate.getTime()) / DAY_MS);
    if (days >= 0) lags.push(days);
  }

  return lags.length > 0 ? Math.round(median(lags)) : null;
}

function estimatedNetRatio(received: ForecastReceivedInput[]): number | null {
  const recent = [...received]
    .sort((a, b) => {
      const dateA = toUtcDate(a.exDate)?.getTime() ?? 0;
      const dateB = toUtcDate(b.exDate)?.getTime() ?? 0;
      return dateA - dateB;
    })
    .slice(-4);

  let grossTotal = 0;
  let netTotal = 0;

  for (const row of recent) {
    const exchangeRate = Number(row.exchangeRate);
    grossTotal += localToEur(Number(row.grossAmountLocal), exchangeRate);
    netTotal += Number(row.netAmountEur);
  }

  if (grossTotal <= 0) return null;
  return Math.min(1, Math.max(0, netTotal / grossTotal));
}

export function buildDividendForecast(
  input: DividendForecastInput,
  now = new Date(),
): DividendForecastSummary {
  const today = toUtcDate(now) ?? new Date();
  const horizon = addMonths(today, HORIZON_MONTHS);

  const symbolByCode = new Map(input.symbols.map((symbol) => [symbol.symbol, symbol]));
  const sharesBySymbol = new Map<string, number>();
  for (const position of input.positions) {
    if (position.shares <= 0) continue;
    sharesBySymbol.set(
      position.symbol,
      (sharesBySymbol.get(position.symbol) ?? 0) + position.shares,
    );
  }

  const historyBySymbol = new Map<string, { date: Date; amount: number }[]>();
  for (const dividend of input.dividends) {
    const date = toUtcDate(dividend.exDate);
    if (!date) continue;
    const history = historyBySymbol.get(dividend.symbol) ?? [];
    history.push({ date, amount: Number(dividend.amount) });
    historyBySymbol.set(dividend.symbol, history);
  }

  const receivedBySymbol = new Map<string, ForecastReceivedInput[]>();
  for (const received of input.received) {
    const rows = receivedBySymbol.get(received.symbol) ?? [];
    rows.push(received);
    receivedBySymbol.set(received.symbol, rows);
  }

  const events: DividendForecastEvent[] = [];

  for (const [symbol, shares] of sharesBySymbol) {
    const history = [...(historyBySymbol.get(symbol) ?? [])].sort(
      (a, b) => a.date.getTime() - b.date.getTime(),
    );
    if (history.length === 0) continue;

    const symbolInfo = symbolByCode.get(symbol);
    const currency = symbolInfo?.currency ?? "USD";
    const frequency = resolveFrequency(
      symbolInfo?.frequency ?? null,
      history.map((item) => item.date),
    );
    const intervalMonths = FREQUENCY_MONTHS[frequency];
    if (!intervalMonths) continue;

    const received = receivedBySymbol.get(symbol) ?? [];
    const paymentLagDays = estimatedPaymentLag(received);
    const netRatio = estimatedNetRatio(received);
    const rate = input.rates.get(currency) ?? null;
    const latest = history[history.length - 1];

    function buildEvent(
      exDate: Date,
      amountPerShare: number,
      confirmed: boolean,
      pendingPayment = false,
    ): DividendForecastEvent {
      const grossLocal = amountPerShare * shares;
      const grossEur = rate != null ? roundMoney(grossLocal * rate) : null;
      const netEur = grossEur != null && netRatio != null ? roundMoney(grossEur * netRatio) : null;
      const paymentDate = paymentLagDays != null ? addDays(exDate, paymentLagDays) : null;

      return {
        symbol,
        name: symbolInfo?.name ?? null,
        exDate: exDate.toISOString(),
        paymentDate: paymentDate?.toISOString() ?? null,
        currency,
        shares: Math.round(shares * 10000) / 10000,
        amountPerShare,
        grossLocal: roundMoney(grossLocal),
        grossEur,
        netEur,
        confirmed,
        pendingPayment,
        frequency,
      };
    }

    const receivedDates = received
      .map((row) => toUtcDate(row.exDate))
      .filter((date): date is Date => date !== null);
    const isAlreadyReceived = (date: Date) =>
      receivedDates.some(
        (receivedDate) => Math.abs(receivedDate.getTime() - date.getTime()) <= 7 * DAY_MS,
      );
    const pendingWindowStart = new Date(today.getTime() - 120 * DAY_MS);

    for (const item of history) {
      const paymentDate = paymentLagDays != null ? addDays(item.date, paymentLagDays) : null;
      if (
        item.date < today &&
        item.date >= pendingWindowStart &&
        paymentLagDays != null &&
        paymentDate != null &&
        paymentDate >= today &&
        paymentDate < horizon &&
        !isAlreadyReceived(item.date)
      ) {
        events.push(buildEvent(item.date, item.amount, true, true));
      }
    }

    const toleranceMs = Math.max(7, Math.round(intervalMonths * 30.44 * 0.4)) * DAY_MS;
    const near = (left: Date, right: Date) =>
      Math.abs(left.getTime() - right.getTime()) <= toleranceMs;
    const accepted: { date: Date; amount: number; confirmed: boolean }[] = [];

    for (const item of history) {
      if (item.date >= today && item.date < horizon) {
        accepted.push({ date: item.date, amount: item.amount, confirmed: true });
      }
    }

    const hasFutureKnown = history.some((item) => item.date >= today);
    if (!hasFutureKnown) {
      // Proyecta primero el mismo trimestre/mes del año anterior para respetar
      // el patrón estacional (por ejemplo, MO pasa del día 15 al 26 en diciembre).
      const yoyDates = history
        .map((item) => addMonths(item.date, 12))
        .filter((date) => date > latest.date);
      const yoyReferenceDates = [...yoyDates, ...yoyDates.map((date) => addMonths(date, 12))];

      for (const date of yoyDates) {
        if (date < today || date >= horizon) continue;
        if (near(date, latest.date)) continue;
        if (accepted.some((item) => near(date, item.date))) continue;
        accepted.push({ date, amount: latest.amount, confirmed: false });
      }

      let nextDate = addMonths(latest.date, intervalMonths);
      while (nextDate < today) {
        nextDate = addMonths(nextDate, intervalMonths);
      }
      while (nextDate < horizon) {
        const duplicate =
          near(nextDate, latest.date) ||
          accepted.some((item) => near(nextDate, item.date)) ||
          yoyReferenceDates.some((date) => near(nextDate, date));
        if (!duplicate) {
          accepted.push({ date: nextDate, amount: latest.amount, confirmed: false });
        }
        nextDate = addMonths(nextDate, intervalMonths);
      }
    } else {
      let nextDate = addMonths(latest.date, intervalMonths);
      while (nextDate < today) {
        nextDate = addMonths(nextDate, intervalMonths);
      }
      while (nextDate < horizon) {
        if (!accepted.some((item) => near(nextDate, item.date))) {
          accepted.push({ date: nextDate, amount: latest.amount, confirmed: false });
        }
        nextDate = addMonths(nextDate, intervalMonths);
      }
    }

    for (const item of accepted) {
      events.push(buildEvent(item.date, item.amount, item.confirmed));
    }
  }

  events.sort((a, b) => a.exDate.localeCompare(b.exDate) || a.symbol.localeCompare(b.symbol));

  return {
    generatedAt: now.toISOString(),
    horizonMonths: HORIZON_MONTHS,
    events,
    totals: {
      grossEur: roundMoney(events.reduce((sum, event) => sum + (event.grossEur ?? 0), 0)),
      netEur: roundMoney(events.reduce((sum, event) => sum + (event.netEur ?? 0), 0)),
      events: events.length,
      symbols: new Set(events.map((event) => event.symbol)).size,
    },
  };
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
