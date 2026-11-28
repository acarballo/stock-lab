import { describe, expect, it } from "vitest";
import { classifyDividendFrequency } from "../src/services/dividendFrequency";

function datesEvery(days: number, count: number): Date[] {
  const base = Date.UTC(2024, 0, 1);
  return Array.from({ length: count }, (_, i) => new Date(base + i * days * 86_400_000));
}

describe("classifyDividendFrequency", () => {
  it("devuelve unknown con menos de dos fechas", () => {
    expect(classifyDividendFrequency([])).toBe("unknown");
    expect(classifyDividendFrequency([new Date()])).toBe("unknown");
  });

  it("detecta pagos mensuales", () => {
    expect(classifyDividendFrequency(datesEvery(30, 5))).toBe("monthly");
  });

  it("detecta pagos trimestrales", () => {
    expect(classifyDividendFrequency(datesEvery(91, 5))).toBe("quarterly");
  });

  it("detecta pagos semestrales", () => {
    expect(classifyDividendFrequency(datesEvery(182, 4))).toBe("semiannual");
  });

  it("detecta pagos anuales", () => {
    expect(classifyDividendFrequency(datesEvery(365, 3))).toBe("annual");
  });

  it("no depende del orden de entrada", () => {
    const dates = datesEvery(91, 4).reverse();
    expect(classifyDividendFrequency(dates)).toBe("quarterly");
  });
});
