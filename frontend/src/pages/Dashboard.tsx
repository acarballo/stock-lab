import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useDashboard } from "../hooks/useDashboard";
import { SymbolSearch } from "../components/SymbolSearch";
import { currencySymbol, formatPrice } from "../lib/currency";

type SortField =
  | "symbol"
  | "name"
  | "sector"
  | "price"
  | "peRatio"
  | "forwardPe"
  | "beta"
  | "marketCap"
  | "lastDividend"
  | "yieldPct";
type SortDir = "asc" | "desc";

function fmt(n: number | null, decimals = 2, prefix = "") {
  if (n == null) return "—";
  return `${prefix}${n.toLocaleString("es-ES", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

function fmtMarketCap(n: number | null, currency: string) {
  if (n == null) return "—";
  const symbol = currencySymbol(currency);
  if (n >= 1e12) return `${symbol}${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `${symbol}${(n / 1e9).toFixed(2)}B`;
  return `${symbol}${(n / 1e6).toFixed(2)}M`;
}

function Th({
  label,
  field,
  current,
  dir,
  onSort,
  right = false,
}: {
  label: string;
  field: SortField;
  current: SortField;
  dir: SortDir;
  onSort: (f: SortField) => void;
  right?: boolean;
}) {
  const active = current === field;
  return (
    <th
      onClick={() => onSort(field)}
      className={`px-4 py-3 text-xs uppercase tracking-wide cursor-pointer select-none transition-colors hover:text-white ${
        active ? "text-white" : "text-gray-400"
      } ${right ? "text-right" : "text-left"}`}
    >
      {label} <span className="text-gray-500">{active ? (dir === "asc" ? "↑" : "↓") : "↕"}</span>
    </th>
  );
}

export function Dashboard() {
  const { data, loading, error } = useDashboard();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState<SortField>("symbol");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  function reload() {
    window.location.reload();
  }

  // Función para cambiar ordenación
  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  }

  const filtered = data.filter(
    (d) =>
      d.symbol.includes(search.toUpperCase()) ||
      d.name?.toLowerCase().includes(search.toLowerCase()) ||
      d.sector?.toLowerCase().includes(search.toLowerCase()),
  );

  if (loading) return <div className="p-8 text-gray-400">Cargando...</div>;
  if (error) return <div className="p-8 text-red-400">{error}</div>;

  const sorted = [...filtered].sort((a, b) => {
    const valA = a[sortField] ?? (sortDir === "asc" ? Infinity : -Infinity);
    const valB = b[sortField] ?? (sortDir === "asc" ? Infinity : -Infinity);
    if (typeof valA === "string" && typeof valB === "string") {
      return sortDir === "asc" ? valA.localeCompare(valB) : valB.localeCompare(valA);
    }
    return sortDir === "asc"
      ? (valA as number) - (valB as number)
      : (valB as number) - (valA as number);
  });

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-white text-2xl font-bold">Acciones</h1>
        <div className="flex items-center gap-3">
          <SymbolSearch onAdded={reload} />
          <input
            type="text"
            placeholder="Filtrar..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-gray-800 text-white text-sm rounded-lg px-4 py-2 w-48 outline-none border border-gray-700 focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-700">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-800">
              <Th
                label="Símbolo"
                field="symbol"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
              />
              <Th
                label="Empresa"
                field="name"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
              />
              <Th
                label="Sector"
                field="sector"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
              />
              <Th
                label="Precio"
                field="price"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
                right
              />
              <Th
                label="P/E trail."
                field="peRatio"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
                right
              />
              <Th
                label="P/E fwd"
                field="forwardPe"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
                right
              />
              <Th
                label="Beta"
                field="beta"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
                right
              />
              <Th
                label="Market Cap"
                field="marketCap"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
                right
              />
              <Th
                label="Dividendo"
                field="lastDividend"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
                right
              />
              <Th
                label="Yield %"
                field="yieldPct"
                current={sortField}
                dir={sortDir}
                onSort={handleSort}
                right
              />
            </tr>
          </thead>

          <tbody>
            {sorted.map((d, i) => (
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
                  {formatPrice(d.price, d.currency)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">{fmt(d.peRatio)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{fmt(d.forwardPe)}</td>
                <td className="px-4 py-3 text-right text-gray-300">{fmt(d.beta)}</td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {fmtMarketCap(d.marketCap, d.currency)}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {formatPrice(d.lastDividend, d.currency, 4)}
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
