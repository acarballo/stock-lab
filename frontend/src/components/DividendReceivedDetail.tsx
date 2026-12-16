import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { DividendReceived } from "../lib/api";
import { DividendReceivedForm } from "./DividendReceivedForm";

interface Props {
  symbol: string;
  byYear: {
    year: number;
    netEur: number;
    withheld: number;
    payments: number;
  }[];
  onChanged: () => void;
}

export function DividendReceivedDetail({ symbol, byYear, onChanged }: Props) {
  const [rows, setRows] = useState<DividendReceived[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [editing, setEditing] = useState<DividendReceived | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  function reload() {
    setError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getDividendsReceived(symbol)
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch(() => {
        if (!cancelled) setError("Error cargando los dividendos");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, reloadKey]);

  async function handleDelete(id: number) {
    if (!confirm("¿Eliminar este dividendo?")) return;
    setDeleting(id);
    try {
      await apiClient.deleteDividendReceived(id);
      reload();
      onChanged();
    } finally {
      setDeleting(null);
    }
  }

  if (loading) {
    return (
      <tr>
        <td colSpan={5} className="px-6 py-3 bg-gray-800/50 text-gray-500 text-sm text-center">
          Cargando...
        </td>
      </tr>
    );
  }

  // Agrupar por año
  const rowsByYear = rows.reduce(
    (acc, r) => {
      const year = new Date(r.paymentDate).getFullYear();
      if (!acc[year]) acc[year] = [];
      acc[year].push(r);
      return acc;
    },
    {} as Record<number, DividendReceived[]>,
  );

  return (
    <tr>
      <td colSpan={5} className="p-0 bg-gray-800/40">
        <div className="px-8 py-3 border-t border-gray-700/50 space-y-4">
          {error && <p className="text-red-400 text-xs">{error}</p>}
          {Object.entries(rowsByYear)
            .sort(([a], [b]) => Number(b) - Number(a))
            .map(([year, yearRows]) => {
              const yearSummary = byYear.find((y) => y.year === Number(year));
              return (
                <div key={year}>
                  {/* Cabecera año */}
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-gray-400 text-xs uppercase tracking-wide font-medium">
                      {year} — {yearRows.length} pagos
                    </span>
                    <div className="flex gap-4 text-xs">
                      <span className="text-green-400">
                        Neto: €{yearSummary?.netEur.toFixed(2) ?? "—"}
                      </span>
                      <span className="text-red-400">
                        Retención: €
                        {yearRows
                          .reduce((s, r) => s + r.withheldLocal / r.exchangeRate + r.withheldEur, 0)
                          .toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Tabla de pagos del año */}
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-gray-500 uppercase tracking-wide">
                        <th className="py-1 text-left">Pago</th>
                        <th className="py-1 text-left">Ex-Date</th>
                        <th className="py-1 text-right">Acciones</th>
                        <th className="py-1 text-right">Divisa</th>
                        <th className="py-1 text-right">€/acción</th>
                        <th className="py-1 text-right">Bruto local</th>
                        <th className="py-1 text-right">Ret. origen</th>
                        <th className="py-1 text-right">Cambio</th>
                        <th className="py-1 text-right">Ret. destino €</th>
                        <th className="py-1 text-right">Neto €</th>
                        <th className="py-1"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {yearRows.map((r) => (
                        <tr key={r.id} className="border-t border-gray-700/30">
                          <td className="py-1.5 text-gray-300">
                            {new Date(r.paymentDate).toLocaleDateString("es-ES")}
                          </td>
                          <td className="py-1.5 text-gray-400">
                            {new Date(r.exDate).toLocaleDateString("es-ES")}
                          </td>
                          <td className="py-1.5 text-right text-gray-300">{r.shares}</td>
                          <td className="py-1.5 text-right text-gray-400">{r.currency}</td>
                          <td className="py-1.5 text-right text-gray-300">
                            {r.grossPerShare.toFixed(4)}
                          </td>
                          <td className="py-1.5 text-right text-gray-300">
                            {r.grossAmountLocal.toFixed(2)}
                          </td>
                          <td className="py-1.5 text-right text-red-400">
                            -{r.withheldLocal.toFixed(2)}
                          </td>
                          <td className="py-1.5 text-right text-gray-400">
                            {r.exchangeRate.toFixed(4)}
                          </td>
                          <td className="py-1.5 text-right text-red-400">
                            -€{r.withheldEur.toFixed(2)}
                          </td>
                          <td className="py-1.5 text-right text-green-400 font-medium">
                            €{r.netAmountEur.toFixed(2)}
                          </td>
                          <td className="py-1.5 text-right">
                            <div className="flex items-center justify-end gap-3">
                              <button
                                onClick={() => setEditing(r)}
                                className="text-indigo-400 hover:text-indigo-300 transition-colors text-xs"
                              >
                                Editar
                              </button>
                              <button
                                onClick={() => handleDelete(r.id)}
                                disabled={deleting === r.id}
                                className="text-gray-600 hover:text-red-400 transition-colors disabled:opacity-50"
                              >
                                {deleting === r.id ? "..." : "✕"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
        </div>

        {editing && (
          <DividendReceivedForm
            dividend={editing}
            onSuccess={() => {
              setEditing(null);
              reload();
              onChanged();
            }}
            onCancel={() => setEditing(null)}
          />
        )}
      </td>
    </tr>
  );
}
