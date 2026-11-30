export type RunStatus = "success" | "partial";

export function classifyRunStatus(errors: number): RunStatus {
  return errors > 0 ? "partial" : "success";
}

export function envInt(name: string, fallback: number, min = 1, max = 3650): number {
  const parsed = parseInt(process.env[name] ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) return fallback;
  return parsed;
}
