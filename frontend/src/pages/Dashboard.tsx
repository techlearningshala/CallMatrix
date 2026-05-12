import { useState } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from "recharts";
import { PhoneIncoming, PhoneOutgoing, PhoneMissed, TrendingUp, Users, Clock, Phone } from "lucide-react";
import Layout from "../components/Layout";
import StatCard from "../components/StatCard";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useSummary, useComparison, useDailyActivity, useTopPerformers, useTeams, useHourlyActivity, useCallDistribution } from "../api/hooks";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, pct, connectRateColor } from "../lib/utils";
import { useTheme } from "../lib/useTheme";
import ActivityBoard from "./ActivityBoard";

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
  { label: "Not Connected",        key: "missed",                 fmt: "num" },
  { label: "Connected",            key: "connected",              fmt: "num" },
  { label: "Productive (>60s)",    key: "productive",             fmt: "num" },
  { label: "Avg Outbound Dur",     key: "avg_outbound_duration",  fmt: "dur" },
  { label: "Unique Clients",       key: "unique_clients",         fmt: "num" },
];

const DONUT_COLORS = ["#3B82F6", "#FF1493", "#F59E0B", "#EF4444"];

function fmtVal(val: any, type: string) {
  if (val == null) return "—";
  return type === "dur" ? formatDuration(val) : formatNumber(val);
}

function Delta({ today, yesterday }: { today: number; yesterday: number }) {
  if (!yesterday) return null;
  const d = ((today - yesterday) / yesterday) * 100;
  const up = d >= 0;
  return (
    <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 4,
      color: up ? "#10B981" : "#EF4444", background: up ? "#F0FDF4" : "#FEF2F2" }}>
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

function HourTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const hour = typeof label === "number" ? `${String(label).padStart(2, "0")}:00` : label;
  return (
    <div style={{ background: "#1E293B", color: "#fff", borderRadius: 8, padding: "8px 12px", fontSize: 12 }}>
      <p style={{ color: "#94A3B8", marginBottom: 4 }}>{hour}</p>
      {payload.map((p: any) => (
        <p key={p.name} style={{ color: p.fill, margin: "2px 0" }}>{p.name}: {formatNumber(p.value)}</p>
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
    <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
      <div style={{ padding: "14px 20px", borderBottom: "1px solid #F1F5F9" }}>
        <p style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#94A3B8", margin: 0 }}>{title}</p>
        {sub && <p style={{ fontSize: 11, color: "#CBD5E1", marginTop: 2 }}>{sub}</p>}
      </div>
      {children}
    </div>
  );
}



function SourceBreakdownCard({ dates, timeParams, teamId }: { dates: any; timeParams: any; teamId?: number }) {
  const { dark } = useTheme();
  const cardBg = dark ? "#2D3142" : "white";
  const subtleBg = dark ? "#353B52" : "#F8FAFC";
  const borderCol = dark ? "#3D4461" : "#E2E8F0";
  const sf = useCallDistribution(dates, "smartflo", timeParams, teamId);
  const cy = useCallDistribution(dates, "callyzer", timeParams, teamId);

  const sources = [
    { name: "Smartflo", color: "#FF1493", data: sf.data, loading: sf.isLoading },
    { name: "Callyzer", color: "#0EA5E9", data: cy.data, loading: cy.isLoading },
  ];

  const metrics = [
    { label: "Total Calls",    key: "total",            fmt: "num", color: "#0F172A" },
    { label: "Connected",      key: "connected",         fmt: "num", color: "#10B981" },
    { label: "Connect Rate",   key: "connect_rate",      fmt: "pct", color: "#10B981" },
    { label: "Incoming",       key: "incoming",          fmt: "num", color: "#3B82F6" },
    { label: "Outgoing",       key: "outgoing",          fmt: "num", color: "#6366F1" },
    { label: "Not Connected",  key: "missed",            fmt: "num", color: "#EF4444" },
    { label: "Unique Clients", key: "unique_clients",   fmt: "num", color: "#8B5CF6" },
    { label: "Total Duration", key: "total_duration",   fmt: "dur", color: "#F59E0B" },
    { label: "Active Agents",  key: "active_employees", fmt: "num", color: "#F97316" },
  ];

  function fmtMetric(val: any, fmt: string) {
    if (val == null) return "—";
    if (fmt === "pct") return val.toFixed(1) + "%";
    if (fmt === "dur") return formatDuration(val);
    return formatNumber(val);
  }

  return (
    <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
      {/* Header */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", borderBottom: "1.5px solid #E2E8F0" }}>
        <div style={{ padding: "12px 16px", background: subtleBg }}>
          <p style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.08em", margin: 0 }}>Metric</p>
        </div>
        {sources.map(s => (
          <div key={s.name} style={{ padding: "12px 16px", background: s.color + "10", borderLeft: "1.5px solid #E2E8F0", textAlign: "center" }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: s.color, margin: 0 }}>{s.name}</p>
          </div>
        ))}
      </div>
      {/* Rows */}
      {metrics.map((m, i) => (
        <div key={m.key} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr",
          background: i % 2 === 0 ? cardBg : subtleBg,
          borderBottom: i < metrics.length - 1 ? `1px solid ${borderCol}` : "none" }}>
          <div style={{ padding: "9px 16px", display: "flex", alignItems: "center" }}>
            <p style={{ fontSize: 12, color: "#64748B", margin: 0, fontWeight: 500 }}>{m.label}</p>
          </div>
          {sources.map(s => (
            <div key={s.name} style={{ padding: "9px 16px", borderLeft: "1.5px solid #F1F5F9", textAlign: "center" }}>
              {s.loading ? <span style={{ fontSize: 12, color: "#CBD5E1" }}>...</span> :
                <p style={{ fontSize: 13, fontWeight: 600, color: m.color, margin: 0 }}>
                  {fmtMetric(s.data?.[m.key], m.fmt)}
                </p>
              }
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function SourcePieChart({ dates, timeParams, teamId }: { dates: any; timeParams: any; teamId?: number }) {
  const sf = useCallDistribution(dates, "smartflo", timeParams, teamId);
  const cy = useCallDistribution(dates, "callyzer", timeParams, teamId);

  const sfTotal = sf.data?.total ?? 0;
  const cyTotal = cy.data?.total ?? 0;

  const pieData = [
    { name: "Smartflo", value: sfTotal, connected: sf.data?.connected ?? 0, missed: sf.data?.missed ?? 0, rate: sf.data?.connect_rate ?? 0, outgoing: sf.data?.outgoing ?? 0 },
    { name: "Callyzer", value: cyTotal, connected: cy.data?.connected ?? 0, missed: cy.data?.missed ?? 0, rate: cy.data?.connect_rate ?? 0, outgoing: cy.data?.outgoing ?? 0 },
  ];

  const COLORS = ["#FF1493", "#0EA5E9"];

  if (sf.isLoading || cy.isLoading) return <div style={{ height: 180, display: "flex", alignItems: "center", justifyContent: "center", color: "#94A3B8", fontSize: 12 }}>Loading...</div>;

  return (
    <div>
      <ResponsiveContainer width="100%" height={160}>
        <PieChart>
          <Pie data={pieData} cx="50%" cy="50%" innerRadius={45} outerRadius={70} paddingAngle={4} dataKey="value">
            {pieData.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
          </Pie>
          <Tooltip formatter={(v: any, _name: any, props: any) => [
            formatNumber(v) + " calls",
            props.payload.name
          ]} />
          <Legend iconType="circle" iconSize={8} formatter={(v) => <span style={{ fontSize: 11, color: "#64748B" }}>{v}</span>} />
        </PieChart>
      </ResponsiveContainer>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 4 }}>
        {pieData.map((s, i) => (
          <div key={s.name} style={{ background: COLORS[i] + "10", borderRadius: 8, padding: "8px 10px", border: "1px solid " + COLORS[i] + "30" }}>
            <p style={{ fontSize: 11, fontWeight: 700, color: COLORS[i], margin: 0 }}>{s.name}</p>
            <p style={{ fontSize: 13, fontWeight: 700, color: "#0F172A", margin: "2px 0 0" }}>{formatNumber(s.value)} calls</p>
            <p style={{ fontSize: 11, color: "#64748B", margin: 0 }}>{s.rate.toFixed(1)}% connect</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const { dark } = useTheme();
  const [callType, setCallType] = useState<string>("all");
  const cardBg = dark ? "#2D3142" : "white";
  const subtleBg = dark ? "#353B52" : "#F8FAFC";
  const borderCol = dark ? "#3D4461" : "#E2E8F0";
  const [source, setSource] = useState<Source>("all");
  const [fromTime, setFromTime] = useState("");
  const [toTime, setToTime] = useState("");
  const [timePreset, setTimePreset] = useState("All Day");
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const [activeTab, setActiveTab] = useState<"overview" | "analytics" | "activity">("overview");

  const timeParams: Record<string, string> = fromTime && toTime ? { from_time: fromTime, to_time: toTime } : {};

  const { data: teamsData } = useTeams();
  const summary      = useSummary({ ...dates, ...timeParams }, source, teamId, callType);
  const dialerSum    = useSummary({ ...dates, ...timeParams }, "smartflo", teamId, "Dialer");
  const ctcSum       = useSummary({ ...dates, ...timeParams }, "smartflo", teamId, "ClickToCall");
  const comparison   = useComparison(source, timeParams, teamId, callType);
  const activity     = useDailyActivity(dates, source, teamId, callType);
  const performers   = useTopPerformers(dates, source, teamId, callType);
  const hourly       = useHourlyActivity(dates, source, timeParams, teamId);
  const distribution = useCallDistribution(dates, source, timeParams, teamId);

  const s = summary.data;
  const c = comparison.data;
  const d = distribution.data;

  const handleRefresh = () => {
    summary.refetch(); comparison.refetch(); activity.refetch();
    performers.refetch(); hourly.refetch(); distribution.refetch();
  };

  const handleReset = () => {
    setFromTime(""); setToTime(""); setTimePreset("All Day");
    applyPreset("today"); setSource("all"); setTeamId(undefined); setCallType("all");
  };

  const applyTimePreset = (tp: typeof TIME_PRESETS[0]) => {
    setTimePreset(tp.label); setFromTime(tp.from); setToTime(tp.to);
  };

  const donutData = d ? [
    { name: "Incoming", value: d.incoming },
    { name: "Outgoing", value: d.outgoing },
    { name: "Not Connected", value: d.missed },
  ] : [];

  const hourlyData = (hourly.data ?? []).filter((h: any) => h.outgoing > 0 || h.incoming > 0).map((h: any) => ({
    ...h, label: `${String(h.hour).padStart(2, "0")}:00`
  }));

  return (
    <Layout>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: "#0F172A", margin: 0 }}>Dashboard</h1>
          <p style={{ fontSize: 13, color: "#94A3B8", marginTop: 2 }}>Sales Intelligence</p>
        </div>
        <DateFilter preset={preset} fromDate={fromDate} toDate={toDate}
          onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* Controls Row */}
      <div className="dash-controls" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        <SourceToggle source={source} onChange={(s) => { setSource(s); if (s === "callyzer") setCallType("all"); }} />
        {source !== "callyzer" && (
          <div style={{ display: "flex", gap: 4 }}>
            {[{v:"Dialer",l:"Dialer"},{v:"ClickToCall",l:"Click to Call"}].map(ct => (
              <button key={ct.v} onClick={() => setCallType(callType === ct.v ? "all" : ct.v)}
                style={{ padding: "5px 12px", borderRadius: 20, fontSize: 12, fontWeight: 500, cursor: "pointer",
                  border: `1px solid ${callType === ct.v ? "#1E293B" : "#E2E8F0"}`,
                  background: callType === ct.v ? "#1E293B" : "white",
                  color: callType === ct.v ? "white" : "#64748B" }}>
                {ct.l}
              </button>
            ))}
          </div>
        )}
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
          <input className="time-pickers" type="time" value={fromTime} onChange={e => { setFromTime(e.target.value); setTimePreset("Custom"); }}
            style={{ fontSize: 11, border: "1px solid #E5E7EB", borderRadius: 6, padding: "3px 6px", color: "#374151", background: "white", marginLeft: 4 }} />
          <span className="time-pickers" style={{ fontSize: 11, color: "#9CA3AF" }}>–</span>
          <input className="time-pickers" type="time" value={toTime} onChange={e => { setToTime(e.target.value); setTimePreset("Custom"); }}
            style={{ fontSize: 11, border: "1px solid #E5E7EB", borderRadius: 6, padding: "3px 6px", color: "#374151", background: "white" }} />
        </div>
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

      {/* Tabs */}
      <div style={{ display: "flex", gap: 2, background: "#F8FAFC", borderRadius: 8, padding: 3, border: "1px solid #E2E8F0", width: "fit-content", marginBottom: 20 }}>
        {(["overview", "analytics", "activity"] as const).map(t => (
          <button key={t} onClick={() => setActiveTab(t)} style={{ padding: "5px 20px", borderRadius: 6, border: "none", fontSize: 13, fontWeight: 500, cursor: "pointer", textTransform: "capitalize",
            background: activeTab === t ? "white" : "transparent", color: activeTab === t ? "#0F172A" : "#94A3B8",
            boxShadow: activeTab === t ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}>{t === "activity" ? "Activity Board" : t.charAt(0).toUpperCase() + t.slice(1)}</button>
        ))}
      </div>

      {activeTab === "overview" ? (
        <>
          {/* OVERVIEW PIE — only shown when source = all */}
          {source === "all" && (
            <div style={{ marginBottom: 24 }}>
              {distribution.isLoading ? null : d && (
                <div className="breakdown-grid" style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: 16 }}>
                  <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", padding: "16px 20px", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
                    <p style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "#94A3B8", margin: "0 0 8px" }}>Call Breakdown</p>
                    <SourcePieChart dates={dates} timeParams={timeParams} teamId={teamId} />
                  </div>
                  <SourceBreakdownCard dates={dates} timeParams={timeParams} teamId={teamId} />
                </div>
              )}
            </div>
          )}

          {/* PERIOD COMPARISON - 3 Cards */}
          <div style={{ marginBottom: 24 }}>
            <div style={{ marginBottom: 12 }}>
              <p style={{ fontSize: 14, fontWeight: 700, color: "#0F172A", margin: 0 }}>Period Comparison</p>
              <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 2 }}>Filters applied · Auto-refreshes every 10 min</p>
            </div>
            {comparison.isLoading ? <Spinner /> : c && (
              <div className="period-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                {[
                  { label: "Today",     period: c.today,     date: c.today.period.from,    headerBg: "#1E293B", headerText: "white",   dateColor: "rgba(255,255,255,0.5)", isToday: true },
                  { label: "Yesterday", period: c.yesterday, date: c.yesterday.period.from, headerBg: subtleBg, headerText: dark ? "#E2E8F0" : "#334155", dateColor: "#94A3B8", isToday: false },
                  { label: "Last Week", period: c.last_week, date: c.last_week.period.from + " – " + c.last_week.period.to, headerBg: subtleBg, headerText: dark ? "#94A3B8" : "#64748B", dateColor: "#94A3B8", isToday: false },
                ].map((col) => (
                  <div key={col.label} style={{ background: cardBg, borderRadius: 12, border: `1.5px solid ${borderCol}`, overflow: "hidden", boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }}>
                    <div style={{ padding: "14px 18px", background: col.headerBg, borderBottom: "1.5px solid #E2E8F0" }}>
                      <p style={{ fontSize: 13, fontWeight: 700, color: col.headerText, margin: 0 }}>{col.label}</p>
                      <p style={{ fontSize: 11, color: col.dateColor, marginTop: 2 }}>{col.date}</p>
                    </div>
                    {COMP_ROWS.map((row, i) => {
                      const val = (col.period as any)[row.key];
                      const todayVal = (c.today as any)[row.key];
                      const yesterdayVal = (c.yesterday as any)[row.key];
                      return (
                        <div key={row.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between",
                          padding: "9px 18px", borderBottom: i < COMP_ROWS.length - 1 ? "1px solid #F8FAFC" : "none",
                          background: i % 2 === 0 ? cardBg : subtleBg }}>
                          <p style={{ fontSize: 12, color: "#64748B", margin: 0 }}>{row.label}</p>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <p style={{ fontSize: 13, fontWeight: col.isToday ? 700 : 500, color: col.isToday ? "#0F172A" : "#94A3B8", margin: 0 }}>{fmtVal(val, row.fmt)}</p>
                            {col.isToday && <Delta today={todayVal} yesterday={yesterdayVal} />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

                    {/* KPI Cards */}
          {summary.isLoading ? <Spinner /> : s && (
            <div className="kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 16 }}>
              {[
                { label: "Total Calls",   value: formatNumber(s.total_calls),          icon: Phone,      color: "#6366F1" },
                { label: "Active Agents", value: formatNumber(s.active_agents),         icon: Users,      color: "#10B981" },
                { label: "Connect Rate",  value: pct(s.connect_rate),                  icon: TrendingUp, color: "#F59E0B" },
                { label: "Talk Time",     value: formatDuration(s.talk_time_seconds),   icon: Clock,      color: "#FF1493" },
              ].map((c, i) => (
                <div key={i} style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", padding: "16px 20px", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                    <p style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "#94A3B8", margin: 0 }}>{c.label}</p>
                    <div style={{ width: 32, height: 32, borderRadius: 8, background: c.color + "15", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <c.icon size={15} color={c.color} />
                    </div>
                  </div>
                  <p style={{ fontSize: 26, fontWeight: 700, color: "#0F172A", letterSpacing: "-0.5px", margin: 0 }}>{c.value}</p>
                </div>
              ))}
            </div>
          )}

          {/* Inbound / Outbound / Outcomes */}
          {s && (
            <div className="ioo-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
              <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", padding: "16px 20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                  <PhoneIncoming size={13} color="#3B82F6" />
                  <p style={{ fontSize: 12, fontWeight: 600, color: "#0F172A", margin: 0, textTransform: "uppercase", letterSpacing: "0.06em" }}>Inbound</p>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 4 }}>Calls</p><p style={{ fontSize: 22, fontWeight: 700, color: "#0F172A", margin: 0 }}>{formatNumber(s.incoming)}</p></div>
                  <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 4 }}>Duration</p><p style={{ fontSize: 22, fontWeight: 700, color: "#3B82F6", margin: 0 }}>{formatDuration(s.incoming_duration)}</p></div>
                </div>
              </div>
              <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", padding: "16px 20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                  <PhoneOutgoing size={13} color="#F97316" />
                  <p style={{ fontSize: 12, fontWeight: 600, color: "#0F172A", margin: 0, textTransform: "uppercase", letterSpacing: "0.06em" }}>Outbound</p>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 4 }}>Calls</p><p style={{ fontSize: 22, fontWeight: 700, color: "#0F172A", margin: 0 }}>{formatNumber(s.outgoing)}</p></div>
                  <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 4 }}>Duration</p><p style={{ fontSize: 22, fontWeight: 700, color: "#F97316", margin: 0 }}>{formatDuration(s.outgoing_duration)}</p></div>
                </div>
              </div>
              <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", padding: "16px 20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                  <PhoneMissed size={13} color="#10B981" />
                  <p style={{ fontSize: 12, fontWeight: 600, color: "#0F172A", margin: 0, textTransform: "uppercase", letterSpacing: "0.06em" }}>Outcomes</p>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 4 }}>Connected</p><p style={{ fontSize: 22, fontWeight: 700, color: "#10B981", margin: 0 }}>{formatNumber(s.connected)}</p></div>
                  <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 4 }}>Not Connected</p><p style={{ fontSize: 22, fontWeight: 700, color: "#EF4444", margin: 0 }}>{formatNumber(s.missed)}</p></div>
                </div>
              </div>
            </div>
          )}

          {/* Daily Activity Chart */}
          <div style={{ marginBottom: 20 }}>
            <Card title="Daily Activity">
              <div style={{ padding: "16px 20px" }}>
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
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #F1F5F9" }}>
                      {["Name", "Calls", "Connected", "Connect %", "Talk Time", "Avg Dur", "Productive", "Leads"].map((h, i) => (
                        <th key={h} style={{ padding: "10px 16px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#94A3B8", textAlign: i === 0 ? "left" : "right", whiteSpace: "nowrap" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(performers.data ?? []).filter(p => p.agent_name).slice(0, 10).map((p, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid #F8FAFC" }}
                        onMouseEnter={el => (el.currentTarget.style.background = "#FAFAFA")}
                        onMouseLeave={el => (el.currentTarget.style.background = "")}>
                        <td style={{ padding: "10px 16px", fontWeight: 600, color: "#0F172A" }}>{p.agent_name}</td>
                        <td style={{ padding: "10px 16px", color: "#64748B", textAlign: "right" }}>{formatNumber(p.calls)}</td>
                        <td style={{ padding: "10px 16px", color: "#10B981", fontWeight: 600, textAlign: "right" }}>{formatNumber(p.connected)}</td>
                        <td style={{ padding: "10px 16px", textAlign: "right", fontWeight: 600, color: p.connect_rate >= 50 ? "#10B981" : p.connect_rate >= 20 ? "#F59E0B" : "#EF4444" }}>{pct(p.connect_rate)}</td>
                        <td style={{ padding: "10px 16px", color: "#64748B", textAlign: "right" }}>{formatDuration(p.talk_time)}</td>
                        <td style={{ padding: "10px 16px", color: "#64748B", textAlign: "right" }}>{formatDuration(p.avg_duration)}</td>
                        <td style={{ padding: "10px 16px", color: "#64748B", textAlign: "right" }}>{p.productive}</td>
                        <td style={{ padding: "10px 16px", color: "#64748B", textAlign: "right" }}>{formatNumber(p.leads)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : activeTab === "analytics" ? (
        <>
          {/* Call Distribution + Detailed Summary */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 16, marginBottom: 20 }}>
            {/* Donut Chart */}
            <Card title="Call Distribution">
              <div style={{ padding: "16px 20px" }}>
                {distribution.isLoading ? <Spinner /> : d && (
                  <>
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie data={donutData} cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={3} dataKey="value">
                          {donutData.map((_, i) => <Cell key={i} fill={DONUT_COLORS[i]} />)}
                        </Pie>
                        <Tooltip formatter={(v: any) => formatNumber(v)} />
                        <Legend iconType="circle" iconSize={8} formatter={(v) => <span style={{ fontSize: 11, color: "#64748B" }}>{v}</span>} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                      {[
                        { label: "Connect Rate", value: pct(d.connect_rate), color: "#10B981" },
                        { label: "Unique Clients", value: formatNumber(d.unique_clients), color: "#6366F1" },
                        { label: "Active Agents", value: formatNumber(d.active_employees), color: "#F59E0B" },
                        { label: "Total Duration", value: formatDuration(d.total_duration), color: "#FF1493" },
                      ].map(item => (
                        <div key={item.label} style={{ background: "#F8FAFC", borderRadius: 8, padding: "8px 12px" }}>
                          <p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", margin: 0 }}>{item.label}</p>
                          <p style={{ fontSize: 16, fontWeight: 700, color: item.color, margin: 0 }}>{item.value}</p>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </Card>

            {/* Detailed Summary */}
            <Card title="Detailed Summary" sub="Connected calls, unique clients, working hours">
              <div style={{ padding: "16px 20px" }}>
                {distribution.isLoading ? <Spinner /> : d && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
                    {[
                      { label: "Total Calls",        value: formatNumber(d.total),            color: "#0F172A" },
                      { label: "Connected",          value: formatNumber(d.connected),         color: "#10B981" },
                      { label: "Connect Rate",       value: pct(d.connect_rate),              color: "#10B981" },
                      { label: "Total Duration",     value: formatDuration(d.total_duration),  color: "#6366F1" },
                      { label: "Unique Clients",     value: formatNumber(d.unique_clients),    color: "#6366F1" },
                      { label: "Active Employees",   value: formatNumber(d.active_employees),  color: "#F59E0B" },
                      { label: "Incoming",           value: formatNumber(d.incoming),          color: "#3B82F6" },
                      { label: "Incoming Duration",  value: formatDuration(d.incoming_duration), color: "#3B82F6" },
                      { label: "Outgoing",           value: formatNumber(d.outgoing),          color: "#F97316" },
                      { label: "Outgoing Duration",  value: formatDuration(d.outgoing_duration), color: "#F97316" },
                      { label: "Not Connected",      value: formatNumber(d.missed),            color: "#EF4444" },
                    ].map(item => (
                      <div key={item.label} style={{ borderBottom: "1px solid #F8FAFC", paddingBottom: 12 }}>
                        <p style={{ fontSize: 11, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>{item.label}</p>
                        <p style={{ fontSize: 20, fontWeight: 700, color: item.color, margin: "4px 0 0" }}>{item.value}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          </div>

          {/* Hourly Activity */}
          <div style={{ marginBottom: 20 }}>
            <Card title="Calls by Hour of Day" sub="When are your reps most active? Identify peak calling hours.">
              <div style={{ padding: "16px 20px" }}>
                {hourly.isLoading ? <Spinner /> : (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={hourlyData} margin={{ top: 4, right: 0, bottom: 0, left: -20 }} barCategoryGap="30%">
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                      <Tooltip content={<HourTooltip />} cursor={{ fill: "#F8FAFC" }} />
                      <Bar dataKey="outgoing" name="Outgoing" fill="#6366F1" radius={[4, 4, 0, 0]} stackId="a" />
                      <Bar dataKey="incoming" name="Incoming" fill="#10B981" radius={[4, 4, 0, 0]} stackId="a" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
          </div>

          {/* Connections by Hour */}
          <Card title="Connections by Hour" sub="Connected calls per hour — when do leads pick up?">
            <div style={{ padding: "16px 20px" }}>
              {hourly.isLoading ? <Spinner /> : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={hourlyData} margin={{ top: 4, right: 0, bottom: 0, left: -20 }} barCategoryGap="30%">
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "#9CA3AF" }} axisLine={false} tickLine={false} />
                    <Tooltip content={<HourTooltip />} cursor={{ fill: "#F8FAFC" }} />
                    <Bar dataKey="connected" name="Connected" fill="#10B981" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </Card>
        </>
      ) : (
        /* ACTIVITY BOARD TAB */
        <ActivityBoard source={source} teamId={teamId} dates={dates} />
      )}
    </Layout>
  );
}
