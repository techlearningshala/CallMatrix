interface Props {
  label: string;
  value: string | number;
  sub?: string;
  icon?: React.ElementType;
  iconColor?: string;
  color?: string;
}

export default function StatCard({ label, value, sub, icon: Icon, iconColor = "var(--accent)", color }: Props) {
  return (
    <div style={{
      background: "var(--card)", border: "1px solid var(--border)",
      borderRadius: "var(--r-lg)", padding: "20px 22px",
      boxShadow: "var(--shadow-sm)",
      transition: "box-shadow 150ms, transform 150ms",
    }}
      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow = "var(--shadow-lift)"; (e.currentTarget as HTMLElement).style.transform = "translateY(-1px)"; }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = "var(--shadow-sm)"; (e.currentTarget as HTMLElement).style.transform = ""; }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12 }}>
        <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.07em", textTransform: "uppercase", color: "var(--faint)", margin: 0 }}>{label}</p>
        {Icon && (
          <div style={{ width: 30, height: 30, borderRadius: 8, background: iconColor + "15", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Icon size={14} color={iconColor} />
          </div>
        )}
      </div>
      <p style={{ fontSize: 28, fontWeight: 800, color: color ?? "var(--ink)", letterSpacing: "-0.5px", margin: 0, lineHeight: 1 }}>{value}</p>
      {sub && <p style={{ fontSize: 12, color: "var(--muted)", margin: "6px 0 0" }}>{sub}</p>}
    </div>
  );
}
