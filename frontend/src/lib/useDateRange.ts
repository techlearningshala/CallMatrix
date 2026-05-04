import { useState } from "react";
import type { DateParams } from "../api/hooks";

function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export type Preset = "today" | "7d" | "30d" | "custom";

export function useDateRange(defaultPreset: Preset = "today") {
  const today = toISO(new Date());
  const [preset, setPreset] = useState<Preset>(defaultPreset);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);

  function applyPreset(p: Preset) {
    setPreset(p);
    if (p === "custom") return; // dates are set directly via setFromDate/setToDate
    const to = new Date();
    const from = new Date();
    if (p === "7d") from.setDate(from.getDate() - 6);
    if (p === "30d") from.setDate(from.getDate() - 29);
    setFromDate(toISO(from));
    setToDate(toISO(to));
  }

  const dates: DateParams = { from_date: fromDate, to_date: toDate };

  return { preset, dates, fromDate, toDate, setFromDate, setToDate, applyPreset };
}
