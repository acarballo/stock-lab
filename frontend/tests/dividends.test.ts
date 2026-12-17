import { describe, expect, it } from "vitest";
import type { DividendMonthlyPoint } from "../src/lib/api";
import { buildYearWindow, monthFromIndex, monthIndex } from "../src/lib/dividends";

function historyFrom(startMonth: string, count: number): DividendMonthlyPoint[] {
  const start = monthIndex(startMonth);
  return Array.from({ length: count }, (_, index) => {
    const month = monthFromIndex(start + index);
    return { month, grossEur: 10, netEur: 8, taxesEur: 2, payments: 1 };
  });
}

describe("monthIndex / monthFromIndex", () => {
  it("convierte meses de ida y vuelta", () => {
    expect(monthFromIndex(monthIndex("2026-01"))).toBe("2026-01");
    expect(monthFromIndex(monthIndex("2024-12"))).toBe("2024-12");
    expect(monthIndex("2026-01") - monthIndex("2025-01")).toBe(12);
  });
});

describe("buildYearWindow", () => {
  it("devuelve una ventana vacía sin historial", () => {
    expect(buildYearWindow([], 0)).toEqual({ data: [], maxOffset: 0 });
  });

  it("muestra los últimos 12 meses por defecto", () => {
    const history = historyFrom("2024-07", 30);
    const result = buildYearWindow(history, 0);

    expect(result.maxOffset).toBe(24);
    expect(result.data).toHaveLength(12);
    expect(result.data[0].month).toBe("2026-01");
    expect(result.data[11].month).toBe("2026-12");
  });

  it("desplaza por años completos y rellena con ceros los meses sin historial", () => {
    const history = historyFrom("2024-07", 30);

    const previous = buildYearWindow(history, 12);
    expect(previous.data[0].month).toBe("2025-01");
    expect(previous.data[11].month).toBe("2025-12");

    const oldest = buildYearWindow(history, 24);
    expect(oldest.data[0].month).toBe("2024-01");
    expect(oldest.data[0].payments).toBe(0);
    expect(oldest.data[6].month).toBe("2024-07");
    expect(oldest.data[6].payments).toBe(1);
    expect(oldest.data[11].month).toBe("2024-12");
  });

  it("no permite desplazarse más allá de la ventana más antigua con datos", () => {
    const history = historyFrom("2024-07", 30);
    const result = buildYearWindow(history, 36);

    expect(result.maxOffset).toBe(24);
    expect(result.data[0].month).toBe("2024-01");
  });

  it("calcula las medias móviles de los últimos 3 meses de bruto, neto e impuestos", () => {
    const history: DividendMonthlyPoint[] = [
      { month: "2026-01", grossEur: 20, netEur: 10, taxesEur: 5, payments: 1 },
      { month: "2026-02", grossEur: 40, netEur: 20, taxesEur: 10, payments: 1 },
      { month: "2026-03", grossEur: 60, netEur: 30, taxesEur: 15, payments: 1 },
      { month: "2026-04", grossEur: 80, netEur: 40, taxesEur: 20, payments: 1 },
    ];
    const result = buildYearWindow(history, 0);
    const byMonth = new Map(result.data.map((point) => [point.month, point]));

    expect(byMonth.get("2026-01")).toMatchObject({
      grossAvg3Eur: 6.67,
      netAvg3Eur: 3.33,
      taxesAvg3Eur: 1.67,
    });
    expect(byMonth.get("2026-02")).toMatchObject({
      grossAvg3Eur: 20,
      netAvg3Eur: 10,
      taxesAvg3Eur: 5,
    });
    expect(byMonth.get("2026-03")).toMatchObject({
      grossAvg3Eur: 40,
      netAvg3Eur: 20,
      taxesAvg3Eur: 10,
    });
    expect(byMonth.get("2026-04")).toMatchObject({
      grossAvg3Eur: 60,
      netAvg3Eur: 30,
      taxesAvg3Eur: 15,
    });
    expect(byMonth.get("2025-05")).toMatchObject({
      grossAvg3Eur: 0,
      netAvg3Eur: 0,
      taxesAvg3Eur: 0,
    });
  });

  it("mantiene una sola ventana si todo el historial está en el mismo año", () => {
    const history = historyFrom("2026-09", 4);
    const result = buildYearWindow(history, 12);

    expect(result.maxOffset).toBe(0);
    expect(result.data[0].month).toBe("2026-01");
    expect(result.data[0].payments).toBe(0);
    expect(result.data[8].month).toBe("2026-09");
    expect(result.data[8].payments).toBe(1);
  });
});
