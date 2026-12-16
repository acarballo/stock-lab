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
