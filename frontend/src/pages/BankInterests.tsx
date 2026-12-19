import { useEffect, useState } from "react";
import { apiClient, getApiErrorMessage } from "../lib/api";
import type { BankInterest, InterestEntity } from "../lib/api";
import { StatCard } from "../components/StatCard";
import { BankInterestForm } from "../components/BankInterestForm";
import { InterestEntitiesModal } from "../components/InterestEntitiesModal";

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatEur(value: number): string {
  return `€${value.toFixed(2)}`;
}

export function BankInterests() {
  const [rows, setRows] = useState<BankInterest[]>([]);
  const [entities, setEntities] = useState<InterestEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<BankInterest | null>(null);
  const [showEntities, setShowEntities] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  function reload() {
    setError(null);
    setActionError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  useEffect(() => {
    let cancelled = false;
    Promise.all([apiClient.getBankInterests(), apiClient.getInterestEntities()])
      .then(([interests, entityRows]) => {
        if (cancelled) return;
        setRows(interests);
        setEntities(entityRows);
      })
      .catch(() => {
        if (!cancelled) setError("Error cargando los intereses bancarios");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  async function handleDelete(id: number) {
    if (!confirm("¿Eliminar este interés?")) return;
    setActionError(null);
    try {
      await apiClient.deleteBankInterest(id);
      reload();
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Error al eliminar el interés"));
    }
  }

  function handleEntityCreated(entity: InterestEntity) {
    setEntities((prev) =>
      [...prev.filter((item) => item.id !== entity.id), entity].sort((a, b) =>
        a.name.localeCompare(b.name),
      ),
    );
  }

  function handleEntitiesChange(nextEntities: InterestEntity[]) {
    setEntities(nextEntities);
    const nameById = new Map(nextEntities.map((entity) => [entity.id, entity.name]));
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        entityName: nameById.get(row.entityId) ?? row.entityName,
      })),
    );
  }

  if (loading) return <div className="p-8 text-gray-400">Cargando...</div>;
  if (error) return <div className="p-8 text-red-400">{error}</div>;

  const totalGross = rows.reduce((sum, row) => sum + row.grossAmountEur, 0);
  const totalWithheld = rows.reduce((sum, row) => sum + row.withheldEur, 0);
  const totalNet = rows.reduce((sum, row) => sum + row.netAmountEur, 0);

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-white text-2xl font-bold">Intereses bancarios</h1>
          <p className="text-gray-400 text-sm mt-1">
            Intereses cobrados para la casilla 0027 de la Renta
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEntities(true)}
            className="bg-gray-700 hover:bg-gray-600 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            Entidades
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setShowForm(true);
            }}
            className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            + Registrar interés
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Bruto total" value={formatEur(totalGross)} positive={totalGross > 0} />
        <StatCard
          label="IRPF retenido"
          value={formatEur(totalWithheld)}
          positive={totalWithheld > 0 ? false : null}
        />
        <StatCard label="Neto cobrado" value={formatEur(totalNet)} positive={totalNet > 0} />
        <StatCard label="Registros" value={rows.length} />
      </div>

      {actionError && (
        <div className="bg-red-900/40 border border-red-700 text-red-400 text-sm rounded-lg px-4 py-2">
          {actionError}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-gray-700">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wide">
              <th className="px-4 py-3 text-left">Devengo</th>
              <th className="px-4 py-3 text-left">Pago</th>
              <th className="px-4 py-3 text-left">Entidad</th>
              <th className="px-4 py-3 text-right">Bruto €</th>
              <th className="px-4 py-3 text-right">IRPF €</th>
              <th className="px-4 py-3 text-right">Neto €</th>
              <th className="px-4 py-3 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                  Sin intereses registrados.
                </td>
              </tr>
            ) : (
              rows.map((row, index) => (
                <tr
                  key={row.id}
                  className={`border-t border-gray-700 ${index % 2 === 0 ? "bg-gray-900" : ""}`}
                >
                  <td className="px-4 py-3 text-gray-300">{formatDate(row.accrualDate)}</td>
                  <td className="px-4 py-3 text-gray-400">{formatDate(row.paymentDate)}</td>
                  <td className="px-4 py-3">
                    <span className="font-medium text-indigo-400">{row.entityName}</span>
                  </td>
                  <td className="px-4 py-3 text-right text-gray-200">
                    {formatEur(row.grossAmountEur)}
                  </td>
                  <td className="px-4 py-3 text-right text-red-400">
                    {formatEur(row.withheldEur)}
                  </td>
                  <td className="px-4 py-3 text-right text-green-400 font-medium">
                    {formatEur(row.netAmountEur)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(row);
                          setShowForm(true);
                        }}
                        className="text-indigo-400 hover:text-indigo-300 transition-colors text-xs"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(row.id)}
                        className="text-gray-600 hover:text-red-400 transition-colors text-xs"
                      >
                        ✕
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <BankInterestForm
          interest={editing}
          entities={entities}
          onEntityCreated={handleEntityCreated}
          onSuccess={() => {
            setShowForm(false);
            setEditing(null);
            reload();
          }}
          onCancel={() => {
            setShowForm(false);
            setEditing(null);
          }}
        />
      )}

      {showEntities && (
        <InterestEntitiesModal
          entities={entities}
          onChange={handleEntitiesChange}
          onClose={() => setShowEntities(false)}
        />
      )}
    </div>
  );
}
