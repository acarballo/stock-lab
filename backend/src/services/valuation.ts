import { normalizeCurrency } from "./currencyRates";

/**
 * Calcula el PER con el precio actual y el EPS de Yahoo. Para valores en
 * peniques (`GBp`/`GBX`) convierte el precio a libras antes de dividir.
 * Devuelve null si el EPS no es positivo o faltan datos.
 */
export function calculatePe(
  price: number | null | undefined,
  eps: number | null | undefined,
  currency: string | null | undefined,
): number | null {
  if (price == null || price <= 0 || eps == null || eps <= 0) return null;

  const normalizedPrice = normalizeCurrency(currency ?? "") === "GBX" ? price / 100 : price;
  return normalizedPrice / eps;
}
