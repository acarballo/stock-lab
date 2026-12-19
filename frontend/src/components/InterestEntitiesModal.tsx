import { useState } from "react";
import { apiClient, getApiErrorMessage } from "../lib/api";
import type { InterestEntity } from "../lib/api";

interface Props {
  entities: InterestEntity[];
  onChange: (entities: InterestEntity[]) => void;
  onClose: () => void;
}

function sortEntities(entities: InterestEntity[]): InterestEntity[] {
  return [...entities].sort((a, b) => a.name.localeCompare(b.name));
}

export function InterestEntitiesModal({ entities, onChange, onClose }: Props) {
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");

  async function handleAdd() {
    const name = newName.trim();
    if (!name) {
      setError("Introduce un nombre para la entidad");
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const created = await apiClient.addInterestEntity({ name });
      onChange(sortEntities([...entities, created]));
      setNewName("");
    } catch (err) {
      setError(getApiErrorMessage(err, "Error al crear la entidad"));
    } finally {
      setSaving(false);
    }
  }

  async function handleRename(id: number) {
    const name = editName.trim();
    if (!name) {
      setError("Introduce un nombre para la entidad");
      return;
    }

    setError(null);
    setSaving(true);
    try {
      const updated = await apiClient.updateInterestEntity(id, { name });
      onChange(sortEntities(entities.map((entity) => (entity.id === id ? updated : entity))));
      setEditingId(null);
      setEditName("");
    } catch (err) {
      setError(getApiErrorMessage(err, "Error al renombrar la entidad"));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(entity: InterestEntity) {
    if (!confirm(`¿Eliminar la entidad ${entity.name}?`)) return;

    setError(null);
    setSaving(true);
    try {
      await apiClient.deleteInterestEntity(entity.id);
      onChange(entities.filter((item) => item.id !== entity.id));
    } catch (err) {
      setError(getApiErrorMessage(err, "Error al eliminar la entidad"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 rounded-2xl border border-gray-700 w-full max-w-lg">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-700">
          <h2 className="text-white font-bold text-lg">Entidades</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors text-xl"
          >
            ✕
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Nueva entidad (ej. Trade Republic)"
              className="w-full bg-gray-700 text-white text-sm rounded-lg px-3 py-2 outline-none border border-gray-600 focus:border-indigo-500 transition-colors"
            />
            <button
              type="button"
              onClick={handleAdd}
              disabled={saving}
              className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium px-3 py-2 rounded-lg transition-colors disabled:opacity-50 shrink-0"
            >
              Añadir
            </button>
          </div>

          {error && (
            <div className="bg-red-900/40 border border-red-700 text-red-400 text-sm rounded-lg px-4 py-2">
              {error}
            </div>
          )}

          <div className="space-y-2">
            {entities.length === 0 ? (
              <p className="text-gray-400 text-sm">Todavía no hay entidades.</p>
            ) : (
              entities.map((entity) => (
                <div
                  key={entity.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-gray-800 px-3 py-2"
                >
                  {editingId === entity.id ? (
                    <>
                      <input
                        type="text"
                        value={editName}
                        onChange={(event) => setEditName(event.target.value)}
                        className="w-full bg-gray-700 text-white text-sm rounded-lg px-3 py-1.5 outline-none border border-gray-600 focus:border-indigo-500 transition-colors"
                      />
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleRename(entity.id)}
                          disabled={saving}
                          className="text-indigo-400 hover:text-indigo-300 text-xs disabled:opacity-50"
                        >
                          Guardar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditName("");
                          }}
                          className="text-gray-400 hover:text-white text-xs"
                        >
                          Cancelar
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="text-gray-200 text-sm">{entity.name}</span>
                      <div className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(entity.id);
                            setEditName(entity.name);
                            setError(null);
                          }}
                          className="text-indigo-400 hover:text-indigo-300 text-xs transition-colors"
                        >
                          Renombrar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(entity)}
                          disabled={saving}
                          className="text-gray-600 hover:text-red-400 text-xs transition-colors disabled:opacity-50"
                        >
                          Eliminar
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="bg-gray-700 hover:bg-gray-600 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
