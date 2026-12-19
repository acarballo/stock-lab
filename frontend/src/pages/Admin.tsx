import { Fragment, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { StatCard } from "../components/StatCard";
import { apiClient, getApiErrorMessage } from "../lib/api";
import type {
  AdminFreshness,
  AdminIncident,
  AdminOverview,
  AdminRun,
  AdminRunDetail,
  AdminTask,
} from "../lib/api";
import { formatPrice } from "../lib/currency";
import { formatDateTime, formatDuration, formatRelativeTime, formatUptime } from "../lib/format";

const STATUS_LABELS: Record<string, string> = {
  running: "En curso",
  success: "OK",
  ok: "OK",
  partial: "Parcial",
  warn: "Aviso",
  error: "Error",
  stale: "Desactualizado",
  never: "Sin datos",
  idle: "Sin ejecuciones",
};

const TRIGGER_LABELS: Record<string, string> = {
  boot: "Arranque",
  cron: "Programada",
  manual: "Manual",
};

function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status;
}

function statusClasses(status: string): string {
  switch (status) {
    case "running":
      return "border-blue-700 bg-blue-900/40 text-blue-300";
    case "success":
    case "ok":
      return "border-green-700 bg-green-900/40 text-green-300";
    case "partial":
    case "warn":
      return "border-yellow-700 bg-yellow-900/40 text-yellow-300";
    case "error":
    case "stale":
      return "border-red-700 bg-red-900/40 text-red-300";
    default:
      return "border-gray-700 bg-gray-800 text-gray-400";
  }
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${statusClasses(
        status,
      )}`}
    >
      {statusLabel(status)}
    </span>
  );
}

function TaskCard({ task }: { task: AdminTask }) {
  const run = task.lastRun;
  const status = task.running ? "running" : (run?.status ?? "idle");

  return (
    <div className="bg-gray-800 rounded-xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-white font-semibold">{task.label}</h3>
          <p className="text-gray-500 text-xs">{task.schedule}</p>
        </div>
        <StatusBadge status={status} />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <div>
          <dt className="text-gray-500">Última ejecución</dt>
          <dd className="text-gray-300">{run ? formatRelativeTime(run.startedAt) : "—"}</dd>
        </div>
        <div>
          <dt className="text-gray-500">Duración</dt>
          <dd className="text-gray-300">{run ? formatDuration(run.durationMs) : "—"}</dd>
        </div>
        <div>
          <dt className="text-gray-500">Procesados</dt>
          <dd className="text-gray-300">{run ? run.processed : "—"}</dd>
        </div>
        <div>
          <dt className="text-gray-500">Errores</dt>
          <dd className={run?.errors ? "text-red-400" : "text-gray-300"}>
            {run ? run.errors : "—"}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-gray-500">Próxima ejecución</dt>
          <dd className="text-gray-300">{task.nextRun ? formatDateTime(task.nextRun) : "—"}</dd>
        </div>
      </dl>

      {run?.message && (
        <p className={`text-xs ${run.status === "error" ? "text-red-400" : "text-gray-400"}`}>
          {run.message}
        </p>
      )}
    </div>
  );
}

function FreshnessTable({
  freshness,
  onlyStale,
  onToggleStale,
}: {
  freshness: AdminFreshness;
  onlyStale: boolean;
  onToggleStale: (value: boolean) => void;
}) {
  const navigate = useNavigate();
  const rows = onlyStale ? freshness.rows.filter((row) => row.status !== "ok") : freshness.rows;

  return (
    <section className="bg-gray-800 rounded-xl p-4 space-y-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-white font-semibold">Frescura de datos</h2>
          <p className="text-gray-500 text-xs">
            Cotización stale &gt; {freshness.thresholds.quoteStaleDays} días · perfil stale &gt;{" "}
            {freshness.thresholds.profileStaleDays} días
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full border border-green-700 bg-green-900/30 px-2 py-0.5 text-green-300">
            OK {freshness.summary.ok}
          </span>
          <span className="rounded-full border border-red-700 bg-red-900/30 px-2 py-0.5 text-red-300">
            Stale {freshness.summary.stale}
          </span>
          <span className="rounded-full border border-gray-700 bg-gray-900 px-2 py-0.5 text-gray-400">
            Sin datos {freshness.summary.never}
          </span>
          <label className="ml-1 flex cursor-pointer items-center gap-2 text-gray-400">
            <input
              type="checkbox"
              checked={onlyStale}
              onChange={(event) => onToggleStale(event.target.checked)}
              className="accent-indigo-500"
            />
            Solo incidencias
          </label>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide text-gray-500">
              <th className="px-3 py-2 text-left">Símbolo</th>
              <th className="px-3 py-2 text-left">Empresa</th>
              <th className="px-3 py-2 text-right">Última cotización</th>
              <th className="px-3 py-2 text-right">Cierre</th>
              <th className="px-3 py-2 text-right">Último dividendo</th>
              <th className="px-3 py-2 text-right">Perfil</th>
              <th className="px-3 py-2 text-right">Estado</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.symbol}
                onClick={() => navigate(`/symbol/${row.symbol}`)}
                className="cursor-pointer border-t border-gray-700/60 hover:bg-gray-700/40"
              >
                <td className="px-3 py-2 font-bold text-indigo-400">{row.symbol}</td>
                <td className="px-3 py-2 text-gray-300">{row.name ?? "—"}</td>
                <td
                  className="px-3 py-2 text-right text-gray-300"
                  title={row.lastQuoteDate ? formatDateTime(row.lastQuoteDate) : undefined}
                >
                  {formatRelativeTime(row.lastQuoteDate)}
                </td>
                <td className="px-3 py-2 text-right text-gray-300">
                  {formatPrice(row.lastQuoteClose, row.currency)}
                </td>
                <td
                  className="px-3 py-2 text-right text-gray-300"
                  title={
                    row.lastDividendExDate ? formatDateTime(row.lastDividendExDate) : undefined
                  }
                >
                  {row.lastDividendExDate
                    ? formatRelativeTime(row.lastDividendExDate)
                    : "Sin dividendos"}
                </td>
                <td
                  className="px-3 py-2 text-right text-gray-300"
                  title={row.profileUpdatedAt ? formatDateTime(row.profileUpdatedAt) : undefined}
                >
                  {formatRelativeTime(row.profileUpdatedAt)}
                </td>
                <td className="px-3 py-2 text-right">
                  <StatusBadge status={row.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length === 0 && (
        <p className="text-sm text-gray-400">
          {onlyStale ? "No hay datos desactualizados." : "No hay símbolos activos."}
        </p>
      )}
    </section>
  );
}

function IncidentList({
  incidents,
  taskLabels,
  taskFilter,
  onTaskFilter,
}: {
  incidents: AdminIncident[];
  taskLabels: Record<string, string>;
  taskFilter: string;
  onTaskFilter: (value: string) => void;
}) {
  const filtered =
    taskFilter === "all" ? incidents : incidents.filter((incident) => incident.task === taskFilter);

  return (
    <section className="bg-gray-800 rounded-xl p-4 space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-white font-semibold">Incidencias</h2>
        <select
          value={taskFilter}
          onChange={(event) => onTaskFilter(event.target.value)}
          className="bg-gray-700 text-sm text-white rounded-lg border border-gray-600 px-3 py-1.5 outline-none focus:border-indigo-500"
        >
          <option value="all">Todas las tareas</option>
          {Object.entries(taskLabels).map(([name, label]) => (
            <option key={name} value={name}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="text-sm text-gray-400">Sin incidencias registradas.</p>
      ) : (
        <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
          {filtered.map((incident) => (
            <div
              key={incident.id}
              className="rounded-lg border border-gray-700/60 bg-gray-900/60 px-3 py-2"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={incident.level} />
                <span className="text-gray-400">{taskLabels[incident.task] ?? incident.task}</span>
                {incident.symbol && (
                  <span className="font-bold text-indigo-400">{incident.symbol}</span>
                )}
                {incident.runId != null && (
                  <span className="rounded bg-gray-700 px-1.5 py-0.5 text-gray-400">
                    Ejecución #{incident.runId}
                  </span>
                )}
                <span className="ml-auto text-gray-500" title={formatDateTime(incident.createdAt)}>
                  {formatRelativeTime(incident.createdAt)}
                </span>
              </div>
              <p className="mt-1 break-words text-xs text-gray-300">{incident.message}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function RunDetail({ runId }: { runId: number }) {
  const [detail, setDetail] = useState<AdminRunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    apiClient
      .getAdminRunDetail(runId)
      .then((data) => {
        if (!cancelled) setDetail(data);
      })
      .catch(() => {
        if (!cancelled) setError("No se pudo cargar el detalle de la ejecución");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [runId]);

  if (loading) {
    return <p className="px-3 py-2 text-xs text-gray-400">Cargando detalle...</p>;
  }

  if (error) {
    return <p className="px-3 py-2 text-xs text-red-400">{error}</p>;
  }

  if (!detail) return null;

  return (
    <div className="space-y-2 border-l-2 border-indigo-700/60 px-3 py-2">
      {detail.run.message && (
        <div>
          <p className="text-xs uppercase tracking-wide text-gray-500">Mensaje</p>
          <pre className="mt-1 whitespace-pre-wrap break-words rounded bg-gray-900/70 p-2 text-xs text-red-300">
            {detail.run.message}
          </pre>
        </div>
      )}

      {detail.incidents.length === 0 ? (
        <p className="text-xs text-gray-400">Sin incidencias asociadas a esta ejecución.</p>
      ) : (
        <div className="space-y-2">
          <p className="text-xs uppercase tracking-wide text-gray-500">
            Incidencias ({detail.incidents.length})
          </p>
          {detail.incidents.map((incident) => (
            <div
              key={incident.id}
              className="rounded border border-gray-700/60 bg-gray-900/50 px-2 py-1.5"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={incident.level} />
                {incident.symbol && (
                  <span className="font-bold text-indigo-400">{incident.symbol}</span>
                )}
                <span className="ml-auto text-gray-500" title={formatDateTime(incident.createdAt)}>
                  {formatRelativeTime(incident.createdAt)}
                </span>
              </div>
              <p className="mt-1 break-words text-xs text-gray-300">{incident.message}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function RunsTable({ runs, taskLabels }: { runs: AdminRun[]; taskLabels: Record<string, string> }) {
  const [expandedRunId, setExpandedRunId] = useState<number | null>(null);

  function toggleRun(id: number) {
    setExpandedRunId((current) => (current === id ? null : id));
  }

  return (
    <section className="bg-gray-800 rounded-xl p-4 space-y-3">
      <h2 className="text-white font-semibold">Últimas ejecuciones</h2>

      {runs.length === 0 ? (
        <p className="text-sm text-gray-400">Todavía no hay ejecuciones registradas.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="uppercase tracking-wide text-gray-500">
                <th className="px-2 py-2 text-left"></th>
                <th className="px-2 py-2 text-left">Tarea</th>
                <th className="px-2 py-2 text-left">Estado</th>
                <th className="px-2 py-2 text-left">Inicio</th>
                <th className="px-2 py-2 text-right">Duración</th>
                <th className="px-2 py-2 text-right">Procesados</th>
                <th className="px-2 py-2 text-right">Errores</th>
                <th className="px-2 py-2 text-left">Disparo</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <Fragment key={run.id}>
                  <tr
                    onClick={() => toggleRun(run.id)}
                    className="cursor-pointer border-t border-gray-700/60 hover:bg-gray-700/40"
                  >
                    <td className="px-2 py-2 text-gray-500">
                      {expandedRunId === run.id ? "▼" : "▶"}
                    </td>
                    <td className="px-2 py-2 text-gray-300">{taskLabels[run.task] ?? run.task}</td>
                    <td className="px-2 py-2">
                      <StatusBadge status={run.status} />
                    </td>
                    <td className="px-2 py-2 text-gray-300" title={formatDateTime(run.startedAt)}>
                      {formatRelativeTime(run.startedAt)}
                    </td>
                    <td className="px-2 py-2 text-right text-gray-300">
                      {formatDuration(run.durationMs)}
                    </td>
                    <td className="px-2 py-2 text-right text-gray-300">{run.processed}</td>
                    <td
                      className={`px-2 py-2 text-right ${
                        run.errors > 0 ? "text-red-400" : "text-gray-300"
                      }`}
                    >
                      {run.errors}
                    </td>
                    <td className="px-2 py-2 text-gray-400">
                      {TRIGGER_LABELS[run.trigger] ?? run.trigger}
                    </td>
                  </tr>

                  {expandedRunId === run.id && (
                    <tr className="border-t border-gray-700/40 bg-gray-800/40">
                      <td colSpan={8} className="p-0">
                        <RunDetail key={run.id} runId={run.id} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function Admin() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [freshness, setFreshness] = useState<AdminFreshness | null>(null);
  const [runs, setRuns] = useState<AdminRun[]>([]);
  const [incidents, setIncidents] = useState<AdminIncident[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [onlyStale, setOnlyStale] = useState(false);
  const [incidentTask, setIncidentTask] = useState("all");
  const [togglingImports, setTogglingImports] = useState(false);
  const [importActionError, setImportActionError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      apiClient.getAdminOverview(),
      apiClient.getAdminFreshness({ limit: 500 }),
      apiClient.getAdminRuns({ limit: 20 }),
      apiClient.getAdminIncidents({ limit: 100 }),
    ])
      .then(([overviewData, freshnessData, runsData, incidentsData]) => {
        if (cancelled) return;
        setOverview(overviewData);
        setFreshness(freshnessData);
        setRuns(runsData);
        setIncidents(incidentsData);
        setLastUpdated(new Date());
        setError(null);
      })
      .catch(() => {
        if (!cancelled) setError("No se pudo cargar la administración");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    const id = setInterval(() => setReloadKey((key) => key + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  function reload() {
    setError(null);
    setImportActionError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  async function handleToggleImports() {
    if (!overview) return;

    const nextEnabled = !overview.imports.enabled;
    if (
      !nextEnabled &&
      !confirm(
        "Las tareas programadas dejarán de importar datos. Las tareas en curso pueden terminar. ¿Pausar importaciones?",
      )
    ) {
      return;
    }

    setImportActionError(null);
    setTogglingImports(true);
    try {
      const imports = await apiClient.updateAdminImports(nextEnabled);
      setOverview((prev) => (prev ? { ...prev, imports } : prev));
    } catch (err) {
      setImportActionError(
        getApiErrorMessage(err, "No se pudo cambiar el estado de las importaciones"),
      );
    } finally {
      setTogglingImports(false);
    }
  }

  if (loading && !overview) {
    return <div className="p-8 text-gray-400">Cargando administración...</div>;
  }

  if (error && !overview) {
    return (
      <div className="p-8 space-y-3">
        <p className="text-red-400">{error}</p>
        <button
          onClick={reload}
          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm text-white transition-colors hover:bg-indigo-500"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (!overview || !freshness) {
    return <div className="p-8 text-gray-400">Sin datos de administración.</div>;
  }

  const taskLabels = Object.fromEntries(overview.tasks.map((task) => [task.name, task.label]));
  const runningTasks = overview.tasks.filter((task) => task.running);

  return (
    <div className="p-6 space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-white text-2xl font-bold">Administración</h1>
          <p className="text-gray-400 text-sm">
            Estado de los procesos, frescura de datos e incidencias
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-gray-500">
          {lastUpdated && <span>Actualizado {formatRelativeTime(lastUpdated)}</span>}
          <button
            onClick={reload}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-white transition-colors hover:bg-indigo-500"
          >
            Actualizar
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-700 bg-red-900/30 px-4 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      <section
        className={`rounded-xl border p-4 ${
          overview.imports.enabled
            ? "border-gray-700 bg-gray-800"
            : "border-amber-700/70 bg-amber-950/20"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-white font-semibold">Importaciones automáticas</h2>
              <span
                className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                  overview.imports.enabled
                    ? "border-green-700 bg-green-900/40 text-green-300"
                    : "border-amber-700 bg-amber-900/40 text-amber-300"
                }`}
              >
                {overview.imports.enabled ? "Activas" : "Pausadas"}
              </span>
            </div>
            <p className="text-gray-400 text-xs">
              {overview.imports.enabled
                ? "Las tareas programadas y los backfills pueden escribir datos."
                : `Las importaciones están pausadas${
                    overview.imports.pausedAt
                      ? ` desde ${formatDateTime(overview.imports.pausedAt)}`
                      : ""
                  }. Las tareas programadas y los backfills no escribirán datos.`}
            </p>
            <p className="text-gray-500 text-xs">
              Usa la pausa antes de restaurar un backup de la base de datos. Espera a que no haya
              tareas en curso antes de restaurar.
            </p>
            {runningTasks.length > 0 && (
              <p className="text-amber-400 text-xs">
                Hay {runningTasks.length} tarea{runningTasks.length === 1 ? "" : "s"} en curso:{" "}
                {runningTasks.map((task) => task.label).join(", ")}. Pueden terminar aunque pauses.
              </p>
            )}
            {importActionError && <p className="text-red-400 text-xs">{importActionError}</p>}
          </div>

          <button
            type="button"
            onClick={handleToggleImports}
            disabled={togglingImports}
            className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-50 ${
              overview.imports.enabled
                ? "bg-amber-600 hover:bg-amber-500"
                : "bg-green-600 hover:bg-green-500"
            }`}
          >
            {togglingImports
              ? "Guardando..."
              : overview.imports.enabled
                ? "Pausar importaciones"
                : "Reanudar importaciones"}
          </button>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Base de datos"
          value={overview.db === "ok" ? "OK" : "Caída"}
          positive={overview.db === "ok"}
        />
        <StatCard label="Uptime" value={formatUptime(overview.uptimeSeconds)} />
        <StatCard label="Símbolos activos" value={overview.counts.symbols} />
        <StatCard label="Cotizaciones" value={overview.counts.stocks} />
        <StatCard label="Dividendos" value={overview.counts.dividends} />
        <StatCard
          label="Incidencias 24 h"
          value={overview.counts.incidents24h}
          positive={overview.counts.incidents24h === 0}
        />
      </div>

      <section className="space-y-3">
        <h2 className="text-white font-semibold">Procesos</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {overview.tasks.map((task) => (
            <TaskCard key={task.name} task={task} />
          ))}
        </div>
      </section>

      <section className="bg-gray-800 rounded-xl p-4">
        <h2 className="text-white font-semibold mb-3">Últimas cargas globales</h2>
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <p className="text-gray-500 text-xs uppercase">Cotización</p>
            <p className="text-gray-300">
              {overview.latest.quote
                ? `${overview.latest.quote.symbol} · ${formatRelativeTime(
                    overview.latest.quote.date,
                  )}`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-gray-500 text-xs uppercase">Dividendo</p>
            <p className="text-gray-300">
              {overview.latest.dividend
                ? `${overview.latest.dividend.symbol} · ${formatRelativeTime(
                    overview.latest.dividend.date,
                  )}`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-gray-500 text-xs uppercase">Perfil</p>
            <p className="text-gray-300">
              {overview.latest.profile
                ? `${overview.latest.profile.symbol} · ${formatRelativeTime(
                    overview.latest.profile.updatedAt,
                  )}`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-gray-500 text-xs uppercase">Forex</p>
            <p className="text-gray-300">
              {overview.latest.forex
                ? `${overview.latest.forex.pair} · ${formatRelativeTime(
                    overview.latest.forex.date,
                  )}`
                : "—"}
            </p>
          </div>
        </div>
      </section>

      <FreshnessTable freshness={freshness} onlyStale={onlyStale} onToggleStale={setOnlyStale} />

      <IncidentList
        incidents={incidents}
        taskLabels={taskLabels}
        taskFilter={incidentTask}
        onTaskFilter={setIncidentTask}
      />

      <RunsTable runs={runs} taskLabels={taskLabels} />
    </div>
  );
}
