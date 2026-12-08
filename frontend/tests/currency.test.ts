import { describe, expect, it } from "vitest";
import { currencySymbol, formatPrice } from "../src/lib/currency";

describe("currencySymbol", () => {
  it("devuelve el símbolo de las divisas conocidas", () => {
    expect(currencySymbol("USD")).toBe("$");
    expect(currencySymbol("EUR")).toBe("€");
    expect(currencySymbol("GBP")).toBe("£");
    expect(currencySymbol("GBp")).toBe("p");
    expect(currencySymbol("GBX")).toBe("p");
  });

  it("usa el código como prefijo si no lo conoce", () => {
    expect(currencySymbol("SEK")).toBe("SEK ");
  });

  it("cae en USD si no hay divisa", () => {
    expect(currencySymbol(null)).toBe("$");
  });
});

describe("formatPrice", () => {
  it("devuelve un guion si no hay valor", () => {
    expect(formatPrice(null, "USD")).toBe("—");
  });

  it("coloca el símbolo delante salvo en GBX/GBp", () => {
    expect(formatPrice(12.345, "USD")).toBe("$12.35");
    expect(formatPrice(12.345, "GBX")).toBe("12.35p");
    expect(formatPrice(12.345, "GBp")).toBe("12.35p");
  });

  it("respeta el número de decimales", () => {
    expect(formatPrice(1.23456, "EUR", 4)).toBe("€1.2346");
  });

  it("coloca el signo negativo delante", () => {
    expect(formatPrice(-2.93, "USD")).toBe("-$2.93");
    expect(formatPrice(-32.83, "GBp")).toBe("-32.83p");
  });
});
