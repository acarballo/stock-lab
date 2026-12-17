import { useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DividendMonthlyWindowPoint } from "../lib/dividends";
import { formatMonthLong, formatMonthShort } from "../lib/format";

interface DividendMonthlyChartProps {
  data: DividendMonthlyWindowPoint[];
  offset: number;
  maxOffset: number;
  onOffsetChange: (offset: number) => void;
}

type ChartView = "monthly" | "quarterly";

const VIEWS: ChartView[] = ["monthly", "quarterly"];

interface ChartPoint {
  month: string;
  gross: number;
  net: number;
  taxes: number;
  grossSolid?: number;
  grossDashed?: number;
  netSolid?: number;
  netDashed?: number;
  taxesSolid?: number;
  taxesDashed?: number;
}

interface TooltipPayload {
  payload?: ChartPoint;
}

interface DividendTooltipProps {
  active?: boolean;
  payload?: TooltipPayload[];
  view: ChartView;
}

function DividendTooltip({ active, payload, view }: DividendTooltipProps) {
  if (!active || !payload?.length) return null;

  const point = payload[0]?.payload;
  if (!point) return null;

  const suffix = view === "quarterly" ? " (media 3m)" : "";

  return (
    <div className="bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs shadow-lg">
      <p className="text-gray-200 font-medium mb-1">{formatMonthLong(point.month)}</p>
      <p className="text-indigo-400">
        Bruto{suffix}: €{point.gross.toFixed(2)}
      </p>
      <p className="text-green-400">
        Neto{suffix}: €{point.net.toFixed(2)}
      </p>
      <p className="text-red-400">
        Impuestos{suffix}: €{point.taxes.toFixed(2)}
      </p>
    </div>
  );
}

export function DividendMonthlyChart({
  data,
  offset,
  maxOffset,
  onOffsetChange,
}: DividendMonthlyChartProps) {
  const [view, setView] = useState<ChartView>("monthly");
  const viewIndex = VIEWS.indexOf(view);
  const hasPayments = data.some((point) => point.payments > 0);
  const hasCurrentSegment = offset === 0 && data.length >= 2;
  const currentMonth = hasCurrentSegment ? data[data.length - 1].month : null;

  const chartData: ChartPoint[] = data.map((point, index) => {
    const isCurrent = point.month === currentMonth;
    const isPrevious = hasCurrentSegment && index === data.length - 2;
    const gross = view === "monthly" ? point.grossEur : point.grossAvg3Eur;
    const net = view === "monthly" ? point.netEur : point.netAvg3Eur;
    const taxes = view === "monthly" ? point.taxesEur : point.taxesAvg3Eur;

    return {
      month: point.month,
      gross,
      net,
      taxes,
      grossSolid: isCurrent ? undefined : gross,
      netSolid: isCurrent ? undefined : net,
      taxesSolid: isCurrent ? undefined : taxes,
      grossDashed: isPrevious || isCurrent ? gross : undefined,
      netDashed: isPrevious || isCurrent ? net : undefined,
      taxesDashed: isPrevious || isCurrent ? taxes : undefined,
    };
  });

  const rangeLabel =
    data.length > 0
      ? `${formatMonthLong(data[0].month)} – ${formatMonthLong(data[data.length - 1].month)}`
      : "";
  const viewTitle = view === "monthly" ? "Evolución mensual" : "Media trimestral (3 meses)";
  const viewDescription =
    view === "monthly" ? "Ingresos por fecha de pago" : "Media móvil de 3 meses";

  function shiftView(direction: -1 | 1) {
    const nextIndex = (viewIndex + direction + VIEWS.length) % VIEWS.length;
    setView(VIEWS[nextIndex]);
  }

  return (
    <div className="bg-gray-800 rounded-xl p-4">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-gray-300 text-sm font-medium">{viewTitle}</h3>
          <p className="text-gray-500 text-xs mt-1">
            {rangeLabel ? `${rangeLabel} · ` : ""}
            {viewDescription}
            {hasCurrentSegment && hasPayments ? " · mes actual punteado" : ""}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onOffsetChange(offset + 12)}
            disabled={offset >= maxOffset}
            className="bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white text-xs rounded-lg px-2.5 py-1 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            title="Ver 12 meses anteriores"
            aria-label="Ver 12 meses anteriores"
          >
            ←
          </button>
          {offset > 0 && (
            <button
              type="button"
              onClick={() => onOffsetChange(0)}
              className="bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white text-xs rounded-lg px-2.5 py-1 transition-colors"
              title="Volver a los últimos 12 meses"
            >
              Actual
            </button>
          )}
          <button
            type="button"
            onClick={() => onOffsetChange(offset - 12)}
            disabled={offset === 0}
            className="bg-gray-700 hover:bg-gray-600 text-gray-300 hover:text-white text-xs rounded-lg px-2.5 py-1 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            title="Ver 12 meses siguientes"
            aria-label="Ver 12 meses siguientes"
          >
            →
          </button>
        </div>
      </div>

      <div className="relative">
        <button
          type="button"
          onClick={() => shiftView(-1)}
          className="absolute left-0 top-1/2 -translate-y-1/2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-gray-700 text-gray-300 hover:bg-gray-600 hover:text-white text-lg leading-none transition-colors"
          title="Gráfico anterior"
          aria-label="Gráfico anterior"
        >
          ‹
        </button>

        <div className="px-8">
          {!hasPayments ? (
            <p className="text-gray-400 text-sm py-12 text-center">
              Sin dividendos cobrados en este periodo.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                <XAxis
                  dataKey="month"
                  tickFormatter={(value) => formatMonthShort(String(value))}
                  tick={{ fill: "#9ca3af", fontSize: 11 }}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fill: "#9ca3af", fontSize: 11 }}
                  tickLine={false}
                  width={60}
                  domain={[0, "auto"]}
                  tickFormatter={(value) => `€${Number(value).toFixed(0)}`}
                />
                <Tooltip content={<DividendTooltip view={view} />} />
                <Legend
                  wrapperStyle={{ fontSize: 12 }}
                  formatter={(value) => <span className="text-gray-300">{value}</span>}
                />
                <Line
                  type="monotone"
                  dataKey="grossSolid"
                  name="Bruto"
                  stroke="#6366f1"
                  strokeWidth={2}
                  dot={{ r: 2, strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="netSolid"
                  name="Neto"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 2, strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="taxesSolid"
                  name="Impuestos"
                  stroke="#ef4444"
                  strokeWidth={2}
                  dot={{ r: 2, strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="grossDashed"
                  name="Bruto"
                  legendType="none"
                  stroke="#6366f1"
                  strokeWidth={2}
                  strokeDasharray="2 4"
                  dot={{ r: 2, strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="netDashed"
                  name="Neto"
                  legendType="none"
                  stroke="#10b981"
                  strokeWidth={2}
                  strokeDasharray="2 4"
                  dot={{ r: 2, strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
                <Line
                  type="monotone"
                  dataKey="taxesDashed"
                  name="Impuestos"
                  legendType="none"
                  stroke="#ef4444"
                  strokeWidth={2}
                  strokeDasharray="2 4"
                  dot={{ r: 2, strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>

        <button
          type="button"
          onClick={() => shiftView(1)}
          className="absolute right-0 top-1/2 -translate-y-1/2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-gray-700 text-gray-300 hover:bg-gray-600 hover:text-white text-lg leading-none transition-colors"
          title="Gráfico siguiente"
          aria-label="Gráfico siguiente"
        >
          ›
        </button>
      </div>

      <div className="flex items-center justify-center gap-2 mt-2">
        <span className="text-gray-500 text-xs">
          {viewIndex + 1} / {VIEWS.length}
        </span>
        {VIEWS.map((item, index) => (
          <button
            key={item}
            type="button"
            onClick={() => setView(item)}
            className={`h-2 w-2 rounded-full transition-colors ${
              index === viewIndex ? "bg-indigo-400" : "bg-gray-600 hover:bg-gray-500"
            }`}
            aria-label={item === "monthly" ? "Ver evolución mensual" : "Ver media trimestral"}
            aria-current={index === viewIndex ? "true" : undefined}
          />
        ))}
      </div>
    </div>
  );
}
