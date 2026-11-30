import axios from "axios";
import { logger } from "../utils/logger";
import { describeFetchError } from "../utils/fetchError";

const BASE_URL = "https://api.frankfurter.dev/v1";

export interface ExchangeRateRecord {
  date: Date;
  base: string;
  quote: string;
  rate: number;
}

export async function fetchDailyRate(
  base: string = "USD",
  quote: string = "EUR",
  onError?: (message: string) => void,
): Promise<ExchangeRateRecord | null> {
  try {
    const { data } = await axios.get(`${BASE_URL}/latest`, {
      params: { base, symbols: quote },
    });

    const rate = data?.rates?.[quote];
    if (!rate) throw new Error(`No se encontró el tipo de cambio ${base}/${quote}`);

    logger.info(`${base}/${quote} → ${rate} (${data.date})`);

    return {
      date: new Date(data.date),
      base,
      quote,
      rate,
    };
  } catch (err) {
    const message = describeFetchError(err, `Frankfurter latest ${base}/${quote}`);
    onError?.(message);
    logger.error(message);
    return null;
  }
}

export async function fetchHistoricalRates(
  base: string = "USD",
  quote: string = "EUR",
  startDate: string = "2020-01-01",
  onError?: (message: string) => void,
): Promise<ExchangeRateRecord[]> {
  try {
    // La API v1 usa el formato fecha..fecha para series temporales
    const today = new Date().toISOString().split("T")[0];
    const { data } = await axios.get(`${BASE_URL}/${startDate}..${today}`, {
      params: { base, symbols: quote },
    });

    const history = data.rates as Record<string, Record<string, number>>;
    const records: ExchangeRateRecord[] = Object.entries(history).map(([date, rates]) => ({
      date: new Date(date),
      base,
      quote,
      rate: rates[quote],
    }));

    logger.info(`${base}/${quote} → ${records.length} registros históricos obtenidos`);
    return records;
  } catch (err) {
    const message = describeFetchError(err, `Frankfurter history ${base}/${quote}`);
    onError?.(message);
    logger.error(message);
    return [];
  }
}
