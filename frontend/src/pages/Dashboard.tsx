import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDashboard } from "../hooks/useDashboard";

function fmt(n: number | null, decimals = 2, prefix = "") {
  if (n == null) return "—";
  return `${prefix}${n.toLocaleString("es-ES", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

function fmtMarketCap(n: number | null) {
  if (n == null) return "—";
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  return `$${(n / 1e6).toFixed(2)}M`;
}

export function Dashboard() {
  const { data, loading, error } = useDashboard();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const filtered = data.filter(
    (d) =>
      d.symbol.includes(search.toUpperCase()) ||
      d.name?.toLowerCase().includes(search.toLowerCase()) ||
      d.sector?.toLowerCase().includes(search.toLowerCase()),
  );

  if (loading) return <div className="p-8 text-gray-400">Cargando...</div>;
  if (error) return <div className="p-8 text-red-400">{error}</div>;

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-white text-2xl font-bold">Dashboard</h1>
        <input
          type="text"
          placeholder="Buscar símbolo, empresa o sector..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-gray-800 text-white text-sm rounded-lg px-4 py-2 w-72 outline-none border border-gray-700 focus:border-indigo-500"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-700">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wide">
              <th className="px-4 py-3 text-left">Símbolo</th>
              <th className="px-4 py-3 text-left">Empresa</th>
              <th className="px-4 py-3 text-left">Sector</th>
              <th className="px-4 py-3 text-right">Precio</th>
              <th className="px-4 py-3 text-right">P/E</th>
              <th className="px-4 py-3 text-right">Beta</th>
              <th className="px-4 py-3 text-right">Market Cap</th>
              <th className="px-4 py-3 text-right">Dividendo</th>
              <th className="px-4 py-3 text-right">Yield %</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((d, i) => (
              <tr
                key={d.symbol}
                onClick={() => navigate(`/symbol/${d.symbol}`)}
                className={`cursor-pointer border-t border-gray-700 hover:bg-gray-800 transition-colors ${
                  i % 2 === 0 ? "bg-gray-900" : "bg-gray-850"
                }`}
              >
                <td className="px-4 py-3 font-bold text-indigo-400">{d.symbol}</td>
                <td className="px-4 py-3 text-gray-300">{d.name ?? "—"}</td>
                <td className="px-4 py-3 text-gray-400">{d.sector ?? "—"}</td>
                <td className="px-4 py-3 text-right text-white font-medium">
                  {fmt(d.price, 2, "$")}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">{fmt(d.peRatio)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{fmt(d.beta)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{fmtMarketCap(d.marketCap)}</td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {d.lastDividend ? `$${d.lastDividend.toFixed(4)}` : "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  <span
                    className={
                      d.yieldPct && d.yieldPct > 0 ? "text-green-400 font-medium" : "text-gray-400"
                    }
                  >
                    {fmt(d.yieldPct, 2, "")}%
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
