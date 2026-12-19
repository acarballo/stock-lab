import { useEffect, useState } from "react";
import { apiClient } from "../lib/api";
import type { TaxSummary } from "../lib/api";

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

export function Tax() {
  const [summary, setSummary] = useState<TaxSummary | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .getTaxSummary(year ?? undefined)
      .then((data) => {
        if (!cancelled) setSummary(data);
      })
      .catch(() => {
        if (!cancelled) setError("Error cargando los datos de la renta");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [year]);

  function changeYear(nextYear: number) {
    setError(null);
    setLoading(true);
    setYear(nextYear);
  }

  if (loading) return <div className="p-8 text-gray-400">Cargando...</div>;
  if (error || !summary) return <div className="p-8 text-red-400">{error}</div>;

  const years = summary.availableYears.includes(summary.year)
    ? summary.availableYears
    : [summary.year, ...summary.availableYears];
  const totalOriginWithheld = summary.rows.reduce((sum, row) => sum + row.originWithheldEur, 0);
  const totalNet = summary.rows.reduce((sum, row) => sum + row.netEur, 0);

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-white text-2xl font-bold">Ayuda Renta (España)</h1>
          <p className="text-gray-400 text-sm mt-1">
            Resumen por fecha de devengo para las casillas 0027, 0029 y 0588
          </p>
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-400">
          Ejercicio
          <select
            value={summary.year}
            onChange={(event) => changeYear(Number(event.target.value))}
            className="bg-gray-800 border border-gray-700 text-white text-sm rounded-lg px-3 py-2 outline-none focus:border-indigo-500"
          >
            {years.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="rounded-xl border border-indigo-900/60 bg-indigo-950/30 p-4 text-sm text-gray-300">
        <p>
          Los dividendos se agrupan por su{" "}
          <span className="text-white">fecha de devengo (ex-date)</span> y los intereses por su{" "}
          <span className="text-white">fecha de devengo</span>, no por la fecha de pago.
        </p>
        <p className="mt-1 text-xs text-gray-400">
          Herramienta orientativa basada en los dividendos e intereses registrados. No incluye
          gastos de administración y depósito; verifica los datos con tu bróker y el borrador antes
          de presentar.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="bg-gray-800 rounded-xl p-4 space-y-3">
          <div>
            <span className="text-gray-400 text-xs uppercase tracking-wide">Casilla 0027</span>
            <h2 className="text-white font-semibold mt-1">
              Intereses de cuentas, depósitos y activos financieros
            </h2>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-gray-400 text-sm">Ingresos íntegros (bruto)</span>
            <span className="text-green-400 text-2xl font-bold">
              {formatEur(summary.box0027.grossIncomeEur)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-gray-400 text-sm">Retenciones IRPF</span>
            <span className="text-red-400 text-lg font-medium">
              {formatEur(summary.box0027.withheldEur)}
            </span>
          </div>
          <p className="text-gray-500 text-xs">
            Neto cobrado: {formatEur(summary.box0027.netEur)}. Las retenciones de 0027 y 0029 se
            trasladan a la casilla 0597.
          </p>
        </div>

        <div className="bg-gray-800 rounded-xl p-4 space-y-3">
          <div>
            <span className="text-gray-400 text-xs uppercase tracking-wide">Casilla 0029</span>
            <h2 className="text-white font-semibold mt-1">
              Dividendos y participaciones en beneficios
            </h2>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-gray-400 text-sm">Ingresos íntegros (bruto)</span>
            <span className="text-green-400 text-2xl font-bold">
              {formatEur(summary.box0029.grossIncomeEur)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-gray-400 text-sm">Retenciones España</span>
            <span className="text-red-400 text-lg font-medium">
              {formatEur(summary.box0029.destinationWithheldEur)}
            </span>
          </div>
          <p className="text-gray-500 text-xs">
            Las retenciones del campo de la 0029 se trasladan a la casilla 0597.
          </p>
        </div>

        <div className="bg-gray-800 rounded-xl p-4 space-y-3">
          <div>
            <span className="text-gray-400 text-xs uppercase tracking-wide">Casilla 0588</span>
            <h2 className="text-white font-semibold mt-1">Doble imposición internacional</h2>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-gray-400 text-sm">
              Rentas extranjeras con retención en origen
            </span>
            <span className="text-green-400 text-2xl font-bold">
              {formatEur(summary.box0588.foreignGrossEur)}
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-gray-400 text-sm">Impuesto satisfecho en el extranjero</span>
            <span className="text-red-400 text-lg font-medium">
              {formatEur(summary.box0588.foreignTaxPaidEur)}
            </span>
          </div>
          <p className="text-gray-500 text-xs">
            Incluye solo dividendos extranjeros con retención en origen. Comprueba el límite del
            convenio (habitualmente 15%) antes de presentar.
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <h2 className="text-white font-semibold">Intereses del ejercicio {summary.year}</h2>
          <p className="text-gray-400 text-xs mt-1">
            {summary.interestRows.length} intereses con fecha de devengo en {summary.year}
          </p>
        </div>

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
              </tr>
            </thead>
            <tbody>
              {summary.interestRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-400">
                    Sin intereses con fecha de devengo en {summary.year}.
                  </td>
                </tr>
              ) : (
                summary.interestRows.map((row, index) => (
                  <tr
                    key={row.id}
                    className={`border-t border-gray-700 ${index % 2 === 0 ? "bg-gray-900" : ""}`}
                  >
                    <td className="px-4 py-3 text-gray-300">{formatDate(row.accrualDate)}</td>
                    <td className="px-4 py-3 text-gray-400">{formatDate(row.paymentDate)}</td>
                    <td className="px-4 py-3 text-indigo-400 font-medium">{row.entityName}</td>
                    <td className="px-4 py-3 text-right text-gray-200">
                      {formatEur(row.grossEur)}
                    </td>
                    <td className="px-4 py-3 text-right text-red-400">
                      {formatEur(row.withheldEur)}
                    </td>
                    <td className="px-4 py-3 text-right text-green-400 font-medium">
                      {formatEur(row.netEur)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {summary.interestRows.length > 0 && (
              <tfoot>
                <tr className="border-t border-gray-700 bg-gray-800/60 text-xs font-medium">
                  <td colSpan={3} className="px-4 py-3 text-gray-400">
                    Total
                  </td>
                  <td className="px-4 py-3 text-right text-gray-200">
                    {formatEur(summary.box0027.grossIncomeEur)}
                  </td>
                  <td className="px-4 py-3 text-right text-red-400">
                    {formatEur(summary.box0027.withheldEur)}
                  </td>
                  <td className="px-4 py-3 text-right text-green-400">
                    {formatEur(summary.box0027.netEur)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <h2 className="text-white font-semibold">Dividendos del ejercicio {summary.year}</h2>
          <p className="text-gray-400 text-xs mt-1">
            {summary.rows.length} dividendos con fecha de devengo en {summary.year}
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-gray-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-800 text-gray-400 text-xs uppercase tracking-wide">
                <th className="px-4 py-3 text-left">Ex-date</th>
                <th className="px-4 py-3 text-left">Pago</th>
                <th className="px-4 py-3 text-left">Símbolo</th>
                <th className="px-4 py-3 text-left">País</th>
                <th className="px-4 py-3 text-right">Bruto €</th>
                <th className="px-4 py-3 text-right">Ret. origen €</th>
                <th className="px-4 py-3 text-right">Ret. destino €</th>
                <th className="px-4 py-3 text-right">Neto €</th>
                <th className="px-4 py-3 text-center">0588</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-gray-400">
                    Sin dividendos con fecha de devengo en {summary.year}.
                  </td>
                </tr>
              ) : (
                summary.rows.map((row, index) => (
                  <tr
                    key={row.id}
                    className={`border-t border-gray-700 ${index % 2 === 0 ? "bg-gray-900" : ""}`}
                  >
                    <td className="px-4 py-3 text-gray-300">{formatDate(row.exDate)}</td>
                    <td className="px-4 py-3 text-gray-400">{formatDate(row.paymentDate)}</td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-indigo-400">{row.symbol}</span>
                      {row.name && (
                        <div
                          className="max-w-[180px] truncate text-xs text-gray-500"
                          title={row.name}
                        >
                          {row.name}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-300">{row.country ?? "—"}</td>
                    <td className="px-4 py-3 text-right text-gray-200">
                      {formatEur(row.grossEur)}
                    </td>
                    <td className="px-4 py-3 text-right text-red-400">
                      {formatEur(row.originWithheldEur)}
                    </td>
                    <td className="px-4 py-3 text-right text-red-400">
                      {formatEur(row.destinationWithheldEur)}
                    </td>
                    <td className="px-4 py-3 text-right text-green-400 font-medium">
                      {formatEur(row.netEur)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {row.countsFor0588 ? (
                        <span className="bg-green-900/50 text-green-400 text-xs font-medium px-1.5 py-0.5 rounded">
                          Sí
                        </span>
                      ) : (
                        <span className="text-gray-600">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {summary.rows.length > 0 && (
              <tfoot>
                <tr className="border-t border-gray-700 bg-gray-800/60 text-xs font-medium">
                  <td colSpan={4} className="px-4 py-3 text-gray-400">
                    Total
                  </td>
                  <td className="px-4 py-3 text-right text-gray-200">
                    {formatEur(summary.box0029.grossIncomeEur)}
                  </td>
                  <td className="px-4 py-3 text-right text-red-400">
                    {formatEur(totalOriginWithheld)}
                  </td>
                  <td className="px-4 py-3 text-right text-red-400">
                    {formatEur(summary.box0029.destinationWithheldEur)}
                  </td>
                  <td className="px-4 py-3 text-right text-green-400">{formatEur(totalNet)}</td>
                  <td className="px-4 py-3"></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
