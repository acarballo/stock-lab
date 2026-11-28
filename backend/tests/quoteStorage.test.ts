import { describe, expect, it } from "vitest";
import {
  buildCanonicalDayMap,
  groupByDay,
  resolveDailyTimestamp,
  resolveStorageTimestamp,
  toDayKey,
} from "../src/services/quoteStorage";

describe("toDayKey", () => {
  it("devuelve la fecha UTC en formato YYYY-MM-DD", () => {
    expect(toDayKey(new Date("2026-11-27T14:30:00.000Z"))).toBe("2026-11-27");
  });
});

describe("resolveDailyTimestamp", () => {
  it("prioriza el timestamp del bar diario", () => {
    expect(resolveDailyTimestamp(1795789800, 1795802401, -18000)).toBe(1795789800);
  });

  it("usa el día local de mercado si no hay bar", () => {
    const regularMarketTime = Date.UTC(2026, 0, 15, 23, 0, 0) / 1000;
    const expected = Date.UTC(2026, 0, 15, 12, 0, 0) / 1000;
    expect(resolveDailyTimestamp(undefined, regularMarketTime, -18000)).toBe(expected);
  });

  it("respeta husos que cruzan de día", () => {
    const regularMarketTime = Date.UTC(2026, 0, 15, 23, 0, 0) / 1000;
    const expected = Date.UTC(2026, 0, 16, 12, 0, 0) / 1000;
    expect(resolveDailyTimestamp(undefined, regularMarketTime, 13 * 3600)).toBe(expected);
  });

  it("devuelve null sin datos", () => {
    expect(resolveDailyTimestamp(undefined, undefined)).toBeNull();
  });
});

describe("buildCanonicalDayMap", () => {
  it("conserva el timestamp más antiguo de cada día", () => {
    const map = buildCanonicalDayMap([
      { symbol: "AAPL", timestamp: new Date("2026-11-27T18:00:00.000Z") },
      { symbol: "AAPL", timestamp: new Date("2026-11-27T14:30:00.000Z") },
      { symbol: "AAPL", timestamp: new Date("2026-11-26T14:30:00.000Z") },
    ]);

    expect(map.get("AAPL|2026-11-27")?.toISOString()).toBe("2026-11-27T14:30:00.000Z");
    expect(map.get("AAPL|2026-11-26")?.toISOString()).toBe("2026-11-26T14:30:00.000Z");
  });
});

describe("resolveStorageTimestamp", () => {
  it("reutiliza el timestamp existente del mismo día", () => {
    const existing = new Date("2026-11-27T14:30:00.000Z");
    const map = new Map([["AAPL|2026-11-27", existing]]);
    const quote = Date.UTC(2026, 10, 27, 16, 0, 0) / 1000;

    expect(resolveStorageTimestamp("AAPL", quote, map).toISOString()).toBe(
      "2026-11-27T14:30:00.000Z",
    );
  });

  it("usa el timestamp del bar si no hay fila ese día", () => {
    const quote = Date.UTC(2026, 10, 28, 14, 30, 0) / 1000;
    expect(resolveStorageTimestamp("AAPL", quote, new Map()).toISOString()).toBe(
      "2026-11-28T14:30:00.000Z",
    );
  });
});

describe("groupByDay", () => {
  it("agrupa filas por día", () => {
    const groups = groupByDay([
      { id: 1, timestamp: new Date("2026-11-27T14:30:00.000Z") },
      { id: 2, timestamp: new Date("2026-11-27T18:00:00.000Z") },
      { id: 3, timestamp: new Date("2026-11-26T14:30:00.000Z") },
    ]);

    expect(groups.get("2026-11-27")?.map((row) => row.id)).toEqual([1, 2]);
    expect(groups.get("2026-11-26")?.map((row) => row.id)).toEqual([3]);
  });
});
