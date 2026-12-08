export function isPenceCurrency(currency: string | null | undefined): boolean {
  return currency === "GBX" || currency === "GBp";
}

export function calculatePe(
  price: number | null | undefined,
  eps: number | null | undefined,
  currency: string | null | undefined,
): number | null {
  if (price == null || price <= 0 || eps == null || eps <= 0) return null;

  const normalizedPrice = isPenceCurrency(currency) ? price / 100 : price;
  return normalizedPrice / eps;
}

/** El EPS de una acción en peniques se expresa en libras. */
export function epsCurrency(currency: string | null | undefined): string {
  return isPenceCurrency(currency) ? "GBP" : (currency ?? "USD");
}
