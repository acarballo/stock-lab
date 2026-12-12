import { useState, useEffect } from "react";
import { apiClient, getApiErrorMessage } from "../lib/api";
import type { Position, SymbolSummary } from "../lib/api";

interface PositionFormProps {
  position?: Position | null;
  onSuccess: () => void;
  onCancel: () => void;
}

const initialForm = {
  symbol: "",
  type: "BUY" as "BUY" | "SELL",
  purchaseDate: "",
  shares: "",
  pricePerShare: "",
  amountEur: "",
  operationCost: "",
  notes: "",
};

function buildInitialForm(position?: Position | null) {
  if (!position) {
    return {
      ...initialForm,
      purchaseDate: new Date().toISOString().split("T")[0],
    };
  }

  return {
    symbol: position.symbol,
    type: position.type,
    purchaseDate: position.purchaseDate.slice(0, 10),
    shares: String(position.shares),
    pricePerShare: String(position.pricePerShare),
    amountEur: String(position.amountEur),
    operationCost: String(position.operationCost),
    notes: position.notes ?? "",
  };
}

export function PositionForm({ position, onSuccess, onCancel }: PositionFormProps) {
  const [form, setForm] = useState(() => buildInitialForm(position));
  const [symbols, setSymbols] = useState<SymbolSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getSymbols()
      .then(setSymbols)
      .catch(() => {});
  }, []);

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const payload = {
        symbol: form.symbol,
        type: form.type,
        purchaseDate: form.purchaseDate,
        shares: Number(form.shares),
        pricePerShare: Number(form.pricePerShare),
        amountEur: Number(form.amountEur),
        operationCost: Number(form.operationCost),
        notes: form.notes || undefined,
      };

      if (position) {
        await apiClient.updatePosition(position.id, payload);
      } else {
        await apiClient.addPosition(payload);
      }

      onSuccess();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          position ? "Error al guardar la operación" : "Error al registrar la operación",
        ),
      );
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full bg-gray-700 text-white text-sm rounded-lg px-3 py-2 outline-none border border-gray-600 focus:border-indigo-500 transition-colors";
  const labelClass = "text-gray-400 text-xs uppercase tracking-wide";

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 rounded-2xl border border-gray-700 w-full max-w-lg">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
          <h2 className="text-white font-bold text-lg">
            {position ? "Editar operación" : "Registrar operación"}
          </h2>
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-white transition-colors text-xl leading-none"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Tipo de operación */}
          <div className="grid grid-cols-2 gap-2">
            {(["BUY", "SELL"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setForm((p) => ({ ...p, type: t }))}
                className={`py-2 rounded-lg text-sm font-bold transition-colors ${
                  form.type === t
                    ? t === "BUY"
                      ? "bg-green-600 text-white"
                      : "bg-red-600 text-white"
                    : "bg-gray-700 text-gray-400 hover:bg-gray-600"
                }`}
              >
                {t === "BUY" ? "🟢 Compra" : "🔴 Venta"}
              </button>
            ))}
          </div>

          {/* Símbolo y fecha */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className={labelClass}>Símbolo</label>
              <select
                name="symbol"
                value={form.symbol}
                onChange={handleChange}
                required
                className={inputClass}
              >
                <option value="">Seleccionar...</option>
                {form.symbol && !symbols.some((s) => s.symbol === form.symbol) && (
                  <option value={form.symbol}>{form.symbol}</option>
                )}
                {symbols.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} — {s.name ?? ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className={labelClass}>Fecha</label>
              <input
                type="date"
                name="purchaseDate"
                value={form.purchaseDate}
                onChange={handleChange}
                required
                className={inputClass}
              />
            </div>
          </div>

          {/* Acciones y precio */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className={labelClass}>Nº de títulos</label>
              <input
                type="number"
                name="shares"
                value={form.shares}
                onChange={handleChange}
                placeholder="10"
                min="0.0001"
                step="0.0001"
                required
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label className={labelClass}>Precio por acción (EUR)</label>
              <input
                type="number"
                name="pricePerShare"
                value={form.pricePerShare}
                onChange={handleChange}
                placeholder="172.50"
                min="0"
                step="0.0001"
                required
                className={inputClass}
              />
            </div>
          </div>

          {/* Importe y comisión */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className={labelClass}>Importe total (EUR)</label>
              <input
                type="number"
                name="amountEur"
                value={form.amountEur}
                onChange={handleChange}
                placeholder="1590.20"
                min="0"
                step="0.01"
                required
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label className={labelClass}>Coste operación (EUR)</label>
              <input
                type="number"
                name="operationCost"
                value={form.operationCost}
                onChange={handleChange}
                placeholder="1.00"
                min="0"
                step="0.01"
                required
                className={inputClass}
              />
            </div>
          </div>

          {/* Notas */}
          <div className="space-y-1">
            <label className={labelClass}>Notas (opcional)</label>
            <textarea
              name="notes"
              value={form.notes}
              onChange={handleChange}
              placeholder="Primera compra, DCA mensual..."
              rows={2}
              className={`${inputClass} resize-none`}
            />
          </div>

          {/* Error */}
          {error && (
            <div className="bg-red-900/40 border border-red-700 text-red-400 text-sm rounded-lg px-4 py-2">
              {error}
            </div>
          )}

          {/* Botones */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 bg-gray-700 hover:bg-gray-600 text-white text-sm font-medium py-2 rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className={`flex-1 text-white text-sm font-bold py-2 rounded-lg transition-colors ${
                form.type === "BUY"
                  ? "bg-green-600 hover:bg-green-500"
                  : "bg-red-600 hover:bg-red-500"
              } disabled:opacity-50`}
            >
              {loading
                ? "Guardando..."
                : position
                  ? "Guardar cambios"
                  : form.type === "BUY"
                    ? "Registrar compra"
                    : "Registrar venta"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
