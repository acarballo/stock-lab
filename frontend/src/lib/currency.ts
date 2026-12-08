const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  GBX: "p", // Peniques británicos
  GBp: "p", // Peniques tal y como los devuelve Yahoo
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
  const amount = Math.abs(value).toFixed(decimals);
  const sign = value < 0 ? "-" : "";

  // GBX/GBp (peniques) se muestran detrás del número, el resto delante
  if (currency === "GBX" || currency === "GBp") {
    return `${sign}${amount}${symbol}`;
  }
  return `${sign}${symbol}${amount}`;
}
