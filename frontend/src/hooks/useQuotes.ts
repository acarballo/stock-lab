import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { Quote } from "../lib/api";

export function useQuotes(symbol: string, limit = 90) {
  const [data, setData] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!symbol) return;
    let cancelled = false;
    apiClient
      .getQuotes(symbol, limit)
      .then((quotes) => {
        if (!cancelled) setData([...quotes].reverse());
      })
      .catch(() => {
        if (!cancelled) setError("Error cargando cotizaciones");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, limit]);

  return { data, loading, error };
}
