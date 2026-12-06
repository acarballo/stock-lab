import { describe, expect, it } from "vitest";
import {
  computeEurRate,
  normalizeCurrency,
  normalizeExchangeCurrency,
} from "../src/services/currencyRates";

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

  it("trata GBp de Yahoo como peniques", () => {
    expect(computeEurRate("GBp", { gbpEur: 1.2 })).toBeCloseTo(0.012);
  });

  it("devuelve null si no hay datos", () => {
    expect(computeEurRate("CAD", {})).toBeNull();
    expect(computeEurRate("GBX", {})).toBeNull();
  });

  it("ignora una inversa cero", () => {
    expect(computeEurRate("USD", { inverse: 0 })).toBeNull();
  });
});

describe("normalizeCurrency", () => {
  it("distingue peniques de libras", () => {
    expect(normalizeCurrency("GBp")).toBe("GBX");
    expect(normalizeCurrency("GBX")).toBe("GBX");
    expect(normalizeCurrency("GBP")).toBe("GBP");
    expect(normalizeCurrency("usd")).toBe("USD");
  });
});

describe("normalizeExchangeCurrency", () => {
  it("usa GBP para consultar peniques y libras", () => {
    expect(normalizeExchangeCurrency("GBp")).toBe("GBP");
    expect(normalizeExchangeCurrency("GBX")).toBe("GBP");
    expect(normalizeExchangeCurrency("GBP")).toBe("GBP");
    expect(normalizeExchangeCurrency("cad")).toBe("CAD");
  });
});
