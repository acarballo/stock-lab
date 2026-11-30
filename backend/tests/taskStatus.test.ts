import { afterEach, describe, expect, it } from "vitest";
import { classifyRunStatus, envInt } from "../src/services/taskStatus";

const original = process.env.TEST_ENV_INT;

afterEach(() => {
  if (original === undefined) {
    delete process.env.TEST_ENV_INT;
  } else {
    process.env.TEST_ENV_INT = original;
  }
});

describe("classifyRunStatus", () => {
  it("devuelve success sin errores", () => {
    expect(classifyRunStatus(0)).toBe("success");
  });

  it("devuelve partial con errores", () => {
    expect(classifyRunStatus(3)).toBe("partial");
  });
});

describe("envInt", () => {
  it("usa el valor por defecto si no existe", () => {
    delete process.env.TEST_ENV_INT;
    expect(envInt("TEST_ENV_INT", 7)).toBe(7);
  });

  it("parsea valores válidos", () => {
    process.env.TEST_ENV_INT = "15";
    expect(envInt("TEST_ENV_INT", 7, 1, 30)).toBe(15);
  });

  it("usa el valor por defecto fuera de rango", () => {
    process.env.TEST_ENV_INT = "0";
    expect(envInt("TEST_ENV_INT", 7, 1, 30)).toBe(7);
  });
});
