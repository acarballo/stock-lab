import { describe, expect, it } from "vitest";
import { nextSundayAt, nextWeekdayAt } from "../src/services/schedule";

function localDate(year: number, month: number, day: number, hour = 10): Date {
  return new Date(year, month - 1, day, hour, 0, 0, 0);
}

describe("nextSundayAt", () => {
  it("calcula el siguiente domingo desde un lunes", () => {
    const from = localDate(2026, 11, 30, 10);
    expect(nextSundayAt(8, from).getTime()).toBe(localDate(2026, 12, 6, 8).getTime());
  });

  it("devuelve hoy si es domingo antes de la hora", () => {
    const from = localDate(2026, 12, 6, 7);
    expect(nextSundayAt(8, from).getTime()).toBe(localDate(2026, 12, 6, 8).getTime());
  });

  it("salta a la semana siguiente si es domingo después de la hora", () => {
    const from = localDate(2026, 12, 6, 9);
    expect(nextSundayAt(8, from).getTime()).toBe(localDate(2026, 12, 13, 8).getTime());
  });
});

describe("nextWeekdayAt", () => {
  it("devuelve hoy si es laborable antes de la hora", () => {
    const from = localDate(2026, 11, 30, 10);
    expect(nextWeekdayAt(17, from).getTime()).toBe(localDate(2026, 11, 30, 17).getTime());
  });

  it("pasa al día siguiente si ya pasó la hora", () => {
    const from = localDate(2026, 11, 30, 18);
    expect(nextWeekdayAt(17, from).getTime()).toBe(localDate(2026, 12, 1, 17).getTime());
  });

  it("salta el fin de semana desde el viernes", () => {
    const from = localDate(2026, 12, 4, 18);
    expect(nextWeekdayAt(17, from).getTime()).toBe(localDate(2026, 12, 7, 17).getTime());
  });

  it("salta el fin de semana desde el sábado", () => {
    const from = localDate(2026, 12, 5, 10);
    expect(nextWeekdayAt(17, from).getTime()).toBe(localDate(2026, 12, 7, 17).getTime());
  });
});
