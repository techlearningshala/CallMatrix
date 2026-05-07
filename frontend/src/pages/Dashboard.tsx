import { useState, useEffect } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import { PhoneIncoming, PhoneOutgoing, PhoneMissed, RefreshCw } from "lucide-react";
import Layout from "../components/Layout";
import StatCard from "../components/StatCard";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useSummary, useComparison, useDailyActivity, useTopPerformers } from "../api/hooks";
import type { Source } from "../api/hooks";import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, pct, connectRateColor } from "../lib/utils";

const REFRESH_SECONDS = 10 * 60;

const SOURCE_OPTIONS: { value: Source; label: string; color: string }[] = [
  { value: "all",       label: "All Sources", color: "#6B7280" },
  { value: "smartflo",  label: "Smartflo",    color: "#FF1493" },
  { value: "callyzer",  label: "Callyzer",    color: "#0EA5E9" },
];

function SourceToggle({ source, onChange }: { source: Source; onChange: (s: Source) => void }) {
  return (
    <div style={{
      display: "flex", gap: 4,
      background: "#F3F4F6", borderRadius: 8, padding: 4,
    }}>
      {SOURCE_OPTIONS.map(opt => (
        <button
          key={opt.value}
          onClick={() => onChange(opt.value)}
          style={{
            padding: "5px 14px",
            borderRadius: 6,
            border: "none",
            fontSize: 12,
            fontWeight: 600,
            cursor: "pointer",
            transition: "all 0.15s",
            background: source === opt.value ? "white" : "transparent",
            color: source === opt.value ? opt.color : "#9CA3AF",
            boxShadow: source === opt.value ? "0 1px 3px rgba(0,0,0,0.1)" : "none",
          }}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function useCountdown(seconds: number, onComplete: () => void) {
  const [remaining, setRemaining] = useState(seconds);
  useEffect(() => {
    setRemaining(seconds);
    const interval = setInterval(() => {
      setRemaining(prev => {
        if (prev <= 1) { onComplete(); return seconds; }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds]);
  return remaining;
}

function CountdownTimer({ onRefresh }: { onRefresh: () => void }) {
  const remaining = useCountdown(REFRESH_SECONDS, onRefresh);
  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const progress = ((REFRESH_SECONDS - remaining) / REFRESH_SECONDS) * 100;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ position: "relative", width: 32, height: 32 }}>
        <svg width="32" height="32" style={{ transform: "rotate(-90deg)" }}>
          <circle cx="16" cy="16" r="13" fill="none" stroke="#E5E7EB" strokeWidth="2.5" />
          <circle
            cx="16" cy="16" r="13" fill="none"
            stroke="#FF1493" strokeWidth="2.5"
            strokeDasharray={`${2 * Math.PI * 13}`}
            strokeDashoffset={`${2 * Math.PI * 13 * (progress / 100)}`}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 1s linear" }}
          />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <RefreshCw size={11} color="#FF1493" />
        </div>
      </div>
      <div>
        <p style={{ fontSize: 11, color: "#9CA3AF", lineHeight: 1 }}>Next refresh</p>
        <p style={{ fontSize: 13, fontWeight: 600, color: "#374151", fontVariantNumeric: "tabular-nums" }}>
          {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
        </p>
      </div>
      <button
        onClick={onRefresh}
        style={{
          marginLeft: 4, padding: "4px 10px", borderRadius: 6,
          border: "1px solid #E5E7EB", background: "white",
          fontSize: 11, color: "#6B7280", cursor: "pointer", fontWeight: 500,
        }}
      >
        Refresh now
      </button>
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

function CompRow({ label, today, yesterday, lastWeek }: {
  label: string; today: string | number; yesterday: string | number; lastWeek: string | number;
}) {
  return (
    <tr className="border-b border-line"
      onMouseEnter={e => { (e.currentTarget as HTMLTableRowElement).style.background = "#F1F0ED"; }}
      onMouseLeave={e => { (e.currentTarget as HTMLTableRowElement).style.background = ""; }}>
      <td className="py-3 pl-6 text-sm text-muted">{label}</td>
      <td className="py-3 text-sm font-semibold text-ink text-right pr-6">{today}</td>
      <td className="py-3 text-sm text-muted text-right pr-6">{yesterday}</td>
      <td className="py-3 text-sm text-faint text-right pr-6">{lastWeek}</td>
    </tr>
  );
}

export default function Dashboard() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const [source, setSource] = useState<Source>("all");

  const summary    = useSummary(dates, source);
  const comparison = useComparison(source);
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

  const sourceColor = SOURCE_OPTIONS.find(o => o.value === source)?.color ?? "#FF1493";

  return (
    <Layout>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Dashboard</h1>
          <p className="text-sm text-muted mt-0.5">Sales Intelligence</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <DateFilter preset={preset} fromDate={fromDate} toDate={toDate}
            onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
        </div>
      </div>

      {/* Source Toggle */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <SourceToggle source={source} onChange={setSource} />
        <span style={{
          fontSize: 11, color: sourceColor, fontWeight: 600,
          background: `${sourceColor}15`, padding: "3px 10px",
          borderRadius: 20, border: `1px solid ${sourceColor}30`,
        }}>
          {source === "all" ? "Showing combined data from Smartflo + Callyzer" :
           source === "smartflo" ? "Showing Smartflo data only" :
           "Showing Callyzer data only"}
        </span>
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

      {/* Charts */}
      <div className="grid grid-cols-1 grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        <Card title="Period Comparison" sub="Today · Yesterday · Last Week">
          {comparison.isLoading ? <Spinner /> : c && (
            <table className="w-full">
              <thead>
                <tr className="border-b border-line">
                  <th className="py-3 pl-6 text-left" />
                  <th className="py-3 text-xs font-semibold uppercase tracking-widest text-ink text-right pr-6">Today</th>
                  <th className="py-3 text-xs font-semibold uppercase tracking-widest text-faint text-right pr-6">Yest.</th>
                  <th className="py-3 text-xs font-semibold uppercase tracking-widest text-faint text-right pr-6">–7d</th>
                </tr>
              </thead>
              <tbody>
                <CompRow label="Total Calls" today={formatNumber(c.today.total_calls)} yesterday={formatNumber(c.yesterday.total_calls)} lastWeek={formatNumber(c.last_week.total_calls)} />
                <CompRow label="Talk Time"   today={formatDuration(c.today.call_duration)} yesterday={formatDuration(c.yesterday.call_duration)} lastWeek={formatDuration(c.last_week.call_duration)} />
                <CompRow label="Incoming"    today={formatNumber(c.today.incoming)} yesterday={formatNumber(c.yesterday.incoming)} lastWeek={formatNumber(c.last_week.incoming)} />
                <CompRow label="Outgoing"    today={formatNumber(c.today.outgoing)} yesterday={formatNumber(c.yesterday.outgoing)} lastWeek={formatNumber(c.last_week.outgoing)} />
                <CompRow label="Missed"      today={formatNumber(c.today.missed)} yesterday={formatNumber(c.yesterday.missed)} lastWeek={formatNumber(c.last_week.missed)} />
              </tbody>
            </table>
          )}
        </Card>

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
