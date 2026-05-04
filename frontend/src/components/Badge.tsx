const map: Record<string, { color: string; bg: string }> = {
  connected: { color: "#10B981", bg: "rgba(16,185,129,0.10)" },
  missed:    { color: "#EF4444", bg: "rgba(239,68,68,0.10)" },
  rejected:  { color: "#F59E0B", bg: "rgba(245,158,11,0.10)" },
  other:     { color: "#9CA3AF", bg: "rgba(156,163,175,0.10)" },
  outbound:  { color: "#FF6B9D", bg: "rgba(255,107,157,0.10)" },
  inbound:   { color: "#6B7280", bg: "rgba(107,114,128,0.10)" },
};

export default function Badge({ text }: { text: string }) {
  const t = map[text?.toLowerCase()] ?? map.other;
  return (
    <span
      style={{ color: t.color, background: t.bg }}
      className="inline-block px-2 py-0.5 rounded text-xs font-medium"
    >
      {text}
    </span>
  );
}
