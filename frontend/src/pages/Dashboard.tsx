import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from "recharts";
import { PhoneIncoming, PhoneOutgoing, PhoneMissed } from "lucide-react";
import Layout from "../components/Layout";
import StatCard from "../components/StatCard";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useSummary, useComparison, useDailyActivity, useTopPerformers } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, pct, connectRateColor } from "../lib/utils";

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

function CompRow({ label, today, yesterday, lastWeek }: { label: string; today: string | number; yesterday: string | number; lastWeek: string | number }) {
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
  const summary    = useSummary(dates);
  const comparison = useComparison();
  const activity   = useDailyActivity(dates);
  const performers = useTopPerformers(dates);
  const s = summary.data;
  const c = comparison.data;

  return (
    <Layout>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Dashboard</h1>
          <p className="text-sm text-muted mt-0.5">Sales Intelligence</p>
        </div>
        <DateFilter preset={preset} fromDate={fromDate} toDate={toDate}
          onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {summary.isLoading ? <Spinner /> : s && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Total Calls"   value={formatNumber(s.total_calls)} />
          <StatCard label="Active Agents" value={formatNumber(s.active_agents)} />
          <StatCard label="Connect Rate"  value={pct(s.connect_rate)} />
          <StatCard label="Talk Time"     value={formatDuration(s.talk_time_seconds)} />
        </div>
      )}

      {s && (
        <div className="grid grid-cols-3 gap-4 mb-6">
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
              <div><p className="text-xs text-faint mb-1">Connected</p><p className="text-xl font-bold tracking-tight" style={{color:"#10B981"}}>{formatNumber(s.connected)}</p></div>
              <div><p className="text-xs text-faint mb-1">Missed</p><p className="text-xl font-bold tracking-tight" style={{color:"#EF4444"}}>{formatNumber(s.missed)}</p></div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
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
                  <Bar dataKey="incoming" name="Incoming" fill="#E5E4DF"  radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <Card title="Top Performers">
        {performers.isLoading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead>
                <tr className="border-b border-line">
                  {["Name","Calls","Connected","Connect %","Talk Time","Avg Dur","Productive","Leads"].map((h, i) => (
                    <th key={h} className={`py-3 px-4 text-xs font-semibold uppercase tracking-widest text-faint ${i === 0 ? "text-left" : "text-right"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(performers.data ?? []).filter(p => p.agent_name).slice(0, 10).map(p => (
                  <tr key={p.agent_number ?? p.agent_name} className="border-b border-line">
                    <td className="py-3 px-4 font-medium text-ink">{p.agent_name}</td>
                    <td className="py-3 px-4 text-muted text-right">{formatNumber(p.calls)}</td>
                    <td className="py-3 px-4 text-right font-medium" style={{color:"#10B981"}}>{formatNumber(p.connected)}</td>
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
