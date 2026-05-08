import { useState } from "react";
import { Users, TrendingUp, Phone, Star } from "lucide-react";
import Layout from "../components/Layout";
import StatCard from "../components/StatCard";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useEmployees } from "../api/hooks";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, pct, connectRateColor } from "../lib/utils";

const SOURCE_OPTIONS: { value: Source; label: string; color: string }[] = [
  { value: "all",      label: "All",      color: "#6B7280" },
  { value: "smartflo", label: "Smartflo", color: "#FF1493" },
  { value: "callyzer", label: "Callyzer", color: "#0EA5E9" },
];

export default function Employees() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<Source>("all");

  const { data, isLoading } = useEmployees(dates, source);

  const agents = (data ?? []).filter(e => e.agent_name);
  const filtered = agents.filter(e =>
    !search || e.agent_name!.toLowerCase().includes(search.toLowerCase()) ||
    (e.agent_number ?? "").includes(search)
  );

  const totalCalls = agents.reduce((s, e) => s + e.calls, 0);
  const avgConnectRate = agents.length
    ? agents.reduce((s, e) => s + e.connect_rate, 0) / agents.length : 0;
  const top = agents.length ? agents.reduce((a, b) => (a.calls > b.calls ? a : b)) : null;

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Employees</h1>
          <p className="text-slate-500 text-sm mt-0.5">Performance metrics across all agents</p>
        </div>
        <DateFilter preset={preset} fromDate={fromDate} toDate={toDate}
          onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* Source Toggle */}
      <div style={{ display:"flex", gap:4, background:"#F3F4F6", borderRadius:8, padding:4, marginBottom:20, width:"fit-content" }}>
        {SOURCE_OPTIONS.map(opt => (
          <button key={opt.value} onClick={() => setSource(opt.value)}
            style={{ padding:"5px 14px", borderRadius:6, border:"none", fontSize:12, fontWeight:600, cursor:"pointer",
              background: source === opt.value ? "white" : "transparent",
              color: source === opt.value ? opt.color : "#9CA3AF",
              boxShadow: source === opt.value ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}>
            {opt.label}
          </button>
        ))}
      </div>

      {isLoading ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatCard label="Total Agents"    value={agents.length} icon={Users} iconColor="text-accent" />
            <StatCard label="Avg Connect Rate" value={pct(avgConnectRate)} icon={TrendingUp} iconColor="text-green-500" />
            <StatCard label="Top Performer"   value={top?.agent_name ?? "—"} icon={Star} iconColor="text-amber-500" sub={top ? `${formatNumber(top.calls)} calls` : ""} />
            <StatCard label="Total Calls"     value={formatNumber(totalCalls)} icon={Phone} iconColor="text-purple-500" />
          </div>

          <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
              <input type="text" placeholder="Search by name or number…" value={search}
                onChange={e => setSearch(e.target.value)}
                className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent" />
              <span className="text-xs text-slate-400">{filtered.length} agents</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50">
                    {["#","Name","Number","Calls","Outgoing","Incoming","Connected","Connect %","Talk Time","Avg Dur","Productive","Unique Leads","Active Days"].map(h => (
                      <th key={h} className="py-2.5 px-3 text-xs font-medium text-slate-500 text-left whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e, i) => (
                    <tr key={e.agent_number ?? i} className="border-b border-slate-50 hover:bg-slate-50/50">
                      <td className="py-2.5 px-3 text-slate-400 text-xs">{i + 1}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">{e.agent_name}</td>
                      <td className="py-2.5 px-3 text-slate-500 text-xs whitespace-nowrap">{e.agent_number ?? "—"}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">{formatNumber(e.calls)}</td>
                      <td className="py-2.5 px-3 text-slate-600">{formatNumber(e.outgoing)}</td>
                      <td className="py-2.5 px-3 text-slate-600">{formatNumber(e.incoming)}</td>
                      <td className="py-2.5 px-3 text-green-600 font-medium">{formatNumber(e.connected)}</td>
                      <td className={`py-2.5 px-3 font-medium ${connectRateColor(e.connect_rate)}`}>{pct(e.connect_rate)}</td>
                      <td className="py-2.5 px-3 text-slate-600">{formatDuration(e.talk_time)}</td>
                      <td className="py-2.5 px-3 text-slate-600">{formatDuration(e.avg_duration ?? 0)}</td>
                      <td className="py-2.5 px-3 text-slate-600">{e.productive}</td>
                      <td className="py-2.5 px-3 text-slate-600">{formatNumber(e.unique_leads)}</td>
                      <td className="py-2.5 px-3 text-slate-600">{e.active_days}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}
