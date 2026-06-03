import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { PositionSummary } from "../lib/api";
import { StatCard } from "../components/StatCard";
import { PositionForm } from "../components/PositionForm";

export function Portfolio() {
  const [data, setData] = useState<PositionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  function load() {
    setLoading(true);
    apiClient
      .getPortfolio()
      .then(setData)
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const totalInvested = data.reduce((s, p) => s + p.netInvestedEur, 0);
  const totalValue = data.reduce((s, p) => s + (p.currentValueEur ?? 0), 0);
  const totalPL = totalValue - totalInvested;
  const totalPLPct = totalInvested > 0 ? (totalPL / totalInvested) * 100 : 0;

  if (loading) return <div className="p-8 text-gray-400">Cargando...</div>;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-white text-2xl font-bold">Cartera</h1>
        <button
          onClick={() => setShowForm(true)}
          className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
        >
          + Registrar operación
        </button>
      </div>

      {/* Totales */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Invertido" value={`€${totalInvested.toFixed(2)}`} />
        <StatCard label="Valor actual" value={`€${totalValue.toFixed(2)}`} />
        <StatCard
          label="P&L"
          value={`€${totalPL.toFixed(2)}`}
          positive={totalPL >= 0}
        />
        <StatCard
          label="P&L %"
          value={`${totalPLPct.toFixed(2)}%`}
          positive={totalPLPct >= 0}
        />
      </div>

      {/* Tabla */}
      <div className="overflow-x-auto rounded-xl border border-gray-700">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wide">
              <th className="px-4 py-3 text-left">Símbolo</th>
              <th className="px-4 py-3 text-right">Acciones</th>
              <th className="px-4 py-3 text-right">Compras</th>
              <th className="px-4 py-3 text-right">Ventas</th>
              <th className="px-4 py-3 text-right">Invertido €</th>
              <th className="px-4 py-3 text-right">Valor actual €</th>
              <th className="px-4 py-3 text-right">P&L €</th>
              <th className="px-4 py-3 text-right">P&L %</th>
              <th className="px-4 py-3 text-right">USD/EUR</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p, i) => (
              <tr
                key={p.symbol}
                className={`border-t border-gray-700 ${i % 2 === 0 ? "bg-gray-900" : ""}`}
              >
                <td className="px-4 py-3 font-bold text-indigo-400">
                  {p.symbol}
                </td>
                <td className="px-4 py-3 text-right text-gray-300">
                  {p.totalShares}
                </td>
                <td className="px-4 py-3 text-right text-green-400">
                  {p.buys}
                </td>
                <td className="px-4 py-3 text-right text-red-400">{p.sells}</td>
                <td className="px-4 py-3 text-right text-gray-300">
                  €{p.netInvestedEur.toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right text-white">
                  {p.currentValueEur ? `€${p.currentValueEur.toFixed(2)}` : "—"}
                </td>
                <td
                  className={`px-4 py-3 text-right font-medium ${
                    p.plEur == null
                      ? "text-gray-400"
                      : p.plEur >= 0
                        ? "text-green-400"
                        : "text-red-400"
                  }`}
                >
                  {p.plEur != null ? `€${p.plEur.toFixed(2)}` : "—"}
                </td>
                <td
                  className={`px-4 py-3 text-right font-medium ${
                    p.plPct == null
                      ? "text-gray-400"
                      : p.plPct >= 0
                        ? "text-green-400"
                        : "text-red-400"
                  }`}
                >
                  {p.plPct != null ? `${p.plPct.toFixed(2)}%` : "—"}
                </td>
                <td className="px-4 py-3 text-right text-gray-400">
                  {p.usdEurRate?.toFixed(4) ?? "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal formulario */}
      {showForm && (
        <PositionForm
          onSuccess={() => {
            setShowForm(false);
            load();
          }}
          onCancel={() => setShowForm(false)}
        />
      )}
    </div>
  );
}
