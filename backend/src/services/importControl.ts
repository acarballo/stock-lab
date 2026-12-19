import fs from "node:fs";
import path from "node:path";

export interface ImportControlState {
  enabled: boolean;
  pausedAt: string | null;
}

export function getImportControlPath(): string {
  const configured = process.env.IMPORT_CONTROL_FILE?.trim();
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), ".imports-paused");
}

export function getImportControlState(flagPath = getImportControlPath()): ImportControlState {
  try {
    if (!fs.existsSync(flagPath)) {
      return { enabled: true, pausedAt: null };
    }

    const content = fs.readFileSync(flagPath, "utf8").trim();
    return { enabled: false, pausedAt: content || null };
  } catch {
    return { enabled: false, pausedAt: null };
  }
}

export function isImportsEnabled(flagPath = getImportControlPath()): boolean {
  return getImportControlState(flagPath).enabled;
}

export function setImportsEnabled(
  enabled: boolean,
  flagPath = getImportControlPath(),
): ImportControlState {
  if (enabled) {
    fs.rmSync(flagPath, { force: true });
    return { enabled: true, pausedAt: null };
  }

  const pausedAt = new Date().toISOString();
  fs.mkdirSync(path.dirname(flagPath), { recursive: true });
  fs.writeFileSync(flagPath, `${pausedAt}\n`, "utf8");
  return { enabled: false, pausedAt };
}
