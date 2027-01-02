import { useState } from "react";
import type { DateParams } from "../api/hooks";

function toIST(d: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const part = (type: string) => parts.find(p => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function getToday(): string {
  return toIST(new Date());
}

export interface TimeWindow { from_time: string; to_time: string; }

export type Preset = "today" | "yesterday" | "7d" | "30d" | "this_month" | "custom";

function presetDates(preset: Preset): [string, string] {
  const today = getToday();
  const day = new Date(`${today}T00:00:00Z`);
  if (preset === "yesterday") {
    day.setUTCDate(day.getUTCDate() - 1);
    const yesterday = day.toISOString().slice(0, 10);
    return [yesterday, yesterday];
  }
  if (preset === "7d" || preset === "30d") {
    day.setUTCDate(day.getUTCDate() - (preset === "7d" ? 6 : 29));
  } else if (preset === "this_month") {
    day.setUTCDate(1);
  }
  return [day.toISOString().slice(0, 10), today];
}

export function useDateRange(defaultPreset: Preset = "today") {
  const [timeWindow, setTimeWindow] = useState<TimeWindow>({ from_time: "", to_time: "" });
  const [preset, setPreset] = useState<Preset>(defaultPreset);
  const [fromDate, setFromDate] = useState(() => presetDates(defaultPreset)[0]);
  const [toDate, setToDate] = useState(() => presetDates(defaultPreset)[1]);

  function applyPreset(p: Preset) {
    setPreset(p);
    if (p === "custom") return;
    const [from, to] = presetDates(p);
    setFromDate(from);
    setToDate(to);
  }

  const timeParams: Record<string, string> = timeWindow.from_time && timeWindow.to_time ? { ...timeWindow } : {};
  const dates: DateParams = { from_date: fromDate, to_date: toDate, ...timeParams };
  return { preset, dates, fromDate, toDate, setFromDate, setToDate, applyPreset, timeWindow, setTimeWindow, timeParams };
}
