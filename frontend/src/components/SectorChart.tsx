import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { PositionSummary } from "../lib/api";

interface SectorChartProps {
  positions: PositionSummary[];
  symbols: Record<string, string | null>; // symbol → sector
}

const COLORS = [
  "#6366f1",
  "#10b981",
  "#f59e0b",
  "#ef4444",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
  "#84cc16",
];

interface SectorData {
  name: string;
  value: number;
  pct: number;
}

export function SectorChart({ positions, symbols }: SectorChartProps) {
  // Agrupar valor actual por sector
  const sectorMap: Record<string, number> = {};

  for (const p of positions) {
    if (!p.currentValueEur || p.fullySold) continue;
    const sector = symbols[p.symbol] ?? "Sin sector";
    sectorMap[sector] = (sectorMap[sector] ?? 0) + p.currentValueEur;
  }

  const total = Object.values(sectorMap).reduce((a, b) => a + b, 0);

  const data: SectorData[] = Object.entries(sectorMap)
    .map(([name, value]) => ({
      name,
      value: Math.round(value * 100) / 100,
      pct: Math.round((value / total) * 1000) / 10,
    }))
    .sort((a, b) => b.value - a.value);

  if (data.length === 0) return null;

  return (
    <div className="bg-gray-800 rounded-xl p-4">
      <h3 className="text-gray-300 text-sm font-medium mb-4">
        Distribución por sector
      </h3>
      <div className="flex flex-col lg:flex-row items-center gap-4">
        {/* Tarta */}
        <div className="w-full lg:w-1/2 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={2}
                dataKey="value"
              >
                {data.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1f2937",
                  border: "none",
                  borderRadius: 8,
                }}
                labelStyle={{ color: "#e5e7eb" }}
                formatter={(value: number, _: any, entry: any) => [
                  `€${value.toFixed(2)} (${entry.payload.pct}%)`,
                  entry.payload.name,
                ]}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Leyenda con detalle */}
        <div className="w-full lg:w-1/2 space-y-2">
          {data.map((d, i) => (
            <div key={d.name} className="flex items-center gap-3">
              <div
                className="w-3 h-3 rounded-full flex-shrink-0"
                style={{ backgroundColor: COLORS[i % COLORS.length] }}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <span className="text-gray-300 text-sm truncate">
                    {d.name}
                  </span>
                  <span className="text-white text-sm font-medium ml-2">
                    €{d.value.toFixed(2)}
                  </span>
                </div>
                {/* Barra de progreso */}
                <div className="h-1 bg-gray-700 rounded-full mt-1">
                  <div
                    className="h-1 rounded-full transition-all"
                    style={{
                      width: `${d.pct}%`,
                      backgroundColor: COLORS[i % COLORS.length],
                    }}
                  />
                </div>
              </div>
              <span className="text-gray-400 text-xs w-10 text-right flex-shrink-0">
                {d.pct}%
              </span>
            </div>
          ))}

          {/* Total */}
          <div className="border-t border-gray-700 pt-2 flex justify-between">
            <span className="text-gray-400 text-sm">Total cartera</span>
            <span className="text-white font-bold text-sm">
              €{total.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
