import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { ForexRate } from "../lib/api";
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
  const [data, setData] = useState<ForexRate[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .getForex("USD", "EUR", 365)
      .then((rates) => setData([...rates].reverse()))
      .finally(() => setLoading(false));
  }, []);

  const latest = data[data.length - 1];
  const oldest = data[0];
  const change = latest && oldest ? latest.rate - oldest.rate : null;
  const changePct = change && oldest ? (change / oldest.rate) * 100 : null;

  const formatted = data.map((r) => ({
    date: new Date(r.date).toLocaleDateString("es-ES", {
      day: "2-digit",
      month: "short",
    }),
    rate: r.rate,
  }));

  if (loading) return <div className="p-8 text-gray-400">Cargando...</div>;

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-white text-2xl font-bold">
        Tipo de cambio USD / EUR
      </h1>

      <div className="grid grid-cols-3 gap-3">
        <div className="bg-gray-800 rounded-xl p-4">
          <span className="text-gray-400 text-xs uppercase">Último</span>
          <p className="text-white text-2xl font-bold mt-1">
            {latest?.rate.toFixed(4) ?? "—"}
          </p>
          <span className="text-gray-500 text-xs">
            {latest?.date?.slice(0, 10)}
          </span>
        </div>
        <div className="bg-gray-800 rounded-xl p-4">
          <span className="text-gray-400 text-xs uppercase">Cambio 1 año</span>
          <p
            className={`text-2xl font-bold mt-1 ${change && change >= 0 ? "text-green-400" : "text-red-400"}`}
          >
            {change ? (change >= 0 ? "+" : "") + change.toFixed(4) : "—"}
          </p>
        </div>
        <div className="bg-gray-800 rounded-xl p-4">
          <span className="text-gray-400 text-xs uppercase">Cambio %</span>
          <p
            className={`text-2xl font-bold mt-1 ${changePct && changePct >= 0 ? "text-green-400" : "text-red-400"}`}
          >
            {changePct
              ? (changePct >= 0 ? "+" : "") + changePct.toFixed(2) + "%"
              : "—"}
          </p>
        </div>
      </div>

      <div className="bg-gray-800 rounded-xl p-4">
        <h3 className="text-gray-300 text-sm font-medium mb-4">
          Evolución últimos 12 meses
        </h3>
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={formatted}>
            <defs>
              <linearGradient id="forexGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis
              dataKey="date"
              tick={{ fill: "#9ca3af", fontSize: 11 }}
              tickLine={false}
            />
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
              formatter={(v: number) => [v.toFixed(4), "USD/EUR"]}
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
      </div>
    </div>
  );
}
