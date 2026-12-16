import { Fragment, useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { DividendMonthlyPoint, DividendReceivedSummary } from "../lib/api";
import { buildYearWindow } from "../lib/dividends";
import { DividendReceivedForm } from "../components/DividendReceivedForm";
import { DividendReceivedDetail } from "../components/DividendReceivedDetail";
import { DividendMonthlyChart } from "../components/DividendMonthlyChart";

export function DividendsReceived() {
  const [data, setData] = useState<DividendReceivedSummary[]>([]);
  const [monthly, setMonthly] = useState<DividendMonthlyPoint[] | null>(null);
  const [monthlyError, setMonthlyError] = useState(false);
  const [monthlyOffset, setMonthlyOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  function reload() {
    setError(null);
    setLoading(true);
    setMonthly(null);
    setMonthlyError(false);
    setReloadKey((key) => key + 1);
  }

  function changeMonthlyOffset(offset: number) {
    if (!monthly) return;
    const { maxOffset } = buildYearWindow(monthly, offset);
    const next = Math.min(maxOffset, Math.max(0, Math.round(offset / 12) * 12));
    setMonthlyOffset(next);
  }

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getDividendsReceivedSummary()
      .then((rows) => {
        if (!cancelled) setData(rows);
      })
      .catch(() => {
        if (!cancelled) setError("Error cargando los dividendos cobrados");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getDividendsReceivedMonthly()
      .then((rows) => {
        if (!cancelled) {
          setMonthly(rows);
          setMonthlyOffset(0);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMonthlyError(true);
          setMonthly([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const totalNetEur = data.reduce((s, d) => s + d.totalNetEur, 0);
  const totalWithheld = data.reduce((s, d) => s + d.totalWithheld, 0);
  const yearWindow = monthly ? buildYearWindow(monthly, monthlyOffset) : null;

  if (loading) return <div className="p-8 text-gray-400">Cargando...</div>;
  if (error) return <div className="p-8 text-red-400">{error}</div>;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-white text-2xl font-bold">Dividendos cobrados</h1>
        <button
          onClick={() => setShowForm(true)}
          className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
        >
          + Registrar dividendo
        </button>
      </div>

      {/* Totales */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <div className="bg-gray-800 rounded-xl p-4">
          <span className="text-gray-400 text-xs uppercase tracking-wide">Total cobrado neto</span>
          <p className="text-green-400 text-2xl font-bold mt-1">€{totalNetEur.toFixed(2)}</p>
        </div>
        <div className="bg-gray-800 rounded-xl p-4">
          <span className="text-gray-400 text-xs uppercase tracking-wide">Total retenciones</span>
          <p className="text-red-400 text-2xl font-bold mt-1">€{totalWithheld.toFixed(2)}</p>
        </div>
        <div className="bg-gray-800 rounded-xl p-4">
          <span className="text-gray-400 text-xs uppercase tracking-wide">
            Símbolos con dividendo
          </span>
          <p className="text-white text-2xl font-bold mt-1">{data.length}</p>
        </div>
      </div>

      {/* Gráfico evolución mensual */}
      {monthlyError ? (
        <div className="bg-gray-800 rounded-xl p-4">
          <p className="text-red-400 text-sm">Error cargando la evolución mensual.</p>
        </div>
      ) : monthly === null ? (
        <div className="bg-gray-800 rounded-xl p-4">
          <p className="text-gray-400 text-sm py-12 text-center">Cargando evolución...</p>
        </div>
      ) : (
        <DividendMonthlyChart
          data={yearWindow?.data ?? []}
          offset={monthlyOffset}
          maxOffset={yearWindow?.maxOffset ?? 0}
          onOffsetChange={changeMonthlyOffset}
        />
      )}

      {/* Tabla resumen */}
      <div className="overflow-x-auto rounded-xl border border-gray-700">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wide">
              <th className="px-4 py-3 text-left w-8"></th>
              <th className="px-4 py-3 text-left">Símbolo</th>
              <th className="px-4 py-3 text-right">Pagos</th>
              <th className="px-4 py-3 text-right">Total neto €</th>
              <th className="px-4 py-3 text-right">Total retenciones €</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d, i) => (
              <Fragment key={d.symbol}>
                <tr
                  onClick={() => setExpanded((p) => (p === d.symbol ? null : d.symbol))}
                  className={`border-t border-gray-700 cursor-pointer hover:bg-gray-800/60 transition-colors ${
                    i % 2 === 0 ? "bg-gray-900" : ""
                  }`}
                >
                  <td className="px-4 py-3 text-gray-500 text-xs">
                    {expanded === d.symbol ? "▼" : "▶"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-bold text-indigo-400">{d.symbol}</span>
                    {d.name && <span className="ml-2 text-xs text-gray-400">{d.name}</span>}
                  </td>
                  <td className="px-4 py-3 text-right text-gray-300">
                    {d.byYear.reduce((s, y) => s + y.payments, 0)}
                  </td>
                  <td className="px-4 py-3 text-right text-green-400 font-medium">
                    €{d.totalNetEur.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-right text-red-400">
                    €{d.totalWithheld.toFixed(2)}
                  </td>
                </tr>

                {/* Detalle expandible */}
                {expanded === d.symbol && (
                  <DividendReceivedDetail symbol={d.symbol} byYear={d.byYear} onChanged={reload} />
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {showForm && (
        <DividendReceivedForm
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
