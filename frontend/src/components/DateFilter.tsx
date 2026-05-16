import { Calendar } from "lucide-react";
import type { Preset } from "../lib/useDateRange";

interface Props {
  preset: Preset; fromDate: string; toDate: string;
  onPreset: (p: Preset) => void; onFromDate: (d: string) => void; onToDate: (d: string) => void;
}

const PRESETS: { value: Preset; label: string }[] = [
  { value: "today",      label: "Today"     },
  { value: "yesterday",  label: "Yesterday" },
  { value: "7d",         label: "7d"        },
  { value: "30d",        label: "30d"       },
  { value: "this_month", label: "Month"     },
];

export default function DateFilter({ preset, fromDate, toDate, onPreset, onFromDate, onToDate }: Props) {
  const inp: React.CSSProperties = {
    fontSize: 12.5, fontFamily: "inherit",
    border: "1px solid var(--border)", borderRadius: "var(--r-md)",
    padding: "6px 10px", background: "var(--card)", color: "var(--ink)",
    outline: "none", cursor: "pointer",
  };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3 }}>
        {PRESETS.map(p => {
          const active = preset === p.value;
          return (
            <button key={p.value} onClick={() => onPreset(p.value)} style={{
              padding: "5px 13px", borderRadius: 8, border: "none",
              fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
              background: active ? "var(--accent)" : "transparent",
              color: active ? "white" : "var(--muted)",
              boxShadow: active ? "0 4px 10px rgba(255,20,147,0.25)" : "none",
              transition: "all 120ms",
            }}>{p.label}</button>
          );
        })}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <Calendar size={13} color="var(--faint)" />
        <input type="date" value={fromDate}
          onChange={e => { onFromDate(e.target.value); onPreset("custom"); }}
          style={inp}
          onFocus={e => e.target.style.borderColor = "var(--accent)"}
          onBlur={e => e.target.style.borderColor = "var(--border)"} />
        <span style={{ fontSize: 12, color: "var(--faint)" }}>–</span>
        <input type="date" value={toDate}
          onChange={e => { onToDate(e.target.value); onPreset("custom"); }}
          style={inp}
          onFocus={e => e.target.style.borderColor = "var(--accent)"}
          onBlur={e => e.target.style.borderColor = "var(--border)"} />
      </div>
    </div>
  );
}
