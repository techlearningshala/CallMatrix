import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Clock } from "lucide-react";
import type { TimeWindow } from "../lib/useDateRange";

const presets = [
  { label: "All day", from_time: "", to_time: "" },
  { label: "Morning", from_time: "09:00", to_time: "12:00" },
  { label: "Afternoon", from_time: "12:00", to_time: "17:00" },
  { label: "Evening", from_time: "17:00", to_time: "20:00" },
];

export default function TimeFilter({ value, onChange }: {
  value: TimeWindow;
  onChange: (window: TimeWindow) => void;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState(false);
  const [alignEnd, setAlignEnd] = useState(false);
  const [draft, setDraft] = useState<TimeWindow>(value);
  const [error, setError] = useState("");
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const selected = presets.find(p => p.from_time === value.from_time && p.to_time === value.to_time);

  useEffect(() => {
    if (!open) return;
    function outside(e: PointerEvent) {
      if (!container.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  function toggle() {
    if (!open) {
      const rect = trigger.current?.getBoundingClientRect();
      setAlignEnd(!!rect && rect.left + 280 > window.innerWidth - 16);
      setDraft(value.from_time ? value : { from_time: "15:00", to_time: "16:00" });
      setCustom(!selected);
      setError("");
    }
    setOpen(!open);
  }

  function choose(window: TimeWindow) {
    onChange({ from_time: window.from_time, to_time: window.to_time });
    setOpen(false);
    trigger.current?.focus();
  }

  function apply() {
    if (!draft.from_time || !draft.to_time || draft.from_time === draft.to_time) {
      setError("Enter two different times.");
      return;
    }
    choose(draft);
  }

  return (
    <div className="time-filter" ref={container}>
      <button ref={trigger} type="button" className={`time-filter__trigger${value.from_time ? " time-filter__trigger--active" : ""}`}
        aria-label={`Call start time (IST): ${selected?.label ?? `${value.from_time} to ${value.to_time}`}`}
        aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={toggle}>
        <Clock size={15} aria-hidden="true" />
        <span>{selected?.label ?? `${value.from_time} – ${value.to_time}`}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && (
        <div id={panelId} className={alignEnd ? "time-filter__panel time-filter__panel--end" : "time-filter__panel"}>
          <div className="time-filter__heading">Call start time <span>IST</span></div>
          <div className="time-filter__options">
            {presets.map(p => (
              <button type="button" key={p.label} className="time-filter__option" onClick={() => choose(p)}>
                <span>{p.label}</span>
                {!custom && selected === p && <Check size={15} aria-hidden="true" />}
              </button>
            ))}
            <button type="button" className="time-filter__option" onClick={() => { setCustom(true); setError(""); }}>
              <span>Custom range</span>
              {custom && <Check size={15} aria-hidden="true" />}
            </button>
          </div>
          {custom && (
            <div className="time-filter__custom">
              <div className="time-filter__times">
                <label>Start<input type="time" value={draft.from_time} onChange={e => setDraft({ ...draft, from_time: e.target.value })} /></label>
                <label>End<input type="time" value={draft.to_time} onChange={e => setDraft({ ...draft, to_time: e.target.value })} /></label>
              </div>
              <div className="time-filter__hint">End time is exclusive. Overnight ranges are supported.</div>
              {error && <div role="alert" className="time-filter__error">{error}</div>}
              <button type="button" className="time-filter__apply" onClick={apply}>Apply range</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
