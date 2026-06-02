import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { type Quote } from "../lib/api";

interface PriceChartProps {
  data: Quote[];
  symbol: string;
}

export function PriceChart({ data, symbol }: PriceChartProps) {
  const formatted = data.map((q) => ({
    date: new Date(q.timestamp).toLocaleDateString("es-ES", { day: "2-digit", month: "short" }),
    close: q.close,
  }));

  const min = Math.min(...data.map((q) => q.close)) * 0.98;
  const max = Math.max(...data.map((q) => q.close)) * 1.02;

  return (
    <div className="bg-gray-800 rounded-xl p-4">
      <h3 className="text-gray-300 text-sm font-medium mb-4">Cotización — {symbol}</h3>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={formatted}>
          <defs>
            <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
          <XAxis dataKey="date" tick={{ fill: "#9ca3af", fontSize: 11 }} tickLine={false} />
          <YAxis
            domain={[min, max]}
            tick={{ fill: "#9ca3af", fontSize: 11 }}
            tickLine={false}
            width={60}
          />
          <Tooltip
            contentStyle={{ backgroundColor: "#1f2937", border: "none", borderRadius: 8 }}
            labelStyle={{ color: "#e5e7eb" }}
            itemStyle={{ color: "#6366f1" }}
            formatter={(v: number) => [`$${v.toFixed(2)}`, "Precio"]}
          />
          <Area
            type="monotone"
            dataKey="close"
            stroke="#6366f1"
            fill="url(#priceGrad)"
            strokeWidth={2}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
