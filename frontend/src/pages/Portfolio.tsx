import { Fragment, useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { PositionSummary } from "../lib/api";
import { StatCard } from "../components/StatCard";
import { PositionForm } from "../components/PositionForm";
import { PositionDetail } from "../components/PositionDetail";
import { SectorChart } from "../components/SectorChart";

export function Portfolio() {
  const [data, setData] = useState<PositionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [sectors, setSectors] = useState<Record<string, string | null>>({});
  const [reloadKey, setReloadKey] = useState(0);

  function reload() {
    setError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([apiClient.getPortfolio(), apiClient.getSymbolSectors()])
      .then(([portfolio, sectorMap]) => {
        if (cancelled) return;
        setData(portfolio);
        setSectors(sectorMap);
      })
      .catch(() => {
        if (!cancelled) setError("Error cargando la cartera");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  function toggleExpand(symbol: string) {
    setExpanded((prev) => (prev === symbol ? null : symbol));
  }

  const totalInvested = data.reduce((s, p) => s + p.netInvestedEur, 0);
  const totalValue = data.reduce((s, p) => s + (p.currentValueEur ?? 0), 0);
  const totalPL = totalValue - totalInvested;
  const totalPLPct = totalInvested > 0 ? (totalPL / totalInvested) * 100 : 0;
  const totalDivEur = data.reduce((s, p) => s + p.totalDivEur, 0);
  const totalReturnEur = data.reduce((s, p) => s + p.totalReturnEur, 0);
  const totalReturnPct = totalInvested > 0 ? (totalReturnEur / totalInvested) * 100 : 0;

  if (loading) return <div className="p-8 text-gray-400">Cargando...</div>;
  if (error) return <div className="p-8 text-red-400">{error}</div>;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-white text-2xl font-bold">Posiciones</h1>
        <button
          onClick={() => setShowForm(true)}
          className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
        >
          + Registrar operación
        </button>
      </div>

      {/* Totales */}
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        <StatCard label="Invertido" value={`€${totalInvested.toFixed(2)}`} />
        <StatCard label="Valor actual" value={`€${totalValue.toFixed(2)}`} />
        <StatCard label="P&L" value={`€${totalPL.toFixed(2)}`} positive={totalPL >= 0} />
        <StatCard label="P&L %" value={`${totalPLPct.toFixed(2)}%`} positive={totalPLPct >= 0} />
        <StatCard
          label="Dividendos cobrados"
          value={`€${totalDivEur.toFixed(2)}`}
          positive={totalDivEur > 0}
        />
        <StatCard
          label="Retorno total"
          value={`${totalReturnPct >= 0 ? "+" : ""}${totalReturnPct.toFixed(2)}%`}
          sub={`€${totalReturnEur.toFixed(2)}`}
          positive={totalReturnPct >= 0}
        />
      </div>

      <SectorChart positions={data} symbols={sectors} />

      {/* Tabla */}
      <div className="overflow-x-auto rounded-xl border border-gray-700">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wide">
              <th className="px-4 py-3 text-left w-8"></th>
              <th className="px-4 py-3 text-left">Símbolo</th>
              <th className="px-4 py-3 text-right">Acciones</th>
              <th className="px-4 py-3 text-right">Ops</th>
              <th className="px-4 py-3 text-right">Invertido €</th>
              <th className="px-4 py-3 text-right">Valor actual €</th>
              <th className="px-4 py-3 text-right">P&L €</th>
              <th className="px-4 py-3 text-right">P&L %</th>
              <th className="px-4 py-3 text-right">Cambio €</th>
              <th className="px-4 py-3 text-right">Div. cobrado €</th>
              <th className="px-4 py-3 text-right">Yield real %</th>
              <th className="px-4 py-3 text-right">Retorno total %</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p, i) => (
              <Fragment key={p.symbol}>
                {/* Fila principal */}
                <tr
                  onClick={() => toggleExpand(p.symbol)}
                  className={`border-t border-gray-700 cursor-pointer hover:bg-gray-800/60 transition-colors ${
                    i % 2 === 0 ? "bg-gray-900" : ""
                  } ${expanded === p.symbol ? "bg-gray-800/60" : ""}`}
                >
                  {/* Indicador expandido */}
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {expanded === p.symbol ? "▼" : "▶"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-bold text-indigo-400">{p.symbol}</div>
                    {p.name && (
                      <div
                        className="max-w-[180px] truncate text-xs font-normal text-gray-500"
                        title={p.name}
                      >
                        {p.name}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-300">{p.totalShares}</td>

                  {/* Badges compras/ventas */}
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {p.buys > 0 && (
                        <span className="bg-green-900/50 text-green-400 text-xs font-medium px-1.5 py-0.5 rounded">
                          {p.buys}C
                        </span>
                      )}
                      {p.sells > 0 && (
                        <span className="bg-red-900/50 text-red-400 text-xs font-medium px-1.5 py-0.5 rounded">
                          {p.sells}V
                        </span>
                      )}
                    </div>
                  </td>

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
                    {p.eurRate?.toFixed(4) ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right text-green-400">
                    {p.totalDivEur > 0 ? `€${p.totalDivEur.toFixed(2)}` : "—"}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-medium ${
                      p.yieldReal == null
                        ? "text-gray-400"
                        : p.yieldReal > 0
                          ? "text-green-400"
                          : "text-gray-400"
                    }`}
                  >
                    {p.yieldReal != null ? `${p.yieldReal.toFixed(2)}%` : "—"}
                  </td>
                  <td
                    className={`px-4 py-3 text-right font-medium ${
                      p.totalReturnPct == null
                        ? "text-gray-400"
                        : p.totalReturnPct >= 0
                          ? "text-green-400"
                          : "text-red-400"
                    }`}
                  >
                    {p.totalReturnPct != null
                      ? `${p.totalReturnPct >= 0 ? "+" : ""}${p.totalReturnPct.toFixed(2)}%`
                      : "—"}
                  </td>
                </tr>

                {/* Fila de detalle expandible */}
                {expanded === p.symbol && <PositionDetail symbol={p.symbol} onDeleted={reload} />}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal formulario */}
      {showForm && (
        <PositionForm
          onSuccess={() => {
            setShowForm(false);
            reload();
          }}
          onCancel={() => setShowForm(false)}
        />
      )}
    </div>
  );
}
