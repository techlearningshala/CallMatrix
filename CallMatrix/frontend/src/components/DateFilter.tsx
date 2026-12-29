import { X } from "lucide-react";
import type { Preset } from "../lib/useDateRange";

interface Props {
  preset: Preset;
  fromDate: string;
  toDate: string;
  onPreset: (p: Preset) => void;
  onFromDate: (d: string) => void;
  onToDate: (d: string) => void;
}

const PRESETS: { key: Preset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "7d",    label: "7d" },
  { key: "30d",   label: "30d" },
];

export default function DateFilter({ preset, fromDate, toDate, onPreset, onFromDate, onToDate }: Props) {
  return (
    <div className="flex items-center gap-2">
      {/* Preset pills */}
      <div className="flex gap-1">
        {PRESETS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => onPreset(key)}
            style={preset === key
              ? { color: "#FF6B9D", background: "rgba(255,107,157,0.10)", fontWeight: 600 }
              : {}}
            className={`px-3 py-1.5 text-xs rounded-lg transition-all duration-150 ${
              preset === key ? "" : "text-muted hover:bg-hover hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Custom date range */}
      <div className="flex items-center gap-1.5 border border-line rounded-lg bg-white px-3 py-1.5">
        <input
          type="date"
          value={fromDate}
          onChange={e => { onPreset("custom"); onFromDate(e.target.value); }}
          className="text-xs text-ink bg-transparent focus:outline-none w-28 cursor-pointer"
        />
        <span className="text-faint text-xs">–</span>
        <input
          type="date"
          value={toDate}
          onChange={e => { onPreset("custom"); onToDate(e.target.value); }}
          className="text-xs text-ink bg-transparent focus:outline-none w-28 cursor-pointer"
        />
        {preset === "custom" && (
          <button
            onClick={() => onPreset("today")}
            className="ml-1 text-faint hover:text-muted transition-colors"
          >
            <X size={11} />
          </button>
        )}
      </div>
    </div>
  );
}
