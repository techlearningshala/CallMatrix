import { useState } from "react";
import type { DateParams } from "../api/hooks";

function getToday(): string {
  // Use IST timezone
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export type Preset = "today" | "7d" | "30d" | "custom";

export function useDateRange(defaultPreset: Preset = "today") {
  const [preset, setPreset] = useState<Preset>(defaultPreset);
  const [fromDate, setFromDate] = useState(getToday);
  const [toDate, setToDate] = useState(getToday);

  function applyPreset(p: Preset) {
    setPreset(p);
    if (p === "custom") return;

    const now = new Date();
    const todayIST = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));

    if (p === "today") {
      const t = getToday();
      setFromDate(t);
      setToDate(t);
      return;
    }

    const from = new Date(todayIST);
    if (p === "7d")  from.setDate(from.getDate() - 6);
    if (p === "30d") from.setDate(from.getDate() - 29);

    setFromDate(from.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
    setToDate(getToday());
  }

  const dates: DateParams = { from_date: fromDate, to_date: toDate };
  return { preset, dates, fromDate, toDate, setFromDate, setToDate, applyPreset };
}
