/**
 * Clasifica la frecuencia de pago a partir de las fechas ex-dividendo.
 * Devuelve "unknown" si no hay suficientes datos.
 */
export function classifyDividendFrequency(exDates: Date[]): string {
  if (exDates.length < 2) return "unknown";

  const sorted = [...exDates].sort((a, b) => b.getTime() - a.getTime());

  const intervals: number[] = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const diffMs = sorted[i].getTime() - sorted[i + 1].getTime();
    intervals.push(Math.round(diffMs / (1000 * 60 * 60 * 24)));
  }

  const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;

  if (avg <= 45) return "monthly";
  if (avg <= 105) return "quarterly";
  if (avg <= 200) return "semiannual";
  if (avg <= 400) return "annual";
  return "unknown";
}
