import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { Position } from "../lib/api";
import { PositionForm } from "./PositionForm";

interface PositionDetailProps {
  symbol: string;
  onChanged: () => void;
}

export function PositionDetail({ symbol, onChanged }: PositionDetailProps) {
  const [positions, setPositions] = useState<Position[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [editing, setEditing] = useState<Position | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  function reload() {
    setError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getPositions(symbol)
      .then((rows) => {
        if (!cancelled) setPositions(rows);
      })
      .catch(() => {
        if (!cancelled) setError("Error cargando las operaciones");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [symbol, reloadKey]);

  async function handleDelete(id: number) {
    if (!confirm("¿Eliminar esta operación?")) return;
    setDeleting(id);
    try {
      await apiClient.deletePosition(id);
      reload();
      onChanged();
    } finally {
      setDeleting(null);
    }
  }

  if (loading) {
    return (
      <tr>
        <td colSpan={13} className="px-6 py-3 bg-gray-800/50 text-gray-500 text-sm text-center">
          Cargando operaciones...
        </td>
      </tr>
    );
  }

  return (
    <tr>
      <td colSpan={13} className="p-0 bg-gray-800/40">
        <div className="px-8 py-3 border-t border-gray-700/50">
          {/* Cabecera del detalle */}
          <p className="text-gray-400 text-xs uppercase tracking-wide mb-2">
            Operaciones de {symbol}
          </p>

          {error && <p className="text-red-400 text-xs mb-2">{error}</p>}

          <table className="w-full text-xs">
            <thead>
              <tr className="text-gray-500 uppercase tracking-wide">
                <th className="py-1 text-left">Tipo</th>
                <th className="py-1 text-left">Fecha</th>
                <th className="py-1 text-right">Títulos</th>
                <th className="py-1 text-right">Precio EUR</th>
                <th className="py-1 text-right">Importe EUR</th>
                <th className="py-1 text-right">Comisión EUR</th>
                <th className="py-1 text-left">Notas</th>
                <th className="py-1 text-right"></th>
              </tr>
            </thead>
            <tbody>
              {positions.map((p) => (
                <tr key={p.id} className="border-t border-gray-700/30">
                  <td className="py-1.5">
                    <span
                      className={`font-bold ${p.type === "BUY" ? "text-green-400" : "text-red-400"}`}
                    >
                      {p.type === "BUY" ? "🟢 Compra" : "🔴 Venta"}
                    </span>
                  </td>
                  <td className="py-1.5 text-gray-300">
                    {new Date(p.purchaseDate).toLocaleDateString("es-ES")}
                  </td>
                  <td className="py-1.5 text-right text-gray-300">{p.shares}</td>
                  <td className="py-1.5 text-right text-gray-300">€{p.pricePerShare.toFixed(2)}</td>
                  <td className="py-1.5 text-right text-gray-300">€{p.amountEur.toFixed(2)}</td>
                  <td className="py-1.5 text-right text-gray-300">€{p.operationCost.toFixed(2)}</td>
                  <td className="py-1.5 text-gray-500 max-w-xs truncate">{p.notes ?? "—"}</td>
                  <td className="py-1.5 text-right">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        onClick={() => setEditing(p)}
                        className="text-indigo-400 hover:text-indigo-300 transition-colors text-xs"
                      >
                        Editar
                      </button>
                      <button
                        onClick={() => handleDelete(p.id)}
                        disabled={deleting === p.id}
                        className="text-gray-600 hover:text-red-400 transition-colors disabled:opacity-50 text-xs"
                      >
                        {deleting === p.id ? "..." : "✕"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {editing && (
          <PositionForm
            position={editing}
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
