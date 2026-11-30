import axios from "axios";
import { logger } from "../utils/logger";
import { describeFetchError } from "../utils/fetchError";

export interface DividendEvent {
  symbol: string;
  exDate: Date;
  amount: number;
}

export async function fetchDividends(
  symbol: string,
  onError?: (message: string) => void,
): Promise<DividendEvent[]> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`;
    const { data } = await axios.get(url, {
      params: {
        interval: "1d",
        range: "5y", // Últimos 5 años de historial
        events: "div", // Aquí le pedimos los dividendos
      },
      headers: { "User-Agent": "Mozilla/5.0" },
    });

    const result = data?.chart?.result?.[0];
    if (!result) throw new Error("Respuesta vacía");

    const rawDividends = result.events?.dividends;
    if (!rawDividends) {
      logger.info(`${symbol} no tiene dividendos registrados`);
      return [];
    }

    // Yahoo devuelve un objeto con timestamps como keys
    // { "1234567890": { amount: 0.23, date: 1234567890 }, ... }
    const events = Object.values(rawDividends as Record<string, { date: number; amount: number }>);

    const dividends: DividendEvent[] = events.map((d) => ({
      symbol,
      exDate: new Date(d.date * 1000),
      amount: d.amount,
    }));

    // Ordenar por fecha descendente (más reciente primero)
    dividends.sort((a, b) => b.exDate.getTime() - a.exDate.getTime());

    logger.info(`${symbol} → ${dividends.length} dividendos encontrados`);
    return dividends;
  } catch (err) {
    const message = describeFetchError(err, `Yahoo dividends ${symbol}`);
    onError?.(message);
    logger.error(message);
    return [];
  }
}
