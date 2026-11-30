import { describe, expect, it } from "vitest";
import {
  computeFreshness,
  retentionCutoff,
  statusForDate,
  worstStatus,
} from "../src/services/freshness";

const now = new Date("2026-11-30T12:00:00.000Z");

describe("statusForDate", () => {
  it("devuelve never sin fecha", () => {
    expect(statusForDate(null, 5, now)).toBe("never");
  });

  it("devuelve ok para fechas recientes", () => {
    expect(statusForDate(new Date("2026-11-29T12:00:00.000Z"), 5, now)).toBe("ok");
  });

  it("devuelve stale para fechas antiguas", () => {
    expect(statusForDate(new Date("2026-11-20T12:00:00.000Z"), 5, now)).toBe("stale");
  });
});

describe("worstStatus", () => {
  it("prioriza never sobre stale y ok", () => {
    expect(worstStatus("ok", "never")).toBe("never");
    expect(worstStatus("stale", "never")).toBe("never");
    expect(worstStatus("ok", "stale")).toBe("stale");
    expect(worstStatus("ok", "ok")).toBe("ok");
  });
});

describe("computeFreshness", () => {
  it("combina cotización y perfil", () => {
    const result = computeFreshness({
      lastQuoteAt: new Date("2026-11-29T12:00:00.000Z"),
      profileUpdatedAt: new Date("2026-11-01T12:00:00.000Z"),
      now,
      quoteStaleDays: 5,
      profileStaleDays: 10,
    });

    expect(result.quoteStatus).toBe("ok");
    expect(result.profileStatus).toBe("stale");
    expect(result.status).toBe("stale");
  });

  it("marca never si falta el perfil", () => {
    const result = computeFreshness({
      lastQuoteAt: new Date("2026-11-29T12:00:00.000Z"),
      profileUpdatedAt: null,
      now,
    });

    expect(result.status).toBe("never");
  });
});

describe("retentionCutoff", () => {
  it("calcula el corte en días", () => {
    expect(retentionCutoff(7, now).toISOString()).toBe("2026-11-23T12:00:00.000Z");
  });
});
