import { useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import { PhoneIncoming, PhoneOutgoing, PhoneMissed } from "lucide-react";
import Layout from "../components/Layout";
import StatCard from "../components/StatCard";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useSummary, useComparison, useDailyActivity, useTopPerformers, useTeams } from "../api/hooks";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, pct, connectRateColor } from "../lib/utils";

const SOURCE_OPTIONS: { value: Source; label: string; color: string }[] = [
  { value: "all",      label: "All Sources", color: "#6B7280" },
  { value: "smartflo", label: "Smartflo",    color: "#FF1493" },
  { value: "callyzer", label: "Callyzer",    color: "#0EA5E9" },
];

const TIME_PRESETS = [
  { label: "All Day",   from: "", to: "" },
  { label: "Morning",   from: "09:00", to: "12:00" },
  { label: "Afternoon", from: "12:00", to: "17:00" },
  { label: "Evening",   from: "17:00", to: "20:00" },
];

const COMP_ROWS = [
  { label: "Total Calls",          key: "total_calls",           fmt: "num" },
  { label: "Call Duration",        key: "call_duration",          fmt: "dur" },
  { label: "Incoming",             key: "incoming",               fmt: "num" },
  { label: "Incoming Duration",    key: "incoming_duration",      fmt: "dur" },
  { label: "Outgoing",             key: "outgoing",               fmt: "num" },
  { label: "Outgoing Duration",    key: "outgoing_duration",      fmt: "dur" },
  { label: "Missed",               key: "missed",                 fmt: "num" },
  { label: "Connected",            key: "connected",              fmt: "num" },
  { label: "Productive (>60s)",    key: "productive",             fmt: "num" },
  { label: "Avg Outbound Dur",     key: "avg_outbound_duration",  fmt: "dur" },
  { label: "Unique Clients",       key: "unique_clients",         fmt: "num" },
];

function fmt(val: any, type: string) {
  if (val == null) return "—";
  return type === "dur" ? formatDuration(val) : formatNumber(val);
}

function Delta({ today, yesterday }: { today: number; yesterday: number }) {
  if (!yesterday) return null;
  const d = ((today - yesterday) / yesterday) * 100;
  const up = d >= 0;
  return (
    <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 4,
      color: up ? "#10B981" : "#EF4444",
      background: up ? "#F0FDF4" : "#FEF2F2" }}>
      {up ? "+" : ""}{d.toFixed(1)}%
    </span>
  );
}

function SourceToggle({ source, onChange }: { source: Source; onChange: (s: Source) => void }) {
  return (
    <div style={{ display: "flex", gap: 3, background: "#F3F4F6", borderRadius: 8, padding: 4 }}>
      {SOURCE_OPTIONS.map(opt => (
        <button key={opt.value} onClick={() => onChange(opt.value)}
          style={{ padding: "5px 14px", borderRadius: 6, border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer",
            background: source === opt.value ? "white" : "transparent",
            color: source === opt.value ? opt.color : "#9CA3AF",
            boxShadow: source === opt.value ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}>
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#1A1A2E", color: "#fff", borderRadius: 8, padding: "0.5rem 0.75rem", fontSize: "0.8125rem" }}>
      <p style={{ color: "#9CA3AF", fontSize: "0.75rem", marginBottom: 4 }}>{label?.slice(5)}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.fill === "#FF6B9D" ? "#FF6B9D" : "#9CA3AF" }}>
          {p.name}: {formatNumber(p.value)}
        </p>
      ))}
    </div>
  );
}

function Card({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-line overflow-hidden">
      <div className="px-6 py-4 border-b border-line">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">{title}</p>
        {sub && <p className="text-xs text-faint mt-0.5">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

const COL_COLORS = {
  today:     { bg: "#FF1493", text: "white",   badge: "#FF69B4" },
  yesterday: { bg: "#F8FAFC", text: "#334155", badge: "#64748B" },
  lastWeek:  { bg: "#F1F5F9", text: "#64748B", badge: "#94A3B8" },
};

export default function Dashboard() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const [source, setSource] = useState<Source>("all");
  const [fromTime, setFromTime] = useState("");
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const [toTime, setToTime]   = useState("");
  const [timePreset, setTimePreset] = useState("All Day");

  const timeParams: Record<string, string> = fromTime && toTime ? { from_time: fromTime, to_time: toTime } : {};

  const { data: teamsData } = useTeams();
  const summary    = useSummary({ ...dates, ...timeParams }, source, teamId);
  const comparison = useComparison(source, timeParams);
  const activity   = useDailyActivity(dates, source);
  const performers = useTopPerformers(dates, source);

  const s = summary.data;
  const c = comparison.data;

  const handleRefresh = () => {
    summary.refetch();
    comparison.refetch();
    activity.refetch();
    performers.refetch();
  };

  const handleReset = () => {
    setFromTime(""); setToTime(""); setTimePreset("All Day");
    applyPreset("today"); setSource("all"); setTeamId(undefined);
  };

  const applyTimePreset = (tp: typeof TIME_PRESETS[0]) => {
    setTimePreset(tp.label);
    setFromTime(tp.from);
    setToTime(tp.to);
  };

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Dashboard</h1>
          <p className="text-sm text-muted mt-0.5">Sales Intelligence</p>
        </div>
        <DateFilter preset={preset} fromDate={fromDate} toDate={toDate}
          onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* Controls Row */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        <SourceToggle source={source} onChange={setSource} />
        <div style={{ display: "flex", alignItems: "center", gap: 4, background: "#F3F4F6", borderRadius: 8, padding: 4 }}>
          {TIME_PRESETS.map(tp => (
            <button key={tp.label} onClick={() => applyTimePreset(tp)}
              style={{ padding: "5px 12px", borderRadius: 6, border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer",
                background: timePreset === tp.label ? "white" : "transparent",
                color: timePreset === tp.label ? "#374151" : "#9CA3AF",
                boxShadow: timePreset === tp.label ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}>
              {tp.label}
            </button>
          ))}
          <input type="time" value={fromTime} onChange={e => { setFromTime(e.target.value); setTimePreset("Custom"); }}
            style={{ fontSize: 11, border: "1px solid #E5E7EB", borderRadius: 6, padding: "3px 6px", color: "#374151", background: "white", marginLeft: 4 }} />
          <span style={{ fontSize: 11, color: "#9CA3AF" }}>–</span>
          <input type="time" value={toTime} onChange={e => { setToTime(e.target.value); setTimePreset("Custom"); }}
            style={{ fontSize: 11, border: "1px solid #E5E7EB", borderRadius: 6, padding: "3px 6px", color: "#374151", background: "white" }} />
        </div>
        {/* Team Filter */}
        <select value={teamId ?? ""} onChange={e => setTeamId(e.target.value ? Number(e.target.value) : undefined)}
          style={{ fontSize: 12, border: "1px solid #E2E8F0", borderRadius: 8, padding: "6px 12px", color: teamId ? "#FF1493" : "#64748B", background: "white", cursor: "pointer", fontWeight: 500 }}>
          <option value="">All Teams</option>
          {(teamsData ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <button onClick={handleRefresh}
          style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #E5E7EB", background: "white", fontSize: 12, color: "#6B7280", cursor: "pointer", fontWeight: 500 }}>
          ↻ Refresh
        </button>
        <button onClick={handleReset}
          style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid #FECDD3", background: "#FFF1F2", fontSize: 12, color: "#EF4444", cursor: "pointer", fontWeight: 600 }}>
          ✕ Reset
        </button>
      </div>

      {/* PERIOD COMPARISON — 3 column card layout */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <div>
            <p style={{ fontSize: 14, fontWeight: 700, color: "#0F172A", margin: 0 }}>Period Comparison</p>
            <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 2 }}>Filters applied · Auto-refreshes every 10 min</p>
          </div>
        </div>

        {comparison.isLoading ? <Spinner /> : c && (
          <div style={{ display: "grid", gridTemplateColumns: "200px 1fr 1fr 1fr", gap: 0, background: "#E2E8F0", borderRadius: 12, border: "1.5px solid #E2E8F0", overflow: "hidden", boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}>
            {/* Column Headers */}
            <div style={{ padding: "14px 16px", background: "#F8FAFC", borderBottom: "1.5px solid #E2E8F0" }}>
              <p style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.08em", margin: 0 }}>Metric</p>
            </div>
            {[
              { label: "Today", date: c.today.period.from, bg: "#FF1493", text: "white" },
              { label: "Yesterday", date: c.yesterday.period.from, bg: "#F8FAFC", text: "#334155" },
              { label: "Last Week", date: `${c.last_week.period.from} – ${c.last_week.period.to}`, bg: "#F1F5F9", text: "#64748B" },
            ].map((col, ci) => (
              <div key={col.label} style={{ padding: "14px 16px", background: col.bg, borderBottom: "1.5px solid #E2E8F0", borderRight: ci < 2 ? "1.5px solid #E2E8F0" : "none", textAlign: "right" }}>
                <p style={{ fontSize: 12, fontWeight: 700, color: col.text, margin: 0 }}>{col.label}</p>
                <p style={{ fontSize: 10, color: col.text === "white" ? "rgba(255,255,255,0.7)" : "#94A3B8", marginTop: 2 }}>{col.date}</p>
              </div>
            ))}

            {/* Data Rows */}
            {COMP_ROWS.map((row, i) => {
              const tv = (c.today as any)[row.key];
              const yv = (c.yesterday as any)[row.key];
              const wv = (c.last_week as any)[row.key];
              const isEven = i % 2 === 0;
              const rowBg = isEven ? "white" : "#FAFAFA";
              return (
                <>
                  <div key={`label-${i}`} style={{ padding: "11px 16px", background: rowBg, borderBottom: i < COMP_ROWS.length - 1 ? "1px solid #F1F5F9" : "none", borderRight: "1.5px solid #E2E8F0", display: "flex", alignItems: "center" }}>
                    <p style={{ fontSize: 13, color: "#475569", fontWeight: 500, margin: 0 }}>{row.label}</p>
                  </div>
                  <div key={`today-${i}`} style={{ padding: "11px 16px", background: isEven ? "#FFF5FA" : "#FFF0F7", borderBottom: i < COMP_ROWS.length - 1 ? "1px solid #FFE4F0" : "none", borderRight: "1.5px solid #E2E8F0", textAlign: "right", display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 8 }}>
                    <p style={{ fontSize: 14, fontWeight: 700, color: "#0F172A", margin: 0 }}>{fmt(tv, row.fmt)}</p>
                    <Delta today={tv} yesterday={yv} />
                  </div>
                  <div key={`yest-${i}`} style={{ padding: "11px 16px", background: rowBg, borderBottom: i < COMP_ROWS.length - 1 ? "1px solid #F1F5F9" : "none", borderRight: "1.5px solid #E2E8F0", textAlign: "right", display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
                    <p style={{ fontSize: 13, color: "#64748B", margin: 0 }}>{fmt(yv, row.fmt)}</p>
                  </div>
                  <div key={`week-${i}`} style={{ padding: "11px 16px", background: rowBg, borderBottom: i < COMP_ROWS.length - 1 ? "1px solid #F1F5F9" : "none", textAlign: "right", display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
                    <p style={{ fontSize: 13, color: "#94A3B8", margin: 0 }}>{fmt(wv, row.fmt)}</p>
                  </div>
                </>
              );
            })}
          </div>
        )}
      </div>

      {/* KPI Cards */}
      {summary.isLoading ? <Spinner /> : s && (
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Total Calls"   value={formatNumber(s.total_calls)} />
          <StatCard label="Active Agents" value={formatNumber(s.active_agents)} />
          <StatCard label="Connect Rate"  value={pct(s.connect_rate)} />
          <StatCard label="Talk Time"     value={formatDuration(s.talk_time_seconds)} />
        </div>
      )}

      {/* Inbound / Outbound / Outcomes */}
      {s && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-white rounded-xl border border-line p-6">
            <div className="flex items-center gap-2 mb-5">
              <PhoneIncoming size={13} className="text-faint" />
              <p className="text-xs font-semibold uppercase tracking-widest text-muted">Inbound</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-xs text-faint mb-1">Calls</p><p className="text-xl font-bold tracking-tight text-ink">{formatNumber(s.incoming)}</p></div>
              <div><p className="text-xs text-faint mb-1">Duration</p><p className="text-xl font-bold tracking-tight text-ink">{formatDuration(s.incoming_duration)}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-line p-6">
            <div className="flex items-center gap-2 mb-5">
              <PhoneOutgoing size={13} className="text-faint" />
              <p className="text-xs font-semibold uppercase tracking-widest text-muted">Outbound</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-xs text-faint mb-1">Calls</p><p className="text-xl font-bold tracking-tight text-ink">{formatNumber(s.outgoing)}</p></div>
              <div><p className="text-xs text-faint mb-1">Duration</p><p className="text-xl font-bold tracking-tight text-ink">{formatDuration(s.outgoing_duration)}</p></div>
            </div>
          </div>
          <div className="bg-white rounded-xl border border-line p-6">
            <div className="flex items-center gap-2 mb-5">
              <PhoneMissed size={13} className="text-faint" />
              <p className="text-xs font-semibold uppercase tracking-widest text-muted">Outcomes</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><p className="text-xs text-faint mb-1">Connected</p><p className="text-xl font-bold tracking-tight" style={{ color: "#10B981" }}>{formatNumber(s.connected)}</p></div>
              <div><p className="text-xs text-faint mb-1">Missed</p><p className="text-xl font-bold tracking-tight" style={{ color: "#EF4444" }}>{formatNumber(s.missed)}</p></div>
            </div>
          </div>
        </div>
      )}

      {/* Daily Activity Chart */}
      <div className="mb-6">
        <Card title="Daily Activity">
          <div className="p-6 pt-4">
            {activity.isLoading ? <Spinner /> : (
              <ResponsiveContainer width="100%" height={185}>
                <BarChart data={activity.data ?? []} margin={{ top: 4, right: 0, bottom: 0, left: -20 }} barCategoryGap="35%">
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: "#9CA3AF" }} tickFormatter={d => d.slice(5)} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "#F1F0ED" }} />
                  <Bar dataKey="outgoing" name="Outgoing" fill="#FF6B9D" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="incoming" name="Incoming" fill="#E5E4DF" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      {/* Top Performers */}
      <Card title="Top Performers">
        {performers.isLoading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead>
                <tr className="border-b border-line">
                  {["Name", "Calls", "Connected", "Connect %", "Talk Time", "Avg Dur", "Productive", "Leads"].map((h, i) => (
                    <th key={h} className={`py-3 px-4 text-xs font-semibold uppercase tracking-widest text-faint ${i === 0 ? "text-left" : "text-right"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(performers.data ?? []).filter(p => p.agent_name).slice(0, 10).map(p => (
                  <tr key={p.agent_number ?? p.agent_name} className="border-b border-line">
                    <td className="py-3 px-4 font-medium text-ink">{p.agent_name}</td>
                    <td className="py-3 px-4 text-muted text-right">{formatNumber(p.calls)}</td>
                    <td className="py-3 px-4 text-right font-medium" style={{ color: "#10B981" }}>{formatNumber(p.connected)}</td>
                    <td className={`py-3 px-4 text-right font-medium ${connectRateColor(p.connect_rate)}`}>{pct(p.connect_rate)}</td>
                    <td className="py-3 px-4 text-muted text-right">{formatDuration(p.talk_time)}</td>
                    <td className="py-3 px-4 text-muted text-right">{formatDuration(p.avg_duration)}</td>
                    <td className="py-3 px-4 text-muted text-right">{p.productive}</td>
                    <td className="py-3 px-4 text-muted text-right">{formatNumber(p.leads)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </Layout>
  );
}
