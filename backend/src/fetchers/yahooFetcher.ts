import axios from "axios";
import { z } from "zod";
import { logger } from "../utils/logger";
import { describeFetchError } from "../utils/fetchError";
import { resolveDailyTimestamp } from "../services/quoteStorage";

const QuoteSchema = z.object({
  symbol: z.string(),
  timestamp: z.number(),
  open: z.number(),
  high: z.number(),
  low: z.number(),
  close: z.number(),
  volume: z.number(),
});

export type Quote = z.infer<typeof QuoteSchema>;

export interface DailyBar {
  symbol: string;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export async function fetchQuote(
  symbol: string,
  onError?: (message: string) => void,
): Promise<Quote | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`;
    const { data } = await axios.get(url, {
      params: { interval: "1d", range: "1d" },
      headers: { "User-Agent": "Mozilla/5.0" },
    });

    const result = data?.chart?.result?.[0];
    if (!result) throw new Error("Respuesta vacía");

    const meta = result.meta;
    const indicators = result.indicators?.quote?.[0];

    // Intentamos obtener open/high/low desde indicators, con fallback a meta
    const open = indicators?.open?.[0] ?? meta.regularMarketOpen ?? meta.chartPreviousClose;

    const high = indicators?.high?.[0] ?? meta.regularMarketDayHigh ?? open;

    const low = indicators?.low?.[0] ?? meta.regularMarketDayLow ?? open;

    const close = meta.regularMarketPrice ?? indicators?.close?.[0];

    const volume = indicators?.volume?.[0] ?? meta.regularMarketVolume ?? 0;

    const timestamp = resolveDailyTimestamp(
      result.timestamp?.[0],
      meta.regularMarketTime,
      meta.gmtoffset,
    );
    if (timestamp == null) throw new Error("Sin timestamp de mercado");

    // Log para ver qué devuelve Yahoo exactamente
    logger.info(`Raw ${symbol} → open:${open} high:${high} low:${low} close:${close}`);

    const quote: Quote = {
      symbol: meta.symbol,
      timestamp,
      open,
      high,
      low,
      close,
      volume,
    };

    return QuoteSchema.parse(quote);
  } catch (err) {
    const message = describeFetchError(err, `Yahoo chart ${symbol}`);
    onError?.(message);
    logger.error(message);
    return null;
  }
}

/**
 * Descarga el histórico diario de Yahoo para rellenar la gráfica.
 * Devuelve una barra por día de mercado (sin barras incompletas).
 */
export async function fetchDailyHistory(
  symbol: string,
  range = "1y",
  onError?: (message: string) => void,
): Promise<DailyBar[]> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`;
    const { data } = await axios.get(url, {
      params: { interval: "1d", range },
      headers: { "User-Agent": "Mozilla/5.0" },
    });

    const result = data?.chart?.result?.[0];
    if (!result) throw new Error("Respuesta vacía");

    const timestamps: number[] = result.timestamp ?? [];
    const indicators = result.indicators?.quote?.[0];
    if (!indicators) return [];

    const bars: DailyBar[] = [];

    for (let i = 0; i < timestamps.length; i++) {
      const open = indicators.open?.[i];
      const high = indicators.high?.[i];
      const low = indicators.low?.[i];
      const close = indicators.close?.[i];

      if ([open, high, low, close].some((value) => value == null)) continue;

      bars.push({
        symbol,
        timestamp: timestamps[i],
        open: open as number,
        high: high as number,
        low: low as number,
        close: close as number,
        volume: indicators.volume?.[i] ?? 0,
      });
    }

    logger.info(`${symbol} → ${bars.length} barras diarias (${range})`);
    return bars;
  } catch (err) {
    const message = describeFetchError(err, `Yahoo history ${symbol}`);
    onError?.(message);
    logger.error(message);
    return [];
  }
}
