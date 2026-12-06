export interface EurRateInputs {
  direct?: number | null;
  inverse?: number | null;
  gbpEur?: number | null;
}

/**
 * Yahoo devuelve `GBp` para peniques y `GBX` es la convención usada por la app.
 * `GBP` (mayúsculas) son libras, no peniques.
 */
export function normalizeCurrency(currency: string): string {
  return currency === "GBp" || currency.toUpperCase() === "GBX" ? "GBX" : currency.toUpperCase();
}

/** Divisa base que se usa para consultar el par en Frankfurter. */
export function normalizeExchangeCurrency(currency: string): string {
  const code = normalizeCurrency(currency);
  return code === "GBX" ? "GBP" : code;
}

/**
 * Resuelve cuántos EUR vale una unidad de `currency` a partir de las tasas
 * disponibles. `GBX` (peniques) se trata como GBP/100.
 */
export function computeEurRate(currency: string, inputs: EurRateInputs): number | null {
  const code = normalizeCurrency(currency);

  if (code === "EUR") return 1;

  if (code === "GBX") {
    return inputs.gbpEur != null ? inputs.gbpEur / 100 : null;
  }

  if (inputs.direct != null) return inputs.direct;

  if (inputs.inverse != null && inputs.inverse !== 0) {
    return 1 / inputs.inverse;
  }

  return null;
}
