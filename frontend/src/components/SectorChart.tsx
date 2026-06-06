import { useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import type { PositionSummary } from "../lib/api";

interface SectorChartProps {
  positions: PositionSummary[];
  symbols: Record<string, string | null>;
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
  color: string;
  companies: CompanyData[];
}

interface CompanyData {
  symbol: string;
  value: number;
  pct: number; // % dentro del sector
}

export function SectorChart({ positions, symbols }: SectorChartProps) {
  const [selectedSector, setSelectedSector] = useState<string | null>(null);

  // Agrupar valor actual por sector y empresa
  const sectorMap: Record<string, Record<string, number>> = {};

  for (const p of positions) {
    if (!p.currentValueEur || p.fullySold) continue;
    const sector = symbols[p.symbol] ?? "Sin sector";
    if (!sectorMap[sector]) sectorMap[sector] = {};
    sectorMap[sector][p.symbol] =
      (sectorMap[sector][p.symbol] ?? 0) + p.currentValueEur;
  }

  const total = Object.values(sectorMap)
    .flatMap(Object.values)
    .reduce((a, b) => a + b, 0);

  const data: SectorData[] = Object.entries(sectorMap)
    .map(([name, companies], i) => {
      const sectorTotal = Object.values(companies).reduce((a, b) => a + b, 0);
      return {
        name,
        value: Math.round(sectorTotal * 100) / 100,
        pct: Math.round((sectorTotal / total) * 1000) / 10,
        color: COLORS[i % COLORS.length],
        companies: Object.entries(companies)
          .map(([symbol, value]) => ({
            symbol,
            value: Math.round(value * 100) / 100,
            pct: Math.round((value / sectorTotal) * 1000) / 10,
          }))
          .sort((a, b) => b.value - a.value),
      };
    })
    .sort((a, b) => b.value - a.value);

  if (data.length === 0) return null;

  const selected = data.find((d) => d.name === selectedSector) ?? null;

  function handleSectorClick(name: string) {
    setSelectedSector((prev) => (prev === name ? null : name));
  }

  return (
    <div className="bg-gray-800 rounded-xl p-4">
      <h3 className="text-gray-300 text-sm font-medium mb-4">
        Distribución por sector
      </h3>

      <div className="flex flex-col lg:flex-row items-start gap-6">
        {/* Tarta */}
        <div className="w-full lg:w-72 flex-shrink-0 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={95}
                paddingAngle={2}
                dataKey="value"
                onClick={(entry) => handleSectorClick(entry.name)}
                style={{ cursor: "pointer" }}
              >
                {data.map((d, i) => (
                  <Cell
                    key={i}
                    fill={d.color}
                    opacity={
                      selectedSector === null || selectedSector === d.name
                        ? 1
                        : 0.3
                    }
                    stroke={selectedSector === d.name ? "white" : "transparent"}
                    strokeWidth={2}
                  />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1f2937",
                  border: "none",
                  borderRadius: 8,
                }}
                formatter={(value: number, _: any, entry: any) => [
                  `€${value.toFixed(2)} (${entry.payload.pct}%)`,
                  entry.payload.name,
                ]}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        {/* Panel derecho */}
        <div className="flex-1 w-full space-y-2 min-w-0">
          {/* Lista de sectores */}
          {data.map((d) => (
            <div key={d.name}>
              {/* Fila del sector */}
              <button
                onClick={() => handleSectorClick(d.name)}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-colors text-left ${
                  selectedSector === d.name
                    ? "bg-gray-700/80"
                    : "hover:bg-gray-700/40"
                }`}
              >
                {/* Color */}
                <div
                  className="w-3 h-3 rounded-full flex-shrink-0"
                  style={{ backgroundColor: d.color }}
                />

                {/* Nombre y barra */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-gray-300 text-sm font-medium truncate">
                      {d.name}
                    </span>
                    <div className="flex items-center gap-2 ml-2 flex-shrink-0">
                      <span className="text-white text-sm font-medium">
                        €{d.value.toFixed(2)}
                      </span>
                      <span className="text-gray-400 text-xs w-10 text-right">
                        {d.pct}%
                      </span>
                      <span className="text-gray-500 text-xs">
                        {selectedSector === d.name ? "▲" : "▼"}
                      </span>
                    </div>
                  </div>
                  <div className="h-1 bg-gray-700 rounded-full">
                    <div
                      className="h-1 rounded-full transition-all duration-300"
                      style={{ width: `${d.pct}%`, backgroundColor: d.color }}
                    />
                  </div>
                </div>
              </button>

              {/* Desglose de empresas — se expande al seleccionar */}
              {selectedSector === d.name && (
                <div
                  className="ml-6 mt-1 mb-2 space-y-1 border-l-2 pl-4"
                  style={{ borderColor: d.color + "60" }}
                >
                  {d.companies.map((c) => (
                    <div key={c.symbol} className="flex items-center gap-3">
                      {/* Símbolo */}
                      <span className="text-indigo-400 font-bold text-xs w-14 flex-shrink-0">
                        {c.symbol}
                      </span>

                      {/* Barra proporcional */}
                      <div className="flex-1 h-1.5 bg-gray-700 rounded-full">
                        <div
                          className="h-1.5 rounded-full transition-all duration-300"
                          style={{
                            width: `${c.pct}%`,
                            backgroundColor: d.color,
                            opacity: 0.7,
                          }}
                        />
                      </div>

                      {/* Valor y porcentaje */}
                      <span className="text-white text-xs font-medium w-24 text-right flex-shrink-0">
                        €{c.value.toFixed(2)}
                      </span>
                      <span className="text-gray-500 text-xs w-10 text-right flex-shrink-0">
                        {c.pct}%
                      </span>
                    </div>
                  ))}

                  {/* Total del sector */}
                  <div className="flex justify-between pt-1 border-t border-gray-700/50 mt-1">
                    <span className="text-gray-500 text-xs">
                      {d.companies.length} empresa
                      {d.companies.length !== 1 ? "s" : ""}
                    </span>
                    <span className="text-gray-400 text-xs">
                      Total €{d.value.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Total cartera */}
          <div className="border-t border-gray-700 pt-2 flex justify-between mt-2">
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
