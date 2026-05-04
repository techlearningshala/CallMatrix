interface Props {
  label: string;
  value: string | number;
  sub?: string;
  // Legacy props — accepted but not rendered (icons removed per design spec)
  icon?: React.ElementType;
  iconColor?: string;
}

export default function StatCard({ label, value, sub }: Props) {
  return (
    <div className="bg-white rounded-xl border border-line p-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-muted mb-3">{label}</p>
      <p className="text-[2rem] font-bold tracking-tight leading-none text-ink">{value}</p>
      {sub && <p className="mt-2 text-xs text-faint">{sub}</p>}
    </div>
  );
}
