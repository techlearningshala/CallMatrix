import { Calendar } from "lucide-react";
import TimeFilter from "./TimeFilter";
import type { Preset, TimeWindow } from "../lib/useDateRange";
import "./DateFilter.css";

interface Props {
  preset: Preset; fromDate: string; toDate: string;
  timeWindow: TimeWindow; onTimeWindow: (window: TimeWindow) => void;
  onPreset: (p: Preset) => void; onFromDate: (d: string) => void; onToDate: (d: string) => void;
}

const PRESETS: { value: Preset; label: string }[] = [
  { value: "today",      label: "Today"     },
  { value: "yesterday",  label: "Yesterday" },
  { value: "7d",         label: "7d"        },
  { value: "30d",        label: "30d"       },
  { value: "this_month", label: "Month"     },
];

export default function DateFilter({ preset, fromDate, toDate, onPreset, onFromDate, onToDate, timeWindow, onTimeWindow }: Props) {
  return (
    <div className="date-filter">
      <div className="date-filter__presets">
        {PRESETS.map(p => {
          const active = preset === p.value;
          return (
            <button type="button" key={p.value} onClick={() => onPreset(p.value)}
              className={active ? "date-filter__preset date-filter__preset--active" : "date-filter__preset"}
              aria-pressed={active}>{p.label}</button>
          );
        })}
      </div>
      <div className="date-filter__dates">
        <Calendar size={15} aria-hidden="true" />
        <input type="date" aria-label="Start date" value={fromDate}
          onChange={e => { onFromDate(e.target.value); onPreset("custom"); }} />
        <span aria-hidden="true">–</span>
        <input type="date" aria-label="End date" value={toDate}
          onChange={e => { onToDate(e.target.value); onPreset("custom"); }} />
      </div>
      <TimeFilter value={timeWindow} onChange={onTimeWindow} />
    </div>
  );
}
