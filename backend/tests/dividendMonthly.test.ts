import { describe, expect, it } from "vitest";
import { buildMonthlyDividendHistory } from "../src/services/dividendMonthly";

const now = new Date("2026-12-16T12:00:00.000Z");

function row(
  paymentDate: string,
  grossAmountLocal: number,
  withheldLocal: number,
  exchangeRate: number,
  withheldEur: number,
  netAmountEur: number,
) {
  return {
    paymentDate: new Date(paymentDate),
    grossAmountLocal,
    withheldLocal,
    exchangeRate,
    withheldEur,
    netAmountEur,
  };
}

describe("buildMonthlyDividendHistory", () => {
  it("devuelve una serie vacía si no hay pagos", () => {
    expect(buildMonthlyDividendHistory([], now)).toEqual([]);
  });

  it("calcula desde el primer dividendo hasta el mes actual y rellena los meses sin pagos", () => {
    const result = buildMonthlyDividendHistory(
      [
        row("2025-09-15T00:00:00.000Z", 100, 0, 1, 0, 90),
        row("2026-12-01T00:00:00.000Z", 100, 0, 1, 0, 90),
      ],
      now,
    );

    expect(result).toHaveLength(16);
    expect(result[0].month).toBe("2025-09");
    expect(result[result.length - 1].month).toBe("2026-12");
    expect(result.find((point) => point.month === "2025-10")).toEqual({
      month: "2025-10",
      grossEur: 0,
      netEur: 0,
      taxesEur: 0,
      payments: 0,
    });
  });

  it("agrupa por fecha de pago y calcula bruto, neto e impuestos en EUR", () => {
    const result = buildMonthlyDividendHistory(
      [
        row("2026-11-15T00:00:00.000Z", 100, 15, 2, 1, 84),
        row("2026-11-28T00:00:00.000Z", 40, 0, 1, 2, 38),
        row("2026-12-01T00:00:00.000Z", 100, 10, 1.25, 0, 72),
      ],
      now,
    );

    expect(result.find((point) => point.month === "2026-11")).toEqual({
      month: "2026-11",
      grossEur: 90,
      netEur: 122,
      taxesEur: 10.5,
      payments: 2,
    });
    expect(result.find((point) => point.month === "2026-12")).toEqual({
      month: "2026-12",
      grossEur: 80,
      netEur: 72,
      taxesEur: 8,
      payments: 1,
    });
  });

  it("ignora fechas inválidas o futuras y no divide por cambio cero", () => {
    const result = buildMonthlyDividendHistory(
      [
        row("2026-01-10T00:00:00.000Z", 50, 5, 0, 1, 0),
        row("2027-01-01T00:00:00.000Z", 100, 10, 1, 0, 90),
        {
          paymentDate: new Date("invalid"),
          grossAmountLocal: 100,
          withheldLocal: 10,
          exchangeRate: 1,
          withheldEur: 0,
          netAmountEur: 90,
        },
      ],
      now,
    );

    expect(result).toHaveLength(12);
    expect(result[0]).toEqual({
      month: "2026-01",
      grossEur: 0,
      netEur: 0,
      taxesEur: 1,
      payments: 1,
    });
    expect(result.reduce((sum, point) => sum + point.payments, 0)).toBe(1);
  });

  it("redondea los importes a dos decimales", () => {
    const result = buildMonthlyDividendHistory(
      [row("2026-05-01T00:00:00.000Z", 100, 0, 3, 0, 33.333)],
      now,
    );

    expect(result.find((point) => point.month === "2026-05")).toEqual({
      month: "2026-05",
      grossEur: 33.33,
      netEur: 33.33,
      taxesEur: 0,
      payments: 1,
    });
  });
});
