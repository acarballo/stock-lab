import { describe, expect, it } from "vitest";
import { computeEurRate } from "../src/services/currencyRates";

describe("computeEurRate", () => {
  it("devuelve 1 para EUR", () => {
    expect(computeEurRate("EUR", {})).toBe(1);
  });

  it("usa la tasa directa cuando existe", () => {
    expect(computeEurRate("USD", { direct: 0.92 })).toBe(0.92);
  });

  it("usa la inversa si no hay tasa directa", () => {
    expect(computeEurRate("USD", { inverse: 1.25 })).toBeCloseTo(0.8);
  });

  it("convierte GBX usando GBP/EUR partido por 100", () => {
    expect(computeEurRate("GBX", { gbpEur: 1.2 })).toBeCloseTo(0.012);
  });

  it("devuelve null si no hay datos", () => {
    expect(computeEurRate("CAD", {})).toBeNull();
    expect(computeEurRate("GBX", {})).toBeNull();
  });

  it("ignora una inversa cero", () => {
    expect(computeEurRate("USD", { inverse: 0 })).toBeNull();
  });
});
