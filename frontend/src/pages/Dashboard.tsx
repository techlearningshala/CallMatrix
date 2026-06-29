import { useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { PhoneIncoming, PhoneOutgoing, PhoneMissed, TrendingUp, Users, Clock, Phone, RotateCcw, RefreshCw } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useSummary, useComparison, useDailyActivity, useTopPerformers, useTeams, useTeamLeaders, useHourlyActivity, useCallDistribution } from "../api/hooks";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { useAuth } from "../lib/auth";
import { formatDuration, formatNumber, pct } from "../lib/utils";
import { useTheme } from "../lib/useTheme";
import ActivityBoard from "./ActivityBoard";

const SOURCE_OPTS: { value: Source; label: string }[] = [
  { value: "all",      label: "All Sources" },
  { value: "smartflo", label: "Smartflo"    },
  { value: "callyzer", label: "Callyzer"    },
];
const TIME_PRESETS = [
  { label: "All Day",   from: "",      to: ""      },
  { label: "Morning",   from: "09:00", to: "11:59" },
  { label: "Afternoon", from: "12:00", to: "16:59" },
  { label: "Evening",   from: "17:00", to: "19:59" },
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

function fmtVal(val: any, type: string) {
  if (val == null) return "—";
  return type === "dur" ? formatDuration(val) : formatNumber(val);
}

function Delta({ today, yesterday }: { today: number; yesterday: number }) {
  if (!yesterday) return null;
  const d = ((today - yesterday) / yesterday) * 100;
  const up = d >= 0;
  return (
    <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 6,
      color: up ? "#12B76A" : "#F04438",
      background: up ? "rgba(18,183,106,0.12)" : "rgba(240,68,56,0.12)" }}>
      {up ? "+" : ""}{d.toFixed(1)}%
    </span>
  );
}

function ChartTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#12152B", border: "1px solid #1E2240", borderRadius: 10, padding: "8px 13px", fontSize: 12 }}>
      <p style={{ color: "#6B7190", marginBottom: 5, fontSize: 11 }}>{typeof label === "string" ? label.slice(5) : label}</p>
      {payload.map((p: any) => <p key={p.name} style={{ color: p.fill, margin: "2px 0", fontWeight: 600 }}>{p.name}: {formatNumber(p.value)}</p>)}
    </div>
  );
}

function HourTip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const hour = typeof label === "number" ? `${String(label).padStart(2, "0")}:00` : label;
  return (
    <div style={{ background: "#12152B", border: "1px solid #1E2240", borderRadius: 10, padding: "8px 13px", fontSize: 12 }}>
      <p style={{ color: "#6B7190", marginBottom: 5, fontSize: 11 }}>{hour}</p>
      {payload.map((p: any) => <p key={p.name} style={{ color: p.fill, margin: "2px 0", fontWeight: 600 }}>{p.name}: {formatNumber(p.value)}</p>)}
    </div>
  );
}

function SectionCard({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
      <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "baseline", gap: 10 }}>
        <p style={{ fontSize: 11.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--faint)", margin: 0 }}>{title}</p>
        {sub && <p style={{ fontSize: 11, color: "var(--faint)", margin: 0, opacity: 0.7 }}>{sub}</p>}
      </div>
      {children}
    </div>
  );
}

function ToggleGroup({ options, value, onChange }: { options: { value: string; label: string }[]; value: string; onChange: (v: any) => void }) {
  return (
    <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3 }}>
      {options.map(o => (
        <button key={o.value} onClick={() => onChange(o.value)} style={{
          padding: "5px 13px", borderRadius: 8, border: "none",
          fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
          background: value === o.value ? "var(--card)" : "transparent",
          color: value === o.value ? "var(--ink)" : "var(--muted)",
          boxShadow: value === o.value ? "var(--shadow-xs)" : "none",
          transition: "all 110ms",
        }}>{o.label}</button>
      ))}
    </div>
  );
}

function SourceBreakdownCard({ dates, timeParams, teamId }: { dates: any; timeParams: any; teamId?: number }) {
  const sf = useCallDistribution(dates, "smartflo", timeParams, teamId);
  const cy = useCallDistribution(dates, "callyzer", timeParams, teamId);
  const sources = [
    { name: "Smartflo", color: "#FF1493", data: sf.data, loading: sf.isLoading },
    { name: "Callyzer", color: "#2563EB", data: cy.data, loading: cy.isLoading },
  ];
  const metrics = [
    { label: "Total Calls",    key: "total",           fmt: "num" },
    { label: "Connected",      key: "connected",        fmt: "num" },
    { label: "Connect Rate",   key: "connect_rate",     fmt: "pct" },
    { label: "Incoming",       key: "incoming",         fmt: "num" },
    { label: "Outgoing",       key: "outgoing",         fmt: "num" },
    { label: "Not Connected",  key: "missed",           fmt: "num" },
    { label: "Unique Clients", key: "unique_clients",   fmt: "num" },
    { label: "Total Duration", key: "total_duration",   fmt: "dur" },
    { label: "Active Agents",  key: "active_employees", fmt: "num" },
  ];
  function fmtM(val: any, fmt: string) {
    if (val == null) return "—";
    if (fmt === "pct") return val.toFixed(1) + "%";
    if (fmt === "dur") return formatDuration(val);
    return formatNumber(val);
  }
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", borderBottom: "1px solid var(--border)" }}>
        <div style={{ padding: "12px 16px", background: "var(--subtle)" }}>
          <p style={{ fontSize: 11, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em", margin: 0 }}>Metric</p>
        </div>
        {sources.map(s => (
          <div key={s.name} style={{ padding: "12px 16px", borderLeft: "1px solid var(--border)", textAlign: "center", background: s.color === "#FF1493" ? "rgba(255,20,147,0.05)" : "rgba(37,99,235,0.05)" }}>
            <p style={{ fontSize: 13, fontWeight: 800, color: s.color, margin: 0 }}>{s.name}</p>
          </div>
        ))}
      </div>
      {metrics.map((m, i) => (
        <div key={m.key} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", background: i % 2 === 0 ? "var(--card)" : "var(--subtle)", borderBottom: i < metrics.length - 1 ? "1px solid var(--border)" : "none" }}>
          <div style={{ padding: "9px 16px", display: "flex", alignItems: "center" }}>
            <p style={{ fontSize: 13, color: "var(--muted)", margin: 0 }}>{m.label}</p>
          </div>
          {sources.map(s => (
            <div key={s.name} style={{ padding: "9px 16px", borderLeft: "1px solid var(--border)", textAlign: "center" }}>
              {s.loading ? <span style={{ fontSize: 12, color: "var(--faint)" }}>…</span>
                : <p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", margin: 0 }}>{fmtM(s.data?.[m.key], m.fmt)}</p>}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}


function BreakdownPieCard({ dates, timeParams, teamId, donutData }: { dates: any; timeParams: any; teamId?: number; donutData: any[] }) {
  const sf = useCallDistribution(dates, "smartflo", timeParams, teamId);
  const cy = useCallDistribution(dates, "callyzer", timeParams, teamId);
  const sources = [
    { name: "Smartflo", color: "#FF1493", bg: "rgba(255,20,147,0.07)", border: "rgba(255,20,147,0.20)", data: sf.data, loading: sf.isLoading },
    { name: "Callyzer", color: "#2563EB", bg: "rgba(37,99,235,0.07)",  border: "rgba(37,99,235,0.20)",  data: cy.data, loading: cy.isLoading },
  ];
  return (
    <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", padding: "16px 20px", boxShadow: "var(--shadow-sm)" }}>
      <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--faint)", margin: "0 0 8px" }}>Call Breakdown</p>
      <ResponsiveContainer width="100%" height={145}>
        <PieChart>
          <Pie data={donutData} cx="50%" cy="50%" innerRadius={38} outerRadius={60} paddingAngle={3} dataKey="value">
            {donutData.map((_, i) => <Cell key={i} fill={["#2563EB","#FF1493","#F79009"][i]} />)}
          </Pie>
          <Tooltip formatter={(v: any) => formatNumber(v)} />
          <Legend iconType="circle" iconSize={7} formatter={v => <span style={{ fontSize: 11, color: "var(--muted)" }}>{v}</span>} />
        </PieChart>
      </ResponsiveContainer>
      {/* Source cards below pie */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
        {sources.map(s => (
          <div key={s.name} style={{ background: s.bg, border: `1px solid ${s.border}`, borderRadius: "var(--r-md)", padding: "10px 12px" }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: s.color, margin: "0 0 4px" }}>{s.name}</p>
            {s.loading ? <p style={{ fontSize: 12, color: "var(--faint)", margin: 0 }}>…</p> : (
              <>
                <p style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.3px" }}>
                  {formatNumber(s.data?.total ?? 0)} <span style={{ fontSize: 12, fontWeight: 500, color: "var(--muted)" }}>calls</span>
                </p>
                <p style={{ fontSize: 12, color: "var(--muted)", margin: "2px 0 0" }}>
                  {(s.data?.connect_rate ?? 0).toFixed(1)}% connect
                </p>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const { dark } = useTheme();
  const [source, setSource] = useState<Source>("all");
  const [callType, setCallType] = useState("all");
  const [fromTime, setFromTime] = useState("");
  const [toTime, setToTime] = useState("");
  const [timePreset, setTimePreset] = useState("All Day");
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const [teamLeader, setTeamLeader] = useState<string | undefined>(undefined);
  const { user } = useAuth();
  const roleLevel = Number((user as any)?.role_level ?? 5);
  const canFilterTeam = roleLevel <= 3;
  const [activeTab, setActiveTab] = useState<"overview" | "analytics" | "activity">("overview");

  const timeParams: Record<string, string> = fromTime && toTime ? { from_time: fromTime, to_time: toTime } : {};
  const { data: teamsData } = useTeams();
  const { data: teamLeadersData } = useTeamLeaders();
  const summary      = useSummary({ ...dates, ...timeParams }, source, teamId, callType);
  const comparison   = useComparison(source, timeParams, teamId, callType);
  const activity     = useDailyActivity(dates, source, teamId, callType);
  const performers   = useTopPerformers(dates, source, teamId, callType);
  const hourly       = useHourlyActivity(dates, source, timeParams, teamId);
  const distribution = useCallDistribution(dates, source, timeParams, teamId);

  const s = summary.data;
  const c = comparison.data;
  const d = distribution.data;

  const applyTimePreset = (tp: typeof TIME_PRESETS[0]) => { setTimePreset(tp.label); setFromTime(tp.from); setToTime(tp.to); };
  const handleReset = () => { setFromTime(""); setToTime(""); setTimePreset("All Day"); applyPreset("today"); setSource("all"); setTeamId(undefined); setTeamLeader(undefined); setCallType("all"); };
  const handleRefresh = () => { summary.refetch(); comparison.refetch(); activity.refetch(); performers.refetch(); hourly.refetch(); distribution.refetch(); };

  const donutData = d ? [{ name: "Incoming", value: d.incoming }, { name: "Outgoing", value: d.outgoing }, { name: "Not Connected", value: d.missed }] : [];
  const hourlyData = (hourly.data ?? []).filter((h: any) => h.outgoing > 0 || h.incoming > 0).map((h: any) => ({ ...h, label: `${String(h.hour).padStart(2, "0")}:00` }));

  const selSt: React.CSSProperties = {
    fontSize: 12.5, fontFamily: "inherit", border: "1px solid var(--border)",
    borderRadius: "var(--r-md)", padding: "6px 12px",
    background: "var(--card)", color: teamId ? "var(--accent)" : "var(--muted)",
    cursor: "pointer", outline: "none", fontWeight: 500,
  };

  // KPI cards config — bold accent cards like reference image 2
  const kpiCards = s ? [
    { label: "Total Calls",   value: formatNumber(s.total_calls),        cls: "accent-card-pink",  icon: Phone      },
    { label: "Active Agents", value: formatNumber(s.active_agents),       cls: "accent-card-blue",  icon: Users      },
    { label: "Connect Rate",  value: pct(s.connect_rate),                cls: "accent-card-green", icon: TrendingUp },
    { label: "Talk Time",     value: formatDuration(s.talk_time_seconds), cls: "accent-card-amber", icon: Clock      },
  ] : [];

  return (
    <Layout>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.5px" }}>Dashboard</h1>
          <p style={{ fontSize: 13, color: "var(--muted)", margin: "3px 0 0" }}>Sales Intelligence</p>
        </div>
        <DateFilter preset={preset} fromDate={fromDate} toDate={toDate} onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* Controls */}
      <div className="dash-controls" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 22, flexWrap: "wrap" }}>
        {/* Source */}
        <ToggleGroup options={SOURCE_OPTS} value={source} onChange={(v: Source) => { setSource(v); if (v === "callyzer") setCallType("all"); }} />

        {/* Call type pills — Smartflo only */}
        {source !== "callyzer" && (
          <div style={{ display: "flex", gap: 4 }}>
            {[{ v: "Dialer", l: "Dialer" }, { v: "ClickToCall", l: "Click to Call" }].map(ct => (
              <button key={ct.v} onClick={() => setCallType(callType === ct.v ? "all" : ct.v)} style={{
                padding: "6px 14px", borderRadius: 20, fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
                border: `1.5px solid ${callType === ct.v ? "var(--ink)" : "var(--border)"}`,
                background: callType === ct.v ? "var(--ink)" : "transparent",
                color: callType === ct.v ? "var(--canvas)" : "var(--muted)",
                transition: "all 110ms",
              }}>{ct.l}</button>
            ))}
          </div>
        )}

        {/* Time of day presets */}
        <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3 }}>
          {TIME_PRESETS.map(tp => {
            const active = timePreset === tp.label;
            return (
              <button key={tp.label} onClick={() => applyTimePreset(tp)} style={{
                padding: "5px 13px", borderRadius: 8, border: "none",
                fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
                background: active ? "var(--card)" : "transparent",
                color: active ? "var(--ink)" : "var(--muted)",
                boxShadow: active ? "var(--shadow-xs)" : "none",
                transition: "all 110ms",
              }}>{tp.label}</button>
            );
          })}
        </div>

        {/* Custom time pickers */}
        <div className="time-pickers" style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <input type="time" value={fromTime} onChange={e => { setFromTime(e.target.value); setTimePreset("Custom"); }}
            style={{ fontSize: 12, border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: "5px 8px", background: "var(--card)", color: "var(--ink)", outline: "none" }} />
          <span style={{ fontSize: 12, color: "var(--faint)" }}>–</span>
          <input type="time" value={toTime} onChange={e => { setToTime(e.target.value); setTimePreset("Custom"); }}
            style={{ fontSize: 12, border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: "5px 8px", background: "var(--card)", color: "var(--ink)", outline: "none" }} />
        </div>

        {/* Team selector - visible to Admin/Manager only */}
        {canFilterTeam && (
          <select value={teamId ?? ""} onChange={e => setTeamId(e.target.value ? Number(e.target.value) : undefined)} style={selSt}>
            <option value="">All Teams</option>
            {(teamsData ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        {canFilterTeam && (
          <select value={teamLeader ?? ""} onChange={e => setTeamLeader(e.target.value || undefined)} style={selSt}>
            <option value="">All Team Leaders</option>
            {(teamLeadersData ?? []).map((tl: any) => <option key={tl.name} value={tl.name}>{tl.name}</option>)}
          </select>
        )}
        <button onClick={handleRefresh} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 13px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--card)", fontSize: 12.5, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 500 }}>
          <RefreshCw size={13} /> Refresh
        </button>
        <button onClick={handleReset} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 13px", borderRadius: "var(--r-md)", border: "1px solid rgba(240,68,56,0.25)", background: "rgba(240,68,56,0.08)", fontSize: 12.5, color: "var(--red)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
          <RotateCcw size={13} /> Reset
        </button>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3, width: "fit-content", marginBottom: 24 }}>
        {(["overview", "analytics", "activity"] as const).map(t => (
          <button key={t} onClick={() => setActiveTab(t)} style={{
            padding: "6px 20px", borderRadius: 9, border: "none",
            fontSize: 13, fontWeight: activeTab === t ? 700 : 500, fontFamily: "inherit", cursor: "pointer",
            background: activeTab === t ? "var(--accent)" : "transparent",
            color: activeTab === t ? "white" : "var(--muted)",
            boxShadow: activeTab === t ? "0 4px 12px rgba(255,20,147,0.30)" : "none",
            transition: "all 130ms",
          }}>{t === "activity" ? "Activity Board" : t.charAt(0).toUpperCase() + t.slice(1)}</button>
        ))}
      </div>

      {/* ── OVERVIEW ── */}
      {activeTab === "overview" && (
        <>
          {/* Source breakdown */}
          {source === "all" && d && (
            <div className="breakdown-grid" style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 16, marginBottom: 24 }}>
              <BreakdownPieCard dates={dates} timeParams={timeParams} teamId={teamId} donutData={donutData} />
              <SourceBreakdownCard dates={dates} timeParams={timeParams} teamId={teamId} />
            </div>
          )}

          {/* Period Comparison */}
          <div style={{ marginBottom: 26 }}>
            <div style={{ marginBottom: 14 }}>
              <p style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.3px" }}>Period Comparison</p>
              <p style={{ fontSize: 12.5, color: "var(--faint)", marginTop: 3 }}>Filters applied · Auto-refreshes every 10 min</p>
            </div>
            {comparison.isLoading ? <Spinner /> : c && (
              <div className="period-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14 }}>
                {[
                  { label: "Today",     period: c.today,     date: c.today.period.from,     isToday: true  },
                  { label: "Yesterday", period: c.yesterday, date: c.yesterday.period.from,  isToday: false },
                  { label: "Last Week", period: c.last_week, date: `${c.last_week.period.from} – ${c.last_week.period.to}`, isToday: false },
                ].map(col => (
                  <div key={col.label} style={{ background: "var(--card)", borderRadius: "var(--r-lg)", border: "1px solid var(--border)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
                    <div style={{ padding: "14px 18px", background: col.isToday ? "#12152B" : "var(--subtle)", borderBottom: "1px solid var(--border)" }}>
                      <p style={{ fontSize: 15, fontWeight: 800, color: col.isToday ? "white" : "var(--ink)", margin: 0, letterSpacing: "-0.3px" }}>{col.label}</p>
                      <p style={{ fontSize: 12, color: col.isToday ? "rgba(255,255,255,0.40)" : "var(--faint)", marginTop: 2 }}>{col.date}</p>
                    </div>
                    {COMP_ROWS.map((row, i) => {
                      const val = (col.period as any)[row.key];
                      const todayVal = (c.today as any)[row.key];
                      const yestVal = (c.yesterday as any)[row.key];
                      return (
                        <div key={row.key} style={{
                          display: "flex", alignItems: "center", justifyContent: "space-between",
                          padding: "9px 18px", borderBottom: i < COMP_ROWS.length - 1 ? "1px solid var(--border)" : "none",
                          background: i % 2 === 0 ? "var(--card)" : "var(--subtle)",
                        }}>
                          <p style={{ fontSize: 13, color: "var(--muted)", margin: 0 }}>{row.label}</p>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <p style={{ fontSize: 13, fontWeight: col.isToday ? 800 : 500, color: col.isToday ? "var(--ink)" : "var(--faint)", margin: 0 }}>{fmtVal(val, row.fmt)}</p>
                            {col.isToday && <Delta today={todayVal} yesterday={yestVal} />}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* KPI accent cards */}
          {summary.isLoading ? <Spinner /> : s && (
            <div className="kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 18 }}>
              {kpiCards.map((kpi, i) => (
                <div key={i} className={`accent-card ${kpi.cls} cm-lift`}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
                    <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.65)", margin: 0 }}>{kpi.label}</p>
                    <div style={{ width: 32, height: 32, borderRadius: 9, background: "rgba(255,255,255,0.15)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <kpi.icon size={15} color="white" />
                    </div>
                  </div>
                  <p style={{ fontSize: 30, fontWeight: 800, color: "white", letterSpacing: "-0.8px", margin: 0, lineHeight: 1 }}>{kpi.value}</p>
                </div>
              ))}
            </div>
          )}

          {/* Inbound / Outbound / Outcomes */}
          {s && (
            <div className="ioo-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 22 }}>
              {[
                { label: "Inbound",  icon: PhoneIncoming, color: "#2563EB", bg: "rgba(37,99,235,0.08)", vals: [{ l: "Calls", v: formatNumber(s.incoming) }, { l: "Duration", v: formatDuration(s.incoming_duration) }] },
                { label: "Outbound", icon: PhoneOutgoing, color: "#F79009", bg: "rgba(247,144,9,0.08)",  vals: [{ l: "Calls", v: formatNumber(s.outgoing) }, { l: "Duration", v: formatDuration(s.outgoing_duration) }] },
                { label: "Outcomes", icon: PhoneMissed,   color: "#12B76A", bg: "rgba(18,183,106,0.08)", vals: [{ l: "Connected", v: formatNumber(s.connected) }, { l: "Not Connected", v: formatNumber(s.missed) }] },
              ].map(card => (
                <div key={card.label} style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", padding: "18px 22px", boxShadow: "var(--shadow-sm)" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 16 }}>
                    <div style={{ width: 30, height: 30, borderRadius: 8, background: card.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <card.icon size={14} color={card.color} />
                    </div>
                    <p style={{ fontSize: 12, fontWeight: 700, color: "var(--ink)", margin: 0, textTransform: "uppercase", letterSpacing: "0.07em" }}>{card.label}</p>
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                    {card.vals.map(v => (
                      <div key={v.l}>
                        <p style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>{v.l}</p>
                        <p style={{ fontSize: 22, fontWeight: 800, color: card.color, margin: 0, letterSpacing: "-0.3px" }}>{v.v}</p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Daily Activity chart */}
          <div style={{ marginBottom: 22 }}>
            <SectionCard title="Daily Activity">
              <div style={{ padding: "16px 20px" }}>
                {activity.isLoading ? <Spinner /> : (
                  <ResponsiveContainer width="100%" height={185}>
                    <BarChart data={activity.data ?? []} margin={{ top: 4, right: 0, bottom: 0, left: -20 }} barCategoryGap="35%">
                      <XAxis dataKey="day" tick={{ fontSize: 11, fill: "var(--faint)" }} tickFormatter={d => d.slice(5)} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "var(--faint)" }} axisLine={false} tickLine={false} />
                      <Tooltip content={<ChartTip />} cursor={{ fill: "var(--subtle)" }} />
                      <Bar dataKey="outgoing" name="Outgoing" fill="#FF1493" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="incoming" name="Incoming" fill="#2563EB" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </SectionCard>
          </div>

          {/* Top Performers */}
          <SectionCard title="Top Performers">
            {performers.isLoading ? <Spinner /> : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                      {["Name", "Calls", "Connected", "Connect %", "Talk Time", "Avg Dur", "Productive", "Leads"].map((h, i) => (
                        <th key={h} style={{ padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", textAlign: i === 0 ? "left" : "right", whiteSpace: "nowrap" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(performers.data ?? []).filter(p => p.agent_name).slice(0, 10).map((p, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid var(--border)", transition: "background 100ms" }}
                        onMouseEnter={e => (e.currentTarget.style.background = "var(--card-hover)")}
                        onMouseLeave={e => (e.currentTarget.style.background = "")}>
                        <td style={{ padding: "11px 16px", fontWeight: 700, color: "var(--ink)" }}>{p.agent_name}</td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{formatNumber(p.calls)}</td>
                        <td style={{ padding: "11px 16px", color: "var(--green)", fontWeight: 700, textAlign: "right" }}>{formatNumber(p.connected)}</td>
                        <td style={{ padding: "11px 16px", textAlign: "right", fontWeight: 700, color: p.connect_rate >= 50 ? "var(--green)" : p.connect_rate >= 20 ? "var(--amber)" : "var(--red)" }}>{pct(p.connect_rate)}</td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{formatDuration(p.talk_time)}</td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{formatDuration(p.avg_duration)}</td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{p.productive}</td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{formatNumber(p.leads)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </>
      )}

      {/* ── ANALYTICS ── */}
      {activeTab === "analytics" && (
        <>
          <div className="analytics-grid" style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 16, marginBottom: 22 }}>
            <SectionCard title="Call Distribution">
              <div style={{ padding: "16px 20px" }}>
                {distribution.isLoading ? <Spinner /> : d && (
                  <>
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie data={donutData} cx="50%" cy="50%" innerRadius={55} outerRadius={82} paddingAngle={3} dataKey="value">
                          {donutData.map((_, i) => <Cell key={i} fill={["#2563EB","#FF1493","#F79009"][i]} />)}
                        </Pie>
                        <Tooltip formatter={(v: any) => formatNumber(v)} />
                        <Legend iconType="circle" iconSize={7} formatter={v => <span style={{ fontSize: 11, color: "var(--muted)" }}>{v}</span>} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                      {[
                        { label: "Connect Rate",   value: pct(d.connect_rate),            color: "var(--green)"  },
                        { label: "Unique Clients", value: formatNumber(d.unique_clients),  color: "var(--blue)"   },
                        { label: "Active Agents",  value: formatNumber(d.active_employees), color: "var(--amber)"  },
                        { label: "Total Duration", value: formatDuration(d.total_duration), color: "var(--accent)" },
                      ].map(item => (
                        <div key={item.label} style={{ background: "var(--subtle)", borderRadius: "var(--r-md)", padding: "9px 12px" }}>
                          <p style={{ fontSize: 10, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>{item.label}</p>
                          <p style={{ fontSize: 17, fontWeight: 800, color: item.color, margin: "3px 0 0" }}>{item.value}</p>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </SectionCard>
            <SectionCard title="Detailed Summary" sub="Connected calls, unique clients, durations">
              <div style={{ padding: "16px 20px" }}>
                {distribution.isLoading ? <Spinner /> : d && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16 }}>
                    {[
                      { label: "Total Calls",       value: formatNumber(d.total),              color: "var(--ink)"    },
                      { label: "Connected",         value: formatNumber(d.connected),           color: "var(--green)"  },
                      { label: "Connect Rate",      value: pct(d.connect_rate),                color: "var(--green)"  },
                      { label: "Total Duration",    value: formatDuration(d.total_duration),    color: "var(--blue)"   },
                      { label: "Unique Clients",    value: formatNumber(d.unique_clients),      color: "var(--purple)" },
                      { label: "Active Employees",  value: formatNumber(d.active_employees),    color: "var(--amber)"  },
                      { label: "Incoming",          value: formatNumber(d.incoming),            color: "var(--blue)"   },
                      { label: "Incoming Duration", value: formatDuration(d.incoming_duration), color: "var(--blue)"   },
                      { label: "Outgoing",          value: formatNumber(d.outgoing),            color: "var(--amber)"  },
                      { label: "Outgoing Duration", value: formatDuration(d.outgoing_duration), color: "var(--amber)"  },
                      { label: "Not Connected",     value: formatNumber(d.missed),              color: "var(--red)"    },
                    ].map(item => (
                      <div key={item.label} style={{ borderBottom: "1px solid var(--border)", paddingBottom: 12 }}>
                        <p style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 }}>{item.label}</p>
                        <p style={{ fontSize: 21, fontWeight: 800, color: item.color, margin: "4px 0 0", letterSpacing: "-0.4px" }}>{item.value}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </SectionCard>
          </div>

          <div style={{ marginBottom: 22 }}>
            <SectionCard title="Calls by Hour of Day" sub="Peak calling hours">
              <div style={{ padding: "16px 20px" }}>
                {hourly.isLoading ? <Spinner /> : (
                  <ResponsiveContainer width="100%" height={215}>
                    <BarChart data={hourlyData} margin={{ top: 4, right: 0, bottom: 0, left: -20 }} barCategoryGap="30%">
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--faint)" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "var(--faint)" }} axisLine={false} tickLine={false} />
                      <Tooltip content={<HourTip />} cursor={{ fill: "var(--subtle)" }} />
                      <Bar dataKey="outgoing" name="Outgoing" fill="#FF1493" radius={[4, 4, 0, 0]} stackId="a" />
                      <Bar dataKey="incoming" name="Incoming" fill="#2563EB" radius={[4, 4, 0, 0]} stackId="a" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </SectionCard>
          </div>

          <SectionCard title="Connections by Hour" sub="When do leads pick up?">
            <div style={{ padding: "16px 20px" }}>
              {hourly.isLoading ? <Spinner /> : (
                <ResponsiveContainer width="100%" height={195}>
                  <BarChart data={hourlyData} margin={{ top: 4, right: 0, bottom: 0, left: -20 }} barCategoryGap="30%">
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "var(--faint)" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: "var(--faint)" }} axisLine={false} tickLine={false} />
                    <Tooltip content={<HourTip />} cursor={{ fill: "var(--subtle)" }} />
                    <Bar dataKey="connected" name="Connected" fill="#12B76A" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </SectionCard>
        </>
      )}

      {activeTab === "activity" && <ActivityBoard source={source} teamId={teamId} teamLeader={teamLeader} dates={dates} />}
    </Layout>
  );
}
