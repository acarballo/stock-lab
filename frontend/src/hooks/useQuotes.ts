import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { Quote } from "../lib/api";

export function useQuotes(symbol: string, limit = 90) {
  const [data, setData] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!symbol) return;
    setLoading(true);
    apiClient
      .getQuotes(symbol, limit)
      .then((quotes) => setData([...quotes].reverse()))
      .catch(() => setError("Error cargando cotizaciones"))
      .finally(() => setLoading(false));
  }, [symbol, limit]);

  return { data, loading, error };
}
