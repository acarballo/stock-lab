import { describe, expect, it } from "vitest";
import {
  buildTaxDividendSummary,
  type TaxDividendSourceRow,
  type TaxSymbolInfo,
} from "../src/services/taxDividends";

function row(
  overrides: Partial<TaxDividendSourceRow> & {
    id: number;
    symbol: string;
    exDate: string;
    paymentDate: string;
  },
): TaxDividendSourceRow {
  return {
    currency: "USD",
    grossAmountLocal: 0,
    withheldLocal: 0,
    exchangeRate: 1,
    withheldEur: 0,
    netAmountEur: 0,
    ...overrides,
  };
}

const symbols: TaxSymbolInfo[] = [
  { symbol: "AAPL", name: "Apple", country: "United States" },
  { symbol: "BTI", name: "British American Tobacco", country: "United Kingdom" },
  { symbol: "SAN", name: "Banco Santander", country: "Spain" },
  { symbol: "BPE", name: null, country: null },
];

describe("buildTaxDividendSummary", () => {
  it("agrupa por año de la fecha ex-date y no por la fecha de pago", () => {
    const rows = [
      row({
        id: 1,
        symbol: "AAPL",
        exDate: "2024-12-30T00:00:00.000Z",
        paymentDate: "2025-01-15T00:00:00.000Z",
        grossAmountLocal: 100,
        netAmountEur: 100,
      }),
      row({
        id: 2,
        symbol: "BTI",
        exDate: "2023-12-31T00:00:00.000Z",
        paymentDate: "2024-01-15T00:00:00.000Z",
        grossAmountLocal: 50,
        netAmountEur: 50,
      }),
      row({
        id: 3,
        symbol: "AAPL",
        exDate: "2024-06-01T00:00:00.000Z",
        paymentDate: "2024-06-15T00:00:00.000Z",
        grossAmountLocal: 25,
        netAmountEur: 25,
      }),
    ];

    const selected = buildTaxDividendSummary(rows, symbols, undefined, 2025);
    expect(selected.availableYears).toEqual([2024, 2023]);
    expect(selected.year).toBe(2024);
    expect(selected.rows.map((item) => item.id)).toEqual([3, 1]);
    expect(selected.box0029.grossIncomeEur).toBe(125);

    const previous = buildTaxDividendSummary(rows, symbols, 2023, 2025);
    expect(previous.year).toBe(2023);
    expect(previous.rows.map((item) => item.id)).toEqual([2]);

    const current = buildTaxDividendSummary(rows, symbols, undefined, 2024);
    expect(current.year).toBe(2024);
  });

  it("calcula las casillas 0029 y 0588 con retención de origen y destino", () => {
    const rows = [
      row({
        id: 1,
        symbol: "AAPL",
        exDate: "2024-12-01T00:00:00.000Z",
        paymentDate: "2024-12-15T00:00:00.000Z",
        grossAmountLocal: 100,
        withheldLocal: 15,
        exchangeRate: 1,
        withheldEur: 16,
        netAmountEur: 69,
      }),
      row({
        id: 2,
        symbol: "AAPL",
        exDate: "2024-09-01T00:00:00.000Z",
        paymentDate: "2024-09-15T00:00:00.000Z",
        grossAmountLocal: 100,
        withheldLocal: 15,
        exchangeRate: 2,
        withheldEur: 8,
        netAmountEur: 34.5,
      }),
      row({
        id: 3,
        symbol: "BTI",
        exDate: "2024-06-01T00:00:00.000Z",
        paymentDate: "2024-06-15T00:00:00.000Z",
        currency: "GBP",
        grossAmountLocal: 50,
        withheldLocal: 0,
        exchangeRate: 1,
        withheldEur: 9.5,
        netAmountEur: 40.5,
      }),
      row({
        id: 4,
        symbol: "SAN",
        exDate: "2024-03-01T00:00:00.000Z",
        paymentDate: "2024-03-15T00:00:00.000Z",
        currency: "EUR",
        grossAmountLocal: 30,
        withheldLocal: 5,
        exchangeRate: 1,
        withheldEur: 5.7,
        netAmountEur: 19.3,
      }),
      row({
        id: 5,
        symbol: "BPE",
        exDate: "2024-02-01T00:00:00.000Z",
        paymentDate: "2024-02-15T00:00:00.000Z",
        grossAmountLocal: 20,
        withheldLocal: 2,
        exchangeRate: 1,
        withheldEur: 0,
        netAmountEur: 18,
      }),
    ];

    const result = buildTaxDividendSummary(rows, symbols, 2024, 2025);

    expect(result.box0029).toEqual({
      grossIncomeEur: 250,
      destinationWithheldEur: 39.2,
    });
    expect(result.box0588).toEqual({
      foreignGrossEur: 170,
      foreignTaxPaidEur: 24.5,
    });
    expect(result.rows.map((item) => ({ id: item.id, countsFor0588: item.countsFor0588 }))).toEqual(
      [
        { id: 5, countsFor0588: true },
        { id: 4, countsFor0588: false },
        { id: 3, countsFor0588: false },
        { id: 2, countsFor0588: true },
        { id: 1, countsFor0588: true },
      ],
    );
  });

  it("redondea importes a dos decimales", () => {
    const rows = [
      row({
        id: 1,
        symbol: "AAPL",
        exDate: "2025-05-01T00:00:00.000Z",
        paymentDate: "2025-05-15T00:00:00.000Z",
        grossAmountLocal: 100,
        withheldLocal: 10,
        exchangeRate: 3,
        withheldEur: 1.234,
        netAmountEur: 20,
      }),
    ];

    const result = buildTaxDividendSummary(rows, symbols, 2025, 2025);
    expect(result.rows[0]).toMatchObject({
      grossEur: 33.33,
      originWithheldEur: 3.33,
      destinationWithheldEur: 1.23,
      netEur: 20,
    });
    expect(result.box0029).toEqual({
      grossIncomeEur: 33.33,
      destinationWithheldEur: 1.23,
    });
    expect(result.box0588).toEqual({
      foreignGrossEur: 33.33,
      foreignTaxPaidEur: 3.33,
    });
  });
});
