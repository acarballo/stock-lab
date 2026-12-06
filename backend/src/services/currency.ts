import { prisma } from "../db/prismaClient";
import { computeEurRate, normalizeCurrency } from "./currencyRates";

export { computeEurRate };

export async function getLatestRate(base: string, quote: string): Promise<number | null> {
  const row = await prisma.exchangeRate.findFirst({
    where: { base, quote },
    orderBy: { date: "desc" },
    select: { rate: true },
  });

  return row ? Number(row.rate) : null;
}

export async function getEurRate(
  currency: string,
  cache?: Map<string, number | null>,
): Promise<number | null> {
  const code = normalizeCurrency(currency);

  if (code === "EUR") {
    cache?.set(code, 1);
    return 1;
  }

  if (cache?.has(code)) {
    return cache.get(code) ?? null;
  }

  let rate: number | null;

  if (code === "GBX") {
    const gbpEur = await getLatestRate("GBP", "EUR");
    rate = computeEurRate(code, { gbpEur });
  } else {
    const direct = await getLatestRate(code, "EUR");
    const inverse = direct == null ? await getLatestRate("EUR", code) : null;
    rate = computeEurRate(code, { direct, inverse });
  }

  cache?.set(code, rate);
  return rate;
}
