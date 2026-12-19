import { useState } from "react";
import { apiClient, getApiErrorMessage } from "../lib/api";
import type { BankInterest, InterestEntity } from "../lib/api";

interface Props {
  interest?: BankInterest | null;
  entities: InterestEntity[];
  onEntityCreated: (entity: InterestEntity) => void;
  onSuccess: () => void;
  onCancel: () => void;
}

const today = new Date().toISOString().split("T")[0];

function buildInitialForm(interest?: BankInterest | null, entities: InterestEntity[] = []) {
  if (!interest) {
    return {
      entityId: entities[0] ? String(entities[0].id) : "",
      accrualDate: today,
      paymentDate: today,
      grossAmountEur: "",
      withheldEur: "",
      netAmountEur: "",
      notes: "",
    };
  }

  return {
    entityId: String(interest.entityId),
    accrualDate: interest.accrualDate.slice(0, 10),
    paymentDate: interest.paymentDate.slice(0, 10),
    grossAmountEur: String(interest.grossAmountEur),
    withheldEur: String(interest.withheldEur),
    netAmountEur: String(interest.netAmountEur),
    notes: interest.notes ?? "",
  };
}

export function BankInterestForm({
  interest,
  entities,
  onEntityCreated,
  onSuccess,
  onCancel,
}: Props) {
  const [form, setForm] = useState(() => buildInitialForm(interest, entities));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingEntity, setAddingEntity] = useState(false);
  const [newEntityName, setNewEntityName] = useState("");
  const [entityError, setEntityError] = useState<string | null>(null);
  const [savingEntity, setSavingEntity] = useState(false);

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
  ) {
    const { name, value } = e.target;
    setForm((prev) => {
      const updated = { ...prev, [name]: value };

      if (name === "grossAmountEur" || name === "withheldEur") {
        const grossValue = name === "grossAmountEur" ? value : updated.grossAmountEur;
        const withheldValue = name === "withheldEur" ? value : updated.withheldEur;
        if (grossValue !== "" && withheldValue !== "") {
          const gross = Number(grossValue);
          const withheld = Number(withheldValue);
          if (Number.isFinite(gross) && Number.isFinite(withheld)) {
            updated.netAmountEur = (gross - withheld).toFixed(2);
          }
        }
      }

      return updated;
    });
  }

  async function handleAddEntity() {
    const name = newEntityName.trim();
    if (!name) {
      setEntityError("Introduce un nombre para la entidad");
      return;
    }

    setEntityError(null);
    setSavingEntity(true);
    try {
      const created = await apiClient.addInterestEntity({ name });
      onEntityCreated(created);
      setForm((prev) => ({ ...prev, entityId: String(created.id) }));
      setNewEntityName("");
      setAddingEntity(false);
    } catch (err) {
      setEntityError(getApiErrorMessage(err, "Error al crear la entidad"));
    } finally {
      setSavingEntity(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const payload = {
        entityId: Number(form.entityId),
        accrualDate: form.accrualDate,
        paymentDate: form.paymentDate,
        grossAmountEur: Number(form.grossAmountEur),
        withheldEur: Number(form.withheldEur),
        netAmountEur: Number(form.netAmountEur),
        notes: form.notes.trim() || undefined,
      };

      if (interest) {
        await apiClient.updateBankInterest(interest.id, payload);
      } else {
        await apiClient.addBankInterest(payload);
      }
      onSuccess();
    } catch (err) {
      setError(
        getApiErrorMessage(
          err,
          interest ? "Error al guardar el interés" : "Error al registrar el interés",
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
      <div className="bg-gray-900 rounded-2xl border border-gray-700 w-full max-w-xl my-4">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
          <h2 className="text-white font-bold text-lg">
            {interest ? "Editar interés" : "Registrar interés"}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="text-gray-400 hover:text-white transition-colors text-xl"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label className={labelClass}>Entidad</label>
              <button
                type="button"
                onClick={() => setAddingEntity((open) => !open)}
                className="text-indigo-400 hover:text-indigo-300 text-xs transition-colors"
              >
                {addingEntity ? "Cancelar" : "+ Nueva entidad"}
              </button>
            </div>
            <select
              name="entityId"
              value={form.entityId}
              onChange={handleChange}
              required
              className={inputClass}
            >
              <option value="">Seleccionar...</option>
              {form.entityId && !entities.some((entity) => String(entity.id) === form.entityId) && (
                <option value={form.entityId}>Entidad #{form.entityId}</option>
              )}
              {entities.map((entity) => (
                <option key={entity.id} value={entity.id}>
                  {entity.name}
                </option>
              ))}
            </select>

            {addingEntity && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={newEntityName}
                  onChange={(event) => setNewEntityName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      handleAddEntity();
                    }
                  }}
                  placeholder="Nombre de la entidad"
                  className={inputClass}
                />
                <button
                  type="button"
                  onClick={handleAddEntity}
                  disabled={savingEntity}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium px-3 py-2 rounded-lg transition-colors disabled:opacity-50 shrink-0"
                >
                  {savingEntity ? "..." : "Añadir"}
                </button>
              </div>
            )}
            {entityError && <p className="text-red-400 text-xs">{entityError}</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className={labelClass}>Fecha devengo</label>
              <input
                type="date"
                name="accrualDate"
                value={form.accrualDate}
                onChange={handleChange}
                required
                className={inputClass}
              />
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
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className={labelClass}>Bruto €</label>
              <input
                type="number"
                name="grossAmountEur"
                value={form.grossAmountEur}
                onChange={handleChange}
                placeholder="0.00"
                step="0.01"
                min="0"
                required
                className={inputClass}
              />
            </div>
            <div className="space-y-1">
              <label className={labelClass}>IRPF retenido €</label>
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
              <label className={labelClass}>Neto €</label>
              <input
                type="number"
                name="netAmountEur"
                value={form.netAmountEur}
                onChange={handleChange}
                placeholder="0.00"
                step="0.01"
                min="0"
                required
                className={inputClass}
              />
            </div>
          </div>
          <p className="text-gray-500 text-xs -mt-2">
            El neto se calcula automáticamente como bruto − IRPF, pero puedes modificarlo.
          </p>

          <div className="space-y-1">
            <label className={labelClass}>Notas (opcional)</label>
            <textarea
              name="notes"
              value={form.notes}
              onChange={handleChange}
              rows={2}
              maxLength={500}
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
              {loading ? "Guardando..." : interest ? "Guardar cambios" : "Registrar interés"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
