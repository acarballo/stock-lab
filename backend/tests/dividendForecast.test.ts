import { describe, expect, it } from "vitest";
import {
  buildDividendForecast,
  type DividendForecastInput,
  type ForecastReceivedInput,
} from "../src/services/dividendForecast";

const now = new Date("2026-12-17T12:00:00.000Z");

function baseInput(overrides: Partial<DividendForecastInput> = {}): DividendForecastInput {
  return {
    positions: [],
    symbols: [],
    dividends: [],
    received: [],
    rates: new Map(),
    ...overrides,
  };
}

function receivedRow(
  exDate: string,
  paymentDate: string,
  grossAmountLocal = 100,
  netAmountEur = 70,
): ForecastReceivedInput {
  return {
    symbol: "AAPL",
    exDate,
    paymentDate,
    grossAmountLocal,
    exchangeRate: 1,
    netAmountEur,
  };
}

describe("buildDividendForecast", () => {
  it("devuelve una previsión vacía sin cartera ni dividendos", () => {
    expect(buildDividendForecast(baseInput(), now)).toEqual({
      generatedAt: now.toISOString(),
      horizonMonths: 12,
      events: [],
      totals: { grossEur: 0, netEur: 0, events: 0, symbols: 0 },
    });
  });

  it("proyecta los próximos eventos trimestrales desde el último dividendo", () => {
    const input = baseInput({
      positions: [{ symbol: "WEN", shares: 100 }],
      symbols: [{ symbol: "WEN", name: "Wendy's", currency: "USD", frequency: "quarterly" }],
      dividends: [{ symbol: "WEN", exDate: "2026-09-15T13:30:00.000Z", amount: 0.25 }],
      rates: new Map([["USD", 0.85]]),
    });

    const result = buildDividendForecast(input, now);

    expect(result.events.map((event) => event.exDate.slice(0, 10))).toEqual([
      "2027-03-15",
      "2027-06-15",
      "2027-09-15",
      "2027-12-15",
    ]);
    expect(result.events[0]).toMatchObject({
      symbol: "WEN",
      confirmed: false,
      frequency: "quarterly",
      shares: 100,
      amountPerShare: 0.25,
      grossLocal: 25,
      grossEur: 21.25,
      netEur: null,
      paymentDate: null,
    });
    expect(result.totals).toEqual({ grossEur: 85, netEur: 0, events: 4, symbols: 1 });
  });

  it("respeta el patrón estacional del año anterior para los dividendos de diciembre", () => {
    const input = baseInput({
      positions: [
        { symbol: "MO", shares: 70 },
        { symbol: "BTI", shares: 30 },
      ],
      symbols: [
        { symbol: "MO", name: "Altria", currency: "USD", frequency: "quarterly" },
        {
          symbol: "BTI",
          name: "British American Tobacco",
          currency: "USD",
          frequency: "quarterly",
        },
      ],
      dividends: [
        { symbol: "MO", exDate: "2025-12-26T00:00:00.000Z", amount: 1.06 },
        { symbol: "MO", exDate: "2026-03-25T00:00:00.000Z", amount: 1.06 },
        { symbol: "MO", exDate: "2026-06-15T00:00:00.000Z", amount: 1.06 },
        { symbol: "MO", exDate: "2026-09-15T00:00:00.000Z", amount: 1.11 },
        { symbol: "BTI", exDate: "2025-12-30T00:00:00.000Z", amount: 0.749 },
        { symbol: "BTI", exDate: "2026-03-27T00:00:00.000Z", amount: 0.835 },
        { symbol: "BTI", exDate: "2026-07-10T00:00:00.000Z", amount: 0.835 },
        { symbol: "BTI", exDate: "2026-10-02T00:00:00.000Z", amount: 0.835 },
      ],
      rates: new Map([
        ["USD", 1],
        ["EUR", 1],
      ]),
    });

    const result = buildDividendForecast(input, now);
    const moDates = result.events
      .filter((event) => event.symbol === "MO")
      .map((event) => event.exDate.slice(0, 10));
    const btiDates = result.events
      .filter((event) => event.symbol === "BTI")
      .map((event) => event.exDate.slice(0, 10));

    expect(moDates).toEqual(["2026-12-26", "2027-03-25", "2027-06-15", "2027-09-15"]);
    expect(btiDates).toEqual(["2026-12-30", "2027-03-27", "2027-07-10", "2027-10-02"]);
  });

  it("incluye como pendiente un dividendo reciente no registrado cuyo pago sigue pendiente", () => {
    const input = baseInput({
      positions: [{ symbol: "BPE5.DE", shares: 200 }],
      symbols: [{ symbol: "BPE5.DE", name: "BP", currency: "EUR", frequency: "quarterly" }],
      dividends: [
        { symbol: "BPE5.DE", exDate: "2026-08-13T00:00:00.000Z", amount: 0.0807 },
        { symbol: "BPE5.DE", exDate: "2026-11-12T00:00:00.000Z", amount: 0.0795 },
      ],
      received: [
        {
          symbol: "BPE5.DE",
          exDate: "2026-08-13T00:00:00.000Z",
          paymentDate: "2026-09-18T00:00:00.000Z",
          grossAmountLocal: 100,
          exchangeRate: 1,
          netAmountEur: 70,
        },
      ],
      rates: new Map([["EUR", 1]]),
    });

    const result = buildDividendForecast(input, now);
    const pending = result.events.find((event) => event.exDate.startsWith("2026-11-12"));

    expect(pending).toMatchObject({
      symbol: "BPE5.DE",
      confirmed: true,
      pendingPayment: true,
      paymentDate: "2026-12-18T00:00:00.000Z",
      amountPerShare: 0.0795,
      grossEur: 15.9,
      netEur: 11.13,
    });
    expect(result.events.some((event) => event.exDate.startsWith("2026-08-13"))).toBe(false);
  });

  it("incluye fechas futuras confirmadas y calcula pago y neto con el histórico", () => {
    const input = baseInput({
      positions: [{ symbol: "AAPL", shares: 100 }],
      symbols: [{ symbol: "AAPL", name: "Apple", currency: "USD", frequency: "quarterly" }],
      dividends: [
        { symbol: "AAPL", exDate: "2026-09-15T13:30:00.000Z", amount: 0.5 },
        { symbol: "AAPL", exDate: "2027-01-15T13:30:00.000Z", amount: 0.6 },
      ],
      received: [
        receivedRow("2026-03-15T00:00:00.000Z", "2026-03-29T00:00:00.000Z"),
        receivedRow("2026-06-15T00:00:00.000Z", "2026-06-29T00:00:00.000Z"),
      ],
      rates: new Map([["USD", 0.9]]),
    });

    const result = buildDividendForecast(input, now);

    expect(result.events.map((event) => event.exDate.slice(0, 10))).toEqual([
      "2027-01-15",
      "2027-04-15",
      "2027-07-15",
      "2027-10-15",
    ]);
    expect(result.events[0]).toMatchObject({
      confirmed: true,
      amountPerShare: 0.6,
      grossEur: 54,
      netEur: 37.8,
      paymentDate: "2027-01-29T00:00:00.000Z",
    });
    expect(result.events[1]).toMatchObject({
      confirmed: false,
      amountPerShare: 0.6,
      paymentDate: "2027-04-29T00:00:00.000Z",
    });
    expect(result.totals).toEqual({ grossEur: 216, netEur: 151.2, events: 4, symbols: 1 });
  });

  it("usa la mediana del retraso de pago del histórico", () => {
    const input = baseInput({
      positions: [{ symbol: "AAPL", shares: 10 }],
      symbols: [{ symbol: "AAPL", name: "Apple", currency: "USD", frequency: "annual" }],
      dividends: [{ symbol: "AAPL", exDate: "2026-01-15T00:00:00.000Z", amount: 1 }],
      received: [
        receivedRow("2025-01-15T00:00:00.000Z", "2025-01-25T00:00:00.000Z"),
        receivedRow("2024-01-15T00:00:00.000Z", "2024-02-14T00:00:00.000Z"),
        receivedRow("2023-01-15T00:00:00.000Z", "2023-01-25T00:00:00.000Z"),
      ],
      rates: new Map([["USD", 1]]),
    });

    const result = buildDividendForecast(input, now);
    expect(result.events).toHaveLength(1);
    expect(result.events[0].exDate.slice(0, 10)).toBe("2027-01-15");
    expect(result.events[0].paymentDate?.slice(0, 10)).toBe("2027-01-25");
  });

  it("deduce la frecuencia desde el histórico y descarta símbolos sin frecuencia conocida", () => {
    const input = baseInput({
      positions: [
        { symbol: "AAPL", shares: 10 },
        { symbol: "ONE", shares: 10 },
      ],
      symbols: [
        { symbol: "AAPL", name: "Apple", currency: "USD", frequency: null },
        { symbol: "ONE", name: "One", currency: "USD", frequency: null },
      ],
      dividends: [
        { symbol: "AAPL", exDate: "2026-06-15T00:00:00.000Z", amount: 1 },
        { symbol: "AAPL", exDate: "2026-09-15T00:00:00.000Z", amount: 1 },
        { symbol: "ONE", exDate: "2026-09-15T00:00:00.000Z", amount: 1 },
      ],
      rates: new Map([["USD", 1]]),
    });

    const result = buildDividendForecast(input, now);
    expect(result.events.length).toBeGreaterThan(0);
    expect(result.events.every((event) => event.symbol === "AAPL")).toBe(true);
    expect(result.events[0]).toMatchObject({ frequency: "quarterly", confirmed: false });
  });

  it("deja los importes en euros a null si falta el tipo de cambio", () => {
    const input = baseInput({
      positions: [{ symbol: "AAPL", shares: 10 }],
      symbols: [{ symbol: "AAPL", name: "Apple", currency: "XXX", frequency: "annual" }],
      dividends: [{ symbol: "AAPL", exDate: "2026-01-15T00:00:00.000Z", amount: 1 }],
      rates: new Map(),
    });

    const result = buildDividendForecast(input, now);
    expect(result.events).toHaveLength(1);
    expect(result.events[0].grossLocal).toBe(10);
    expect(result.events[0].grossEur).toBeNull();
    expect(result.events[0].netEur).toBeNull();
    expect(result.totals.grossEur).toBe(0);
  });
});
