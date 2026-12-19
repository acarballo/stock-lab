import { describe, expect, it } from "vitest";
import {
  buildTaxSummary,
  type TaxInterestSourceRow,
  type TaxSummaryInput,
} from "../src/services/taxSummary";

function dividendRow(): TaxSummaryInput["dividends"][number] {
  return {
    id: 1,
    symbol: "AAPL",
    paymentDate: "2025-01-15T00:00:00.000Z",
    exDate: "2024-12-30T00:00:00.000Z",
    currency: "USD",
    grossAmountLocal: 100,
    withheldLocal: 15,
    exchangeRate: 1,
    withheldEur: 16,
    netAmountEur: 69,
  };
}

function interestRow(
  overrides: Partial<TaxInterestSourceRow> & { id: number },
): TaxInterestSourceRow {
  return {
    entityId: 1,
    accrualDate: "2024-12-20T00:00:00.000Z",
    paymentDate: "2025-01-02T00:00:00.000Z",
    grossAmountEur: 100,
    withheldEur: 19,
    netAmountEur: 81,
    notes: null,
    entity: { name: "Trade Republic" },
    ...overrides,
  };
}

const symbols: TaxSummaryInput["symbols"] = [
  { symbol: "AAPL", name: "Apple", country: "United States" },
];

describe("buildTaxSummary", () => {
  it("une los años de dividendos e intereses y agrupa intereses por fecha de devengo", () => {
    const input: TaxSummaryInput = {
      dividends: [dividendRow()],
      symbols,
      interests: [
        interestRow({ id: 1 }),
        interestRow({
          id: 2,
          accrualDate: "2025-01-10T00:00:00.000Z",
          paymentDate: "2025-01-31T00:00:00.000Z",
          grossAmountEur: 50,
          withheldEur: 9.5,
          netAmountEur: 40.5,
        }),
        interestRow({
          id: 3,
          accrualDate: "2023-06-01T00:00:00.000Z",
          paymentDate: "2023-06-30T00:00:00.000Z",
          grossAmountEur: 10,
          withheldEur: 1.9,
          netAmountEur: 8.1,
        }),
      ],
      currentYear: 2026,
    };

    const result = buildTaxSummary(input);
    expect(result.availableYears).toEqual([2025, 2024, 2023]);
    expect(result.year).toBe(2025);
    expect(result.rows).toEqual([]);
    expect(result.box0029).toEqual({ grossIncomeEur: 0, destinationWithheldEur: 0 });
    expect(result.box0588).toEqual({ foreignGrossEur: 0, foreignTaxPaidEur: 0 });
    expect(result.interestRows).toHaveLength(1);
    expect(result.interestRows[0]).toMatchObject({
      id: 2,
      entityName: "Trade Republic",
      grossEur: 50,
      withheldEur: 9.5,
      netEur: 40.5,
    });
    expect(result.box0027).toEqual({
      grossIncomeEur: 50,
      withheldEur: 9.5,
      netEur: 40.5,
    });
  });

  it("calcula la casilla 0027 del ejercicio seleccionado junto a las casillas de dividendos", () => {
    const input: TaxSummaryInput = {
      dividends: [dividendRow()],
      symbols,
      interests: [
        interestRow({ id: 1 }),
        interestRow({
          id: 2,
          accrualDate: "2025-01-10T00:00:00.000Z",
          paymentDate: "2025-01-31T00:00:00.000Z",
          grossAmountEur: 50,
          withheldEur: 9.5,
          netAmountEur: 40.5,
        }),
      ],
      requestedYear: 2024,
    };

    const result = buildTaxSummary(input);
    expect(result.year).toBe(2024);
    expect(result.rows).toHaveLength(1);
    expect(result.box0029).toEqual({
      grossIncomeEur: 100,
      destinationWithheldEur: 16,
    });
    expect(result.box0588).toEqual({
      foreignGrossEur: 100,
      foreignTaxPaidEur: 15,
    });
    expect(result.interestRows).toHaveLength(1);
    expect(result.interestRows[0].id).toBe(1);
    expect(result.box0027).toEqual({
      grossIncomeEur: 100,
      withheldEur: 19,
      netEur: 81,
    });
  });

  it("redondea los importes de intereses a dos decimales", () => {
    const input: TaxSummaryInput = {
      dividends: [],
      symbols: [],
      interests: [
        interestRow({
          id: 1,
          accrualDate: "2025-05-01T00:00:00.000Z",
          paymentDate: "2025-05-31T00:00:00.000Z",
          grossAmountEur: 33.333,
          withheldEur: 6.333,
          netAmountEur: 27.001,
        }),
      ],
      requestedYear: 2025,
    };

    const result = buildTaxSummary(input);
    expect(result.interestRows[0]).toMatchObject({
      grossEur: 33.33,
      withheldEur: 6.33,
      netEur: 27,
    });
    expect(result.box0027).toEqual({
      grossIncomeEur: 33.33,
      withheldEur: 6.33,
      netEur: 27,
    });
  });
});
