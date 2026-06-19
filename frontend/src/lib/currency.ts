const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  GBX: "p", // Peniques británicos
  CHF: "Fr",
  JPY: "¥",
  CAD: "C$",
  AUD: "A$",
};

export function currencySymbol(currency: string | null | undefined): string {
  if (!currency) return "$";
  return CURRENCY_SYMBOLS[currency] ?? currency + " ";
}

export function formatPrice(
  value: number | null,
  currency: string | null | undefined,
  decimals = 2,
): string {
  if (value == null) return "—";
  const symbol = currencySymbol(currency);

  // GBX (peniques) se muestra detrás del número, el resto delante
  if (currency === "GBX") {
    return `${value.toFixed(decimals)}${symbol}`;
  }
  return `${symbol}${value.toFixed(decimals)}`;
}
