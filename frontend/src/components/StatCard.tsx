interface StatCardProps {
  label: string;
  value: string | number | null;
  sub?: string;
  positive?: boolean | null;
}

export function StatCard({ label, value, sub, positive }: StatCardProps) {
  const valueColor =
    positive === true ? "text-green-400" : positive === false ? "text-red-400" : "text-white";

  return (
    <div className="bg-gray-800 rounded-xl p-4 flex flex-col gap-1">
      <span className="text-gray-400 text-xs uppercase tracking-wide">{label}</span>
      <span className={`text-xl font-bold ${valueColor}`}>{value ?? "—"}</span>
      {sub && <span className="text-gray-500 text-xs">{sub}</span>}
    </div>
  );
}
