import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatMonthLong,
  formatMonthShort,
  formatRelativeTime,
  formatUptime,
} from "../src/lib/format";

const now = new Date("2026-11-30T12:00:00.000Z");

describe("formatRelativeTime", () => {
  it("devuelve un guion sin fecha", () => {
    expect(formatRelativeTime(null, now)).toBe("—");
  });

  it("muestra minutos", () => {
    expect(formatRelativeTime("2026-11-30T11:45:00.000Z", now)).toBe("hace 15 min");
  });

  it("muestra horas", () => {
    expect(formatRelativeTime("2026-11-30T09:00:00.000Z", now)).toBe("hace 3 h");
  });

  it("muestra días", () => {
    expect(formatRelativeTime("2026-11-27T12:00:00.000Z", now)).toBe("hace 3 d");
  });
});

describe("formatDuration", () => {
  it("formatea milisegundos, segundos y minutos", () => {
    expect(formatDuration(500)).toBe("500 ms");
    expect(formatDuration(1500)).toBe("1.5 s");
    expect(formatDuration(125_000)).toBe("2 min 5 s");
    expect(formatDuration(null)).toBe("—");
  });
});

describe("formatMonthShort", () => {
  it("formatea el mes en español", () => {
    expect(formatMonthShort("2026-01")).toBe("ene");
    expect(formatMonthShort("2026-12")).toBe("dic");
  });

  it("devuelve el valor original si no es un mes válido", () => {
    expect(formatMonthShort("2026-13")).toBe("2026-13");
    expect(formatMonthShort("invalido")).toBe("invalido");
  });
});

describe("formatMonthLong", () => {
  it("formatea mes y año en español", () => {
    expect(formatMonthLong("2026-01")).toBe("enero 2026");
    expect(formatMonthLong("2026-12")).toBe("diciembre 2026");
  });

  it("devuelve el valor original si no es un mes válido", () => {
    expect(formatMonthLong("2026-00")).toBe("2026-00");
  });
});

describe("formatUptime", () => {
  it("formatea el uptime", () => {
    expect(formatUptime(45)).toBe("0 min");
    expect(formatUptime(3_900)).toBe("1 h 5 min");
    expect(formatUptime(90_000)).toBe("1 d 1 h");
  });
});
