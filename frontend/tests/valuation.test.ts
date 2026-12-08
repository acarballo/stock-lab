import { describe, expect, it } from "vitest";
import { calculatePe, epsCurrency } from "../src/lib/valuation";

describe("calculatePe", () => {
  it("calcula precio / EPS", () => {
    expect(calculatePe(100, 5, "USD")).toBe(20);
  });

  it("normaliza peniques a libras", () => {
    expect(calculatePe(120, 1.2, "GBp")).toBe(1);
    expect(calculatePe(120, 1.2, "GBX")).toBe(1);
  });

  it("devuelve null con EPS no positivo o datos ausentes", () => {
    expect(calculatePe(100, -5, "USD")).toBeNull();
    expect(calculatePe(100, 0, "USD")).toBeNull();
    expect(calculatePe(null, 5, "USD")).toBeNull();
    expect(calculatePe(100, null, "USD")).toBeNull();
  });
});

describe("epsCurrency", () => {
  it("usa GBP para acciones en peniques", () => {
    expect(epsCurrency("GBp")).toBe("GBP");
    expect(epsCurrency("GBX")).toBe("GBP");
    expect(epsCurrency("USD")).toBe("USD");
    expect(epsCurrency(null)).toBe("USD");
  });
});
