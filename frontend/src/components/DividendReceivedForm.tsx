import { useState, useEffect } from "react";
import { apiClient, getApiErrorMessage } from "../lib/api";
import type { DividendReceived, PositionSummary } from "../lib/api";

interface Props {
  dividend?: DividendReceived | null;
  onSuccess: () => void;
  onCancel: () => void;
}

const CURRENCIES = ["USD", "GBP", "EUR", "CAD", "AUD", "CHF"];

const initial = {
  symbol: "",
  paymentDate: new Date().toISOString().split("T")[0],
  exDate: "",
  shares: "",
  currency: "USD",
  grossPerShare: "",
  grossAmountLocal: "",
  withheldLocal: "",
  exchangeRate: "",
  withheldEur: "",
  netAmountEur: "",
  notes: "",
};

function buildInitialForm(dividend?: DividendReceived | null) {
  if (!dividend) return initial;

  return {
    symbol: dividend.symbol,
    paymentDate: dividend.paymentDate.slice(0, 10),
    exDate: dividend.exDate.slice(0, 10),
    shares: String(dividend.shares),
    currency: dividend.currency,
    grossPerShare: String(dividend.grossPerShare),
    grossAmountLocal: String(dividend.grossAmountLocal),
    withheldLocal: String(dividend.withheldLocal),
    exchangeRate: String(dividend.exchangeRate),
    withheldEur: String(dividend.withheldEur),
    netAmountEur: String(dividend.netAmountEur),
    notes: dividend.notes ?? "",
  };
}

export function DividendReceivedForm({ dividend, onSuccess, onCancel }: Props) {
  const [form, setForm] = useState(() => buildInitialForm(dividend));
  const [symbols, setSymbols] = useState<PositionSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .getPortfolio()
      .then(setSymbols)
      .catch(() => {});
  }, []);

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) {
    const { name, value } = e.target;
    setForm((prev) => {
      const updated = { ...prev, [name]: value };

      // Calcular bruto local automáticamente si tenemos shares y grossPerShare
      if (
        (name === "shares" || name === "grossPerShare") &&
        updated.shares &&
        updated.grossPerShare
      ) {
        updated.grossAmountLocal = (Number(updated.shares) * Number(updated.grossPerShare)).toFixed(
          4,
        );
      }

      return updated;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const payload = {
        symbol: form.symbol,
        paymentDate: form.paymentDate,
        exDate: form.exDate,
        shares: Number(form.shares),
        currency: form.currency,
        grossPerShare: Number(form.grossPerShare),
        grossAmountLocal: Number(form.grossAmountLocal),
        withheldLocal: Number(form.withheldLocal),
        exchangeRate: Number(form.exchangeRate),
        withheldEur: Number(form.withheldEur),
        netAmountEur: Number(form.netAmountEur),
        notes: form.notes || undefined,
      };

      if (dividend) {
        await apiClient.updateDividendReceived(dividend.id, payload);
      } else {
        await apiClient.addDividendReceived(payload);
      }
      onSuccess();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          dividend ? "Error al guardar el dividendo" : "Error al registrar el dividendo",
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
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 overflow-y-auto">
      <div className="bg-gray-900 rounded-2xl border border-gray-700 w-full max-w-2xl my-4">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
          <h2 className="text-white font-bold text-lg">
            {dividend ? "Editar dividendo cobrado" : "Registrar dividendo cobrado"}
          </h2>
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-white transition-colors text-xl"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {/* Símbolo, divisa y fechas */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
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
                {symbols
                  .filter((s) => !s.fullySold || s.symbol === form.symbol)
                  .map((s) => (
                    <option key={s.symbol} value={s.symbol}>
                      {s.symbol}
                    </option>
                  ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className={labelClass}>Divisa</label>
              <select
                name="currency"
                value={form.currency}
                onChange={handleChange}
                className={inputClass}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className={labelClass}>Fecha pago</label>
              <input
                type="date"
                name="paymentDate"
                value={form.paymentDate}
                onChange={handleChange}
                required
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label className={labelClass}>Ex-Date</label>
              <input
                type="date"
                name="exDate"
                value={form.exDate}
                onChange={handleChange}
                required
                className={inputClass}
              />
            </div>
          </div>

          {/* Divisa local */}
          <div className="bg-gray-800/50 rounded-xl p-4 space-y-3">
            <p className="text-gray-400 text-xs uppercase tracking-wide font-medium">
              Divisa local ({form.currency || "—"})
            </p>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className={labelClass}>Acciones</label>
                <input
                  type="number"
                  name="shares"
                  value={form.shares}
                  onChange={handleChange}
                  placeholder="10"
                  step="0.0001"
                  min="0"
                  required
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className={labelClass}>{form.currency}/acción</label>
                <input
                  type="number"
                  name="grossPerShare"
                  value={form.grossPerShare}
                  onChange={handleChange}
                  placeholder="0.2500"
                  step="0.000001"
                  min="0"
                  required
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className={labelClass}>Total bruto</label>
                <input
                  type="number"
                  name="grossAmountLocal"
                  value={form.grossAmountLocal}
                  onChange={handleChange}
                  placeholder="2.50"
                  step="0.0001"
                  min="0"
                  required
                  className={inputClass}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className={labelClass}>Retención origen</label>
                <input
                  type="number"
                  name="withheldLocal"
                  value={form.withheldLocal}
                  onChange={handleChange}
                  placeholder="0.375"
                  step="0.0001"
                  min="0"
                  required
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className={labelClass}>Cambio ({form.currency}/EUR)</label>
                <input
                  type="number"
                  name="exchangeRate"
                  value={form.exchangeRate}
                  onChange={handleChange}
                  placeholder="0.9234"
                  step="0.000001"
                  min="0"
                  required
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Euros */}
          <div className="bg-gray-800/50 rounded-xl p-4 space-y-3">
            <p className="text-gray-400 text-xs uppercase tracking-wide font-medium">Euros</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className={labelClass}>Retención destino €</label>
                <input
                  type="number"
                  name="withheldEur"
                  value={form.withheldEur}
                  onChange={handleChange}
                  placeholder="0.00"
                  step="0.01"
                  min="0"
                  required
                  className={inputClass}
                />
              </div>
              <div className="space-y-1">
                <label className={labelClass}>Cantidad ingresada €</label>
                <input
                  type="number"
                  name="netAmountEur"
                  value={form.netAmountEur}
                  onChange={handleChange}
                  placeholder="1.94"
                  step="0.01"
                  min="0"
                  required
                  className={inputClass}
                />
              </div>
            </div>
          </div>

          {/* Notas */}
          <div className="space-y-1">
            <label className={labelClass}>Notas (opcional)</label>
            <textarea
              name="notes"
              value={form.notes}
              onChange={handleChange}
              rows={2}
              className={`${inputClass} resize-none`}
            />
          </div>

          {error && (
            <div className="bg-red-900/40 border border-red-700 text-red-400 text-sm rounded-lg px-4 py-2">
              {error}
            </div>
          )}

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
              className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold py-2 rounded-lg transition-colors disabled:opacity-50"
            >
              {loading ? "Guardando..." : dividend ? "Guardar cambios" : "Registrar dividendo"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
