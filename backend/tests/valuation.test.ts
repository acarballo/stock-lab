import { describe, expect, it } from "vitest";
import { calculatePe } from "../src/services/valuation";

describe("calculatePe", () => {
  it("calcula precio / EPS en la misma divisa", () => {
    expect(calculatePe(100, 5, "USD")).toBe(20);
  });

  it("normaliza peniques a libras", () => {
    expect(calculatePe(120, 1.2, "GBp")).toBe(1);
    expect(calculatePe(120, 1.2, "GBX")).toBe(1);
  });

  it("devuelve null con EPS negativo o cero", () => {
    expect(calculatePe(100, -5, "USD")).toBeNull();
    expect(calculatePe(100, 0, "USD")).toBeNull();
  });

  it("devuelve null sin precio o EPS", () => {
    expect(calculatePe(null, 5, "USD")).toBeNull();
    expect(calculatePe(100, null, "USD")).toBeNull();
  });
});
