import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { DashboardItem } from "../lib/api";

export function useDashboard() {
  const [data, setData] = useState<DashboardItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getDashboard()
      .then(setData)
      .catch(() => setError("Error cargando el dashboard"))
      .finally(() => setLoading(false));
  }, []);

  return { data, loading, error };
}
