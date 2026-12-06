import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { ForexPair, ForexRate } from "../lib/api";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

export function Forex() {
  const [pairs, setPairs] = useState<ForexPair[]>([]);
  const [selected, setSelected] = useState("");
  const [data, setData] = useState<ForexRate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    apiClient
      .getForexPairs()
      .then((result) => {
        if (cancelled) return;
        setPairs(result);

        if (result.length === 0) {
          setLoading(false);
          return;
        }

        const preferred =
          result.find((pair) => pair.base === "USD" && pair.quote === "EUR") ?? result[0];
        setSelected(`${preferred.base}/${preferred.quote}`);
      })
      .catch(() => {
        if (!cancelled) {
          setError("No se pudieron cargar los pares de divisas");
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selected) return;

    const [base, quote] = selected.split("/");
    let cancelled = false;

    apiClient
      .getForex(base, quote, 365)
      .then((rates) => {
        if (!cancelled) setData([...rates].reverse());
      })
      .catch(() => {
        if (!cancelled) {
          setError("Error cargando el tipo de cambio");
          setData([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selected]);

  function handlePairChange(value: string) {
    setError(null);
    setLoading(true);
    setData([]);
    setSelected(value);
  }

  const [base = "", quote = ""] = selected.split("/");
  const latest = data[data.length - 1];
  const oldest = data[0];
  const change = latest && oldest ? latest.rate - oldest.rate : null;
  const changePct = change !== null && oldest ? (change / oldest.rate) * 100 : null;

  const formatted = data.map((rate) => ({
    date: new Date(rate.date).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "short",
    }),
    rate: rate.rate,
  }));

  if (pairs.length === 0) {
    return (
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-white text-2xl font-bold">Divisas</h1>
          <p className="text-gray-400 text-sm mt-1">Tipos de cambio</p>
        </div>

        {loading ? (
          <p className="text-gray-400">Cargando...</p>
        ) : error ? (
          <p className="text-red-400">{error}</p>
        ) : (
          <p className="text-gray-400">No hay pares de divisas registrados.</p>
        )}
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-white text-2xl font-bold">Divisas</h1>
          <p className="text-gray-400 text-sm mt-1">{selected || "Selecciona un par"}</p>
        </div>

        <select
          value={selected}
          onChange={(event) => handlePairChange(event.target.value)}
          className="bg-gray-800 text-white text-sm rounded-lg border border-gray-700 px-3 py-2 outline-none focus:border-indigo-500"
        >
          {pairs.map((pair) => (
            <option key={pair.pair} value={pair.pair}>
              {pair.pair}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-700 bg-red-900/30 px-4 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-3 gap-3">
        <div className="bg-gray-800 rounded-xl p-4">
          <span className="text-gray-400 text-xs uppercase">Último</span>
          <p className="text-white text-2xl font-bold mt-1">{latest?.rate.toFixed(4) ?? "—"}</p>
          <span className="text-gray-500 text-xs">{latest?.date?.slice(0, 10)}</span>
        </div>
        <div className="bg-gray-800 rounded-xl p-4">
          <span className="text-gray-400 text-xs uppercase">Cambio 1 año</span>
          <p
            className={`text-2xl font-bold mt-1 ${change !== null && change >= 0 ? "text-green-400" : "text-red-400"}`}
          >
            {change !== null ? (change >= 0 ? "+" : "") + change.toFixed(4) : "—"}
          </p>
        </div>
        <div className="bg-gray-800 rounded-xl p-4">
          <span className="text-gray-400 text-xs uppercase">Cambio %</span>
          <p
            className={`text-2xl font-bold mt-1 ${changePct !== null && changePct >= 0 ? "text-green-400" : "text-red-400"}`}
          >
            {changePct !== null ? (changePct >= 0 ? "+" : "") + changePct.toFixed(2) + "%" : "—"}
          </p>
        </div>
      </div>

      <div className="bg-gray-800 rounded-xl p-4">
        <h3 className="text-gray-300 text-sm font-medium mb-4">Evolución últimos 12 meses</h3>

        {loading ? (
          <p className="text-gray-400 text-sm">Cargando...</p>
        ) : data.length === 0 ? (
          <p className="text-gray-400 text-sm">Sin datos para este par.</p>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={formatted}>
              <defs>
                <linearGradient id="forexGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="date" tick={{ fill: "#9ca3af", fontSize: 11 }} tickLine={false} />
              <YAxis
                tick={{ fill: "#9ca3af", fontSize: 11 }}
                tickLine={false}
                width={60}
                domain={["auto", "auto"]}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1f2937",
                  border: "none",
                  borderRadius: 8,
                }}
                labelStyle={{ color: "#e5e7eb" }}
                itemStyle={{ color: "#10b981" }}
                formatter={(value) => [Number(value ?? 0).toFixed(4), `${base}/${quote}`]}
              />
              <Area
                type="monotone"
                dataKey="rate"
                stroke="#10b981"
                fill="url(#forexGrad)"
                strokeWidth={2}
                dot={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
