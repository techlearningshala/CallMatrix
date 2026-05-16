import { useState } from "react";
import type { DateParams } from "../api/hooks";

function toIST(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}
function getToday(): string {
  return toIST(new Date());
}

export type Preset = "today" | "yesterday" | "7d" | "30d" | "this_month" | "custom";

export function useDateRange(defaultPreset: Preset = "today") {
  const [preset, setPreset] = useState<Preset>(defaultPreset);
  const [fromDate, setFromDate] = useState(getToday);
  const [toDate, setToDate] = useState(getToday);

  function applyPreset(p: Preset) {
    setPreset(p);
    if (p === "custom") return;
    const now = new Date();
    const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const today = getToday();

    if (p === "today") { setFromDate(today); setToDate(today); return; }

    if (p === "yesterday") {
      const d = new Date(ist); d.setDate(d.getDate() - 1);
      const y = toIST(d); setFromDate(y); setToDate(y); return;
    }
    if (p === "7d") {
      const d = new Date(ist); d.setDate(d.getDate() - 6);
      setFromDate(toIST(d)); setToDate(today); return;
    }
    if (p === "30d") {
      const d = new Date(ist); d.setDate(d.getDate() - 29);
      setFromDate(toIST(d)); setToDate(today); return;
    }
    if (p === "this_month") {
      const d = new Date(ist.getFullYear(), ist.getMonth(), 1);
      setFromDate(toIST(d)); setToDate(today); return;
    }
  }

  const dates: DateParams = { from_date: fromDate, to_date: toDate };
  return { preset, dates, fromDate, toDate, setFromDate, setToDate, applyPreset };
}
