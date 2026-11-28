/**
 * Clave de día (UTC) usada para almacenar una única fila por símbolo y sesión.
 */
export function toDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Devuelve el timestamp (en segundos) que identifica el bar diario.
 * Prefiere el timestamp del bar de Yahoo; si no existe, usa la fecha local
 * de mercado a las 12:00 UTC para evitar desfases de día en la mayoría de husos.
 */
export function resolveDailyTimestamp(
  barTimestampSeconds: number | null | undefined,
  regularMarketTimeSeconds: number | null | undefined,
  gmtOffsetSeconds: number | null | undefined = 0,
): number | null {
  if (barTimestampSeconds != null && Number.isFinite(barTimestampSeconds)) {
    return barTimestampSeconds;
  }

  if (regularMarketTimeSeconds != null && Number.isFinite(regularMarketTimeSeconds)) {
    const offset = gmtOffsetSeconds ?? 0;
    const local = new Date((regularMarketTimeSeconds + offset) * 1000);
    return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate(), 12) / 1000;
  }

  return null;
}

export interface DatedRow {
  symbol: string;
  timestamp: Date;
}

/**
 * Mapa `symbol|YYYY-MM-DD` → timestamp canónico del día (el más antiguo).
 * El scheduler reutiliza ese timestamp para no crear duplicados si Yahoo
 * cambia el timestamp del bar entre sondeos.
 */
export function buildCanonicalDayMap(rows: DatedRow[]): Map<string, Date> {
  const map = new Map<string, Date>();

  for (const row of rows) {
    const key = `${row.symbol}|${toDayKey(row.timestamp)}`;
    const current = map.get(key);
    if (!current || row.timestamp.getTime() < current.getTime()) {
      map.set(key, row.timestamp);
    }
  }

  return map;
}

export function resolveStorageTimestamp(
  symbol: string,
  quoteTimestampSeconds: number,
  existingByDay: Map<string, Date>,
): Date {
  const date = new Date(quoteTimestampSeconds * 1000);
  return existingByDay.get(`${symbol}|${toDayKey(date)}`) ?? date;
}

export function groupByDay<T extends { timestamp: Date }>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();

  for (const row of rows) {
    const key = toDayKey(row.timestamp);
    const group = groups.get(key);
    if (group) {
      group.push(row);
    } else {
      groups.set(key, [row]);
    }
  }

  return groups;
}
