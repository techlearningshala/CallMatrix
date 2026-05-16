interface Props { text: string; }

const MAP: Record<string, { bg: string; color: string }> = {
  connected:    { bg: "rgba(22,163,74,0.09)",   color: "#16A34A" },
  inbound:      { bg: "rgba(37,99,235,0.09)",    color: "#2563EB" },
  outbound:     { bg: "rgba(217,119,6,0.09)",    color: "#D97706" },
  missed:       { bg: "rgba(220,38,38,0.09)",    color: "#DC2626" },
  not_answered: { bg: "rgba(220,38,38,0.09)",    color: "#DC2626" },
  other:        { bg: "rgba(160,160,160,0.09)",  color: "var(--muted)" },
  active:       { bg: "rgba(22,163,74,0.09)",    color: "#16A34A" },
  inactive:     { bg: "rgba(160,160,160,0.09)",  color: "var(--faint)" },
};

export default function Badge({ text }: Props) {
  const key = text?.toLowerCase().replace(/\s+/g, "_") ?? "";
  const s = MAP[key] ?? { bg: "rgba(160,160,160,0.09)", color: "var(--muted)" };
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      fontSize: 11.5, fontWeight: 600,
      padding: "3px 9px", borderRadius: 20,
      background: s.bg, color: s.color, whiteSpace: "nowrap",
    }}>
      <span style={{ width: 5, height: 5, borderRadius: "50%", background: s.color, flexShrink: 0 }} />
      {text?.charAt(0).toUpperCase() + text?.slice(1)}
    </span>
  );
}
