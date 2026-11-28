export interface EurRateInputs {
  direct?: number | null;
  inverse?: number | null;
  gbpEur?: number | null;
}

/**
 * Resuelve cuántos EUR vale una unidad de `currency` a partir de las tasas
 * disponibles. `GBX` (peniques) se trata como GBP/100.
 */
export function computeEurRate(currency: string, inputs: EurRateInputs): number | null {
  const code = currency.toUpperCase();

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
