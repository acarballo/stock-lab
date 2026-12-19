import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  getImportControlState,
  isImportsEnabled,
  setImportsEnabled,
} from "../src/services/importControl";

const originalFlag = process.env.IMPORT_CONTROL_FILE;
const originalDatabaseUrl = process.env.DATABASE_URL;
let tempDir: string | null = null;

function createFlagPath(): string {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "stock-lab-imports-"));
  return path.join(tempDir, ".imports-paused");
}

afterEach(() => {
  if (originalFlag === undefined) {
    delete process.env.IMPORT_CONTROL_FILE;
  } else {
    process.env.IMPORT_CONTROL_FILE = originalFlag;
  }
  if (originalDatabaseUrl === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = originalDatabaseUrl;
  }
  if (tempDir) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    tempDir = null;
  }
});

describe("importControl", () => {
  it("mantiene las importaciones activas si no existe el flag", () => {
    const flagPath = createFlagPath();
    expect(getImportControlState(flagPath)).toEqual({ enabled: true, pausedAt: null });
    expect(isImportsEnabled(flagPath)).toBe(true);
  });

  it("pausa creando el flag con fecha y persiste el estado", () => {
    const flagPath = createFlagPath();
    const state = setImportsEnabled(false, flagPath);

    expect(state.enabled).toBe(false);
    expect(state.pausedAt).toBeTruthy();
    expect(fs.existsSync(flagPath)).toBe(true);
    expect(getImportControlState(flagPath)).toEqual(state);
    expect(isImportsEnabled(flagPath)).toBe(false);
  });

  it("reanuda eliminando el flag", () => {
    const flagPath = createFlagPath();
    setImportsEnabled(false, flagPath);

    const state = setImportsEnabled(true, flagPath);
    expect(state).toEqual({ enabled: true, pausedAt: null });
    expect(fs.existsSync(flagPath)).toBe(false);
  });

  it("runTask no ejecuta tareas mientras las importaciones están pausadas", async () => {
    const flagPath = createFlagPath();
    process.env.IMPORT_CONTROL_FILE = flagPath;
    process.env.DATABASE_URL = "mysql://user:pass@127.0.0.1:3306/stock_lab";
    setImportsEnabled(false, flagPath);

    const { runTask } = await import("../src/services/taskRunner");
    let called = false;
    await runTask("quotes", "manual", async () => {
      called = true;
      return { processed: 1 };
    });

    expect(called).toBe(false);
  });
});
