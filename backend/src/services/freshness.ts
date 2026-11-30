export type FreshnessStatus = "ok" | "stale" | "never";

export interface FreshnessInput {
  lastQuoteAt: Date | null;
  profileUpdatedAt: Date | null;
  now?: Date;
  quoteStaleDays?: number;
  profileStaleDays?: number;
}

export interface FreshnessResult {
  quoteStatus: FreshnessStatus;
  profileStatus: FreshnessStatus;
  status: FreshnessStatus;
}

export function statusForDate(
  value: Date | null,
  staleDays: number,
  now: Date = new Date(),
): FreshnessStatus {
  if (!value) return "never";
  if (now.getTime() - value.getTime() > staleDays * 86_400_000) return "stale";
  return "ok";
}

export function worstStatus(a: FreshnessStatus, b: FreshnessStatus): FreshnessStatus {
  const rank: Record<FreshnessStatus, number> = { ok: 0, stale: 1, never: 2 };
  return rank[a] >= rank[b] ? a : b;
}

export function computeFreshness(input: FreshnessInput): FreshnessResult {
  const now = input.now ?? new Date();
  const quoteStatus = statusForDate(input.lastQuoteAt, input.quoteStaleDays ?? 5, now);
  const profileStatus = statusForDate(input.profileUpdatedAt, input.profileStaleDays ?? 10, now);

  return {
    quoteStatus,
    profileStatus,
    status: worstStatus(quoteStatus, profileStatus),
  };
}

export function retentionCutoff(days: number, now: Date = new Date()): Date {
  return new Date(now.getTime() - days * 86_400_000);
}
