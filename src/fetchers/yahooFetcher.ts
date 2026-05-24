import axios from "axios";
import { z } from "zod";
import { logger } from "../utils/logger";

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

export async function fetchQuote(symbol: string): Promise<Quote | null> {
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
    const open =
      indicators?.open?.[0] ??
      meta.regularMarketOpen ??
      meta.chartPreviousClose;

    const high =
      indicators?.high?.[0] ??
      meta.regularMarketDayHigh ??
      open;

    const low =
      indicators?.low?.[0] ??
      meta.regularMarketDayLow ??
      open;

    const close =
      meta.regularMarketPrice ??
      indicators?.close?.[0];

    const volume =
      indicators?.volume?.[0] ??
      meta.regularMarketVolume ??
      0;

    const timestamp =
      result.timestamp?.[0] ??
      meta.regularMarketTime;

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
    logger.error(`Error fetching ${symbol}: ${(err as Error).message}`);
    return null;
  }
}