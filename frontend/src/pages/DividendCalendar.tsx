import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { DividendForecastEvent, DividendForecastSummary } from "../lib/api";
import { StatCard } from "../components/StatCard";
import { formatMonthLong } from "../lib/format";
import { formatPrice } from "../lib/currency";

function formatShortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function formatEur(value: number): string {
  return `€${value.toFixed(2)}`;
}

export function DividendCalendar() {
  const [summary, setSummary] = useState<DividendForecastSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getDividendForecast()
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch(() => {
        if (!cancelled) setError("Error cargando la previsión de dividendos");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <div className="p-8 text-gray-400">Cargando...</div>;
  if (error || !summary) return <div className="p-8 text-red-400">{error}</div>;

  const eventsByMonth = new Map<string, DividendForecastEvent[]>();
  for (const event of summary.events) {
    const month = event.exDate.slice(0, 7);
    const list = eventsByMonth.get(month) ?? [];
    list.push(event);
    eventsByMonth.set(month, list);
  }
  const months = [...eventsByMonth.keys()].sort();
  const generatedDate = summary.generatedAt.slice(0, 10);
  const nextEvent =
    summary.events.find((event) => event.exDate.slice(0, 10) >= generatedDate) ?? summary.events[0];

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-white text-2xl font-bold">Calendario de dividendos</h1>
        <p className="text-gray-400 text-sm mt-1">
          Previsión de los próximos 12 meses con las acciones actuales de tu cartera
        </p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          label="Bruto estimado 12m"
          value={formatEur(summary.totals.grossEur)}
          positive={summary.totals.grossEur > 0}
        />
        <StatCard
          label="Neto estimado 12m"
          value={formatEur(summary.totals.netEur)}
          positive={summary.totals.netEur > 0}
        />
        <StatCard
          label="Próximo dividendo"
          value={nextEvent ? formatShortDate(nextEvent.exDate) : "—"}
          sub={
            nextEvent
              ? `${nextEvent.symbol} · ${nextEvent.grossEur != null ? formatEur(nextEvent.grossEur) : "—"}`
              : undefined
          }
        />
        <StatCard
          label="Eventos previstos"
          value={summary.totals.events}
          sub={`${summary.totals.symbols} símbolos`}
        />
      </div>

      <div className="rounded-xl border border-indigo-900/60 bg-indigo-950/30 p-4 text-xs text-gray-400">
        La previsión usa el último dividendo por acción, la frecuencia del símbolo y las acciones
        actuales de la cartera. El neto se estima con la retención media de tus últimos cobros y la
        fecha de pago con el retraso histórico de cada símbolo. Las fechas marcadas como estimadas
        no están confirmadas; los dividendos con ex-date reciente y pago pendiente se marcan como
        pendientes.
      </div>

      {months.length === 0 ? (
        <div className="bg-gray-800 rounded-xl p-8 text-center text-gray-400 text-sm">
          Sin dividendos previstos para los próximos 12 meses.
        </div>
      ) : (
        <div className="space-y-3">
          <div>
            <h2 className="text-white font-semibold">Próximos pagos por mes</h2>
            <p className="text-gray-400 text-xs mt-1">
              Ordenados por fecha ex-date; el importe neto es una estimación
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {months.map((month) => {
              const monthEvents = eventsByMonth.get(month) ?? [];
              const gross = monthEvents.reduce((sum, event) => sum + (event.grossEur ?? 0), 0);
              const net = monthEvents.reduce((sum, event) => sum + (event.netEur ?? 0), 0);

              return (
                <div key={month} className="bg-gray-800 rounded-xl p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-white font-semibold capitalize">
                      {formatMonthLong(month)}
                    </h3>
                    <span className="text-gray-500 text-xs">
                      {monthEvents.length} {monthEvents.length === 1 ? "pago" : "pagos"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs mt-1">
                    <span className="text-gray-400">
                      Bruto <span className="text-gray-200">{formatEur(gross)}</span>
                    </span>
                    <span className="text-gray-400">
                      Neto <span className="text-green-400">{formatEur(net)}</span>
                    </span>
                  </div>

                  <ul className="mt-3 space-y-2">
                    {monthEvents.map((event) => (
                      <li
                        key={`${event.symbol}-${event.exDate}-${event.confirmed ? "c" : "e"}-${event.pendingPayment ? "p" : "n"}`}
                        className="border-t border-gray-700/60 pt-2 first:border-t-0 first:pt-0"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-indigo-400 font-bold text-sm">
                                {event.symbol}
                              </span>
                              <span className="text-gray-400 text-xs">
                                {formatShortDate(event.exDate)}
                              </span>
                              <span
                                className={`text-[10px] uppercase tracking-wide rounded px-1 py-0.5 ${
                                  event.pendingPayment
                                    ? "bg-amber-900/50 text-amber-400"
                                    : event.confirmed
                                      ? "bg-green-900/50 text-green-400"
                                      : "bg-gray-700 text-gray-400"
                                }`}
                              >
                                {event.pendingPayment
                                  ? "pendiente"
                                  : event.confirmed
                                    ? "confirmado"
                                    : "estimado"}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                              {event.shares} acc ·{" "}
                              {formatPrice(event.amountPerShare, event.currency, 4)}
                              {event.paymentDate
                                ? ` · pago est. ${formatShortDate(event.paymentDate)}`
                                : ""}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="text-gray-200 text-xs font-medium">
                              {event.grossEur != null ? formatEur(event.grossEur) : "—"}
                            </p>
                            <p className="text-green-400 text-xs">
                              {event.netEur != null ? `≈ ${formatEur(event.netEur)}` : "—"}
                            </p>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
