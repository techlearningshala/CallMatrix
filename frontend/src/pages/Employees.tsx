import { useState, useMemo } from "react";
import { Users, TrendingUp, Phone, Star, Download, PhoneIncoming, PhoneOutgoing, Target } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useEmployees } from "../api/hooks";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, pct } from "../lib/utils";

const SOURCE_OPTIONS: { value: Source; label: string; color: string }[] = [
  { value: "all",      label: "All",      color: "#6B7280" },
  { value: "smartflo", label: "Smartflo", color: "#FF1493" },
  { value: "callyzer", label: "Callyzer", color: "#0EA5E9" },
];

const TABS = ["Leaderboard", "Scorecard"] as const;
type Tab = typeof TABS[number];

function MiniBar({ value, max, color = "#FF1493" }: { value: number; max: number; color?: string }) {
  const p = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div style={{ width: "100%", height: 4, background: "#F1F5F9", borderRadius: 2, marginTop: 4 }}>
      <div style={{ width: `${p}%`, height: "100%", background: color, borderRadius: 2 }} />
    </div>
  );
}

function exportCSV(agents: any[]) {
  const headers = ["Name","Number","Calls","Outgoing","Incoming","Connected","Connect%","TalkTime","AvgDur","Productive","Leads"];
  const rows = agents.map(e => [
    `"${e.agent_name ?? ""}"`,
    `"${(e.agent_number ?? "").split(",")[0].trim()}"`,
    e.calls, e.outgoing, e.incoming, e.connected,
    e.connect_rate, e.talk_time, e.avg_duration ?? 0,
    e.productive, e.unique_leads
  ]);
  const csv = [headers, ...rows].map(r => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "employees.csv"; a.click();
  URL.revokeObjectURL(url);
}

export default function Employees() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<Source>("all");
  const [tab, setTab] = useState<Tab>("Leaderboard");
  const { data, isLoading } = useEmployees(dates, source);

  const agents = useMemo(() => (data ?? []).filter(e => e.agent_name), [data]);
  const filtered = useMemo(() => agents.filter(e =>
    !search || e.agent_name!.toLowerCase().includes(search.toLowerCase()) ||
    (e.agent_number ?? "").includes(search)
  ), [agents, search]);

  const totalCalls      = agents.reduce((s, e) => s + e.calls, 0);
  const totalIncoming   = agents.reduce((s, e) => s + e.incoming, 0);
  const totalOutgoing   = agents.reduce((s, e) => s + e.outgoing, 0);
  const totalTalkTime   = agents.reduce((s, e) => s + e.talk_time, 0);
  const totalConnected  = agents.reduce((s, e) => s + e.connected, 0);
  const totalMissed     = totalCalls - totalConnected;
  const totalProductive = agents.reduce((s, e) => s + e.productive, 0);
  const avgRate         = agents.length ? agents.reduce((s, e) => s + e.connect_rate, 0) / agents.length : 0;
  const top             = agents.length ? agents.reduce((a, b) => a.calls > b.calls ? a : b) : null;
  const maxCalls        = agents.length ? Math.max(...agents.map(e => e.calls)) : 1;
  const maxTalk         = agents.length ? Math.max(...agents.map(e => e.talk_time)) : 1;
  const card: React.CSSProperties = { background: "white", borderRadius: 12, border: "1px solid #F1F5F9", padding: "16px 20px", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" };

  return (
    <Layout>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#0F172A", margin: 0 }}>Employees</h1>
          <p style={{ fontSize: 13, color: "#94A3B8", marginTop: 2 }}>Performance metrics, scorecard, and analytics</p>
        </div>
        <DateFilter preset={preset} fromDate={fromDate} toDate={toDate} onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", gap: 2, background: "#F8FAFC", borderRadius: 8, padding: 3, border: "1px solid #E2E8F0" }}>
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)} style={{ padding: "5px 16px", borderRadius: 6, border: "none", fontSize: 13, fontWeight: 500, cursor: "pointer",
              background: tab === t ? "white" : "transparent", color: tab === t ? "#0F172A" : "#94A3B8",
              boxShadow: tab === t ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}>{t}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div style={{ display: "flex", gap: 3, background: "#F8FAFC", borderRadius: 8, padding: 3, border: "1px solid #E2E8F0" }}>
            {SOURCE_OPTIONS.map(opt => (
              <button key={opt.value} onClick={() => setSource(opt.value)} style={{ padding: "5px 12px", borderRadius: 6, border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer",
                background: source === opt.value ? "white" : "transparent", color: source === opt.value ? opt.color : "#94A3B8",
                boxShadow: source === opt.value ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}>{opt.label}</button>
            ))}
          </div>
          <button onClick={() => exportCSV(filtered)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8,
            border: "1px solid #E2E8F0", background: "white", fontSize: 12, fontWeight: 600, color: "#64748B", cursor: "pointer" }}>
            <Download size={13} /> CSV
          </button>
        </div>
      </div>

      {isLoading ? <Spinner /> : (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))", gap: 12, marginBottom: 12 }}>
            {([
              { label: "Total Counsellors", value: agents.length,            icon: Users,      color: "#6366F1" },
              { label: "Avg Connect Rate",  value: pct(avgRate),             icon: TrendingUp, color: "#10B981" },
              { label: "Top Performer",     value: top?.agent_name ?? "—",   icon: Star,       color: "#F59E0B", sub: top ? `${formatNumber(top.calls)} calls` : "" },
              { label: "Total Calls",       value: formatNumber(totalCalls),  icon: Phone,      color: "#8B5CF6" },
            ] as const).map((c, idx) => (
              <div key={idx} style={card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <p style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "#94A3B8" }}>{c.label}</p>
                  <div style={{ width: 32, height: 32, borderRadius: 8, background: c.color + "15", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <c.icon size={15} color={c.color} />
                  </div>
                </div>
                <p style={{ fontSize: 24, fontWeight: 700, color: "#0F172A", letterSpacing: "-0.5px", lineHeight: 1 }}>{c.value}</p>
                {"sub" in c && c.sub && <p style={{ fontSize: 12, color: "#94A3B8", marginTop: 4 }}>{c.sub}</p>}
              </div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <div style={{ width: 28, height: 28, borderRadius: 7, background: "#EFF6FF", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <PhoneIncoming size={13} color="#3B82F6" />
                </div>
                <div>
                  <p style={{ fontSize: 12, fontWeight: 600, color: "#0F172A", margin: 0 }}>Inbound</p>
                  <p style={{ fontSize: 11, color: "#94A3B8", margin: 0 }}>Calls received</p>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 2 }}>Total</p><p style={{ fontSize: 20, fontWeight: 700, color: "#0F172A" }}>{formatNumber(totalIncoming)}</p></div>
                <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 2 }}>Talk Time</p><p style={{ fontSize: 20, fontWeight: 700, color: "#3B82F6" }}>{formatDuration(totalTalkTime)}</p></div>
              </div>
            </div>
            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <div style={{ width: 28, height: 28, borderRadius: 7, background: "#FFF7ED", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <PhoneOutgoing size={13} color="#F97316" />
                </div>
                <div>
                  <p style={{ fontSize: 12, fontWeight: 600, color: "#0F172A", margin: 0 }}>Outbound</p>
                  <p style={{ fontSize: 11, color: "#94A3B8", margin: 0 }}>Calls made</p>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 2 }}>Total</p><p style={{ fontSize: 20, fontWeight: 700, color: "#0F172A" }}>{formatNumber(totalOutgoing)}</p></div>
                <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 2 }}>Productive</p><p style={{ fontSize: 20, fontWeight: 700, color: "#F97316" }}>{formatNumber(totalProductive)}</p></div>
              </div>
            </div>
            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <div style={{ width: 28, height: 28, borderRadius: 7, background: "#F0FDF4", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Target size={13} color="#10B981" />
                </div>
                <div>
                  <p style={{ fontSize: 12, fontWeight: 600, color: "#0F172A", margin: 0 }}>Outcomes</p>
                  <p style={{ fontSize: 11, color: "#94A3B8", margin: 0 }}>Results summary</p>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 2 }}>Connected</p><p style={{ fontSize: 20, fontWeight: 700, color: "#10B981" }}>{formatNumber(totalConnected)}</p></div>
                <div><p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", marginBottom: 2 }}>Missed</p><p style={{ fontSize: 20, fontWeight: 700, color: "#EF4444" }}>{formatNumber(totalMissed)}</p></div>
              </div>
            </div>
          </div>

          <div style={{ background: "white", borderRadius: 12, border: "1px solid #F1F5F9", overflow: "hidden", boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }}>
            <div style={{ padding: "12px 16px", borderBottom: "1px solid #F1F5F9", display: "flex", alignItems: "center", gap: 10 }}>
              <input type="text" placeholder="Search by name or number..." value={search} onChange={e => setSearch(e.target.value)}
                style={{ flex: 1, fontSize: 13, border: "1px solid #E2E8F0", borderRadius: 8, padding: "7px 12px", outline: "none", color: "#0F172A" }} />
              <span style={{ fontSize: 12, color: "#94A3B8", whiteSpace: "nowrap" }}>{filtered.length} agents</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              {tab === "Leaderboard" ? (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #F1F5F9", background: "#FAFAFA" }}>
                      {["#","Name","Calls","Outgoing","Incoming","Connected","Connect %","Talk Time","Avg Dur","Productive","Leads"].map(h => (
                        <th key={h} style={{ padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#94A3B8", textAlign: "left", whiteSpace: "nowrap" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((e, i) => (
                      <tr key={e.agent_number ?? i} style={{ borderBottom: "1px solid #F8FAFC" }}
                        onMouseEnter={el => (el.currentTarget.style.background = "#FAFAFA")}
                        onMouseLeave={el => (el.currentTarget.style.background = "")}>
                        <td style={{ padding: "10px 12px", color: "#CBD5E1", fontSize: 12 }}>{i + 1}</td>
                        <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                          <p style={{ fontWeight: 600, color: "#0F172A", margin: 0 }}>{e.agent_name}</p>
                          <p style={{ fontSize: 11, color: "#94A3B8", margin: 0 }}>{e.agent_number ?? "—"}</p>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <p style={{ fontWeight: 700, color: "#0F172A", margin: 0 }}>{formatNumber(e.calls)}</p>
                          <MiniBar value={e.calls} max={maxCalls} color="#6366F1" />
                        </td>
                        <td style={{ padding: "10px 12px", color: "#64748B" }}>{formatNumber(e.outgoing)}</td>
                        <td style={{ padding: "10px 12px", color: "#64748B" }}>{formatNumber(e.incoming)}</td>
                        <td style={{ padding: "10px 12px", color: "#10B981", fontWeight: 600 }}>{formatNumber(e.connected)}</td>
                        <td style={{ padding: "10px 12px" }}>
                          <span style={{ fontWeight: 600, color: e.connect_rate >= 50 ? "#10B981" : e.connect_rate >= 20 ? "#F59E0B" : "#EF4444" }}>{pct(e.connect_rate)}</span>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <p style={{ color: "#64748B", margin: 0 }}>{formatDuration(e.talk_time)}</p>
                          <MiniBar value={e.talk_time} max={maxTalk} color="#10B981" />
                        </td>
                        <td style={{ padding: "10px 12px", color: "#64748B" }}>{formatDuration(e.avg_duration ?? 0)}</td>
                        <td style={{ padding: "10px 12px", color: "#64748B" }}>{e.productive}</td>
                        <td style={{ padding: "10px 12px", color: "#64748B" }}>{formatNumber(e.unique_leads)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid #F1F5F9", background: "#FAFAFA" }}>
                      {["#","Name","Grade","Score","Connect Rate","Avg Duration","Talk/Call","Productive %","Leads/Call"].map(h => (
                        <th key={h} style={{ padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#94A3B8", textAlign: "left", whiteSpace: "nowrap" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...filtered].sort((a, b) => {
                      const sa = Math.round((a.connect_rate * 0.4) + (Math.min(a.productive / Math.max(a.calls, 1) * 100, 100) * 0.3) + (Math.min((a.avg_duration ?? 0) / 120, 1) * 100 * 0.2) + (Math.min(a.unique_leads / Math.max(a.calls, 1) * 100, 100) * 0.1));
                      const sb = Math.round((b.connect_rate * 0.4) + (Math.min(b.productive / Math.max(b.calls, 1) * 100, 100) * 0.3) + (Math.min((b.avg_duration ?? 0) / 120, 1) * 100 * 0.2) + (Math.min(b.unique_leads / Math.max(b.calls, 1) * 100, 100) * 0.1));
                      return sb - sa;
                    }).map((e, i) => {
                      const score = Math.round((e.connect_rate * 0.4) + (Math.min(e.productive / Math.max(e.calls, 1) * 100, 100) * 0.3) + (Math.min((e.avg_duration ?? 0) / 120, 1) * 100 * 0.2) + (Math.min(e.unique_leads / Math.max(e.calls, 1) * 100, 100) * 0.1));
                      const grade = score >= 75 ? "A" : score >= 55 ? "B" : score >= 35 ? "C" : "D";
                      const gc = score >= 75 ? "#10B981" : score >= 55 ? "#3B82F6" : score >= 35 ? "#F59E0B" : "#EF4444";
                      const tpc = e.calls > 0 ? Math.round(e.talk_time / e.calls) : 0;
                      const lpc = e.calls > 0 ? (e.unique_leads / e.calls).toFixed(2) : "0.00";
                      const prodPct = e.calls > 0 ? Math.round(e.productive / e.calls * 100) : 0;
                      return (
                        <tr key={e.agent_number ?? i} style={{ borderBottom: "1px solid #F8FAFC" }}
                          onMouseEnter={el => (el.currentTarget.style.background = "#FAFAFA")}
                          onMouseLeave={el => (el.currentTarget.style.background = "")}>
                          <td style={{ padding: "10px 12px", color: "#CBD5E1", fontSize: 12 }}>{i + 1}</td>
                          <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                            <p style={{ fontWeight: 600, color: "#0F172A", margin: 0 }}>{e.agent_name}</p>
                            <p style={{ fontSize: 11, color: "#94A3B8", margin: 0 }}>{formatNumber(e.calls)} calls total</p>
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: 6, background: gc + "18", fontSize: 14, fontWeight: 800, color: gc }}>{grade}</span>
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <div style={{ width: 60, height: 6, background: "#F1F5F9", borderRadius: 3 }}>
                                <div style={{ width: `${score}%`, height: "100%", background: gc, borderRadius: 3 }} />
                              </div>
                              <span style={{ fontSize: 12, fontWeight: 700, color: gc }}>{score}</span>
                            </div>
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            <span style={{ fontWeight: 600, color: e.connect_rate >= 50 ? "#10B981" : e.connect_rate >= 20 ? "#F59E0B" : "#EF4444" }}>{pct(e.connect_rate)}</span>
                          </td>
                          <td style={{ padding: "10px 12px", color: "#64748B" }}>{formatDuration(e.avg_duration ?? 0)}</td>
                          <td style={{ padding: "10px 12px", color: "#64748B" }}>{formatDuration(tpc)}<span style={{ fontSize: 10, color: "#94A3B8" }}>/call</span></td>
                          <td style={{ padding: "10px 12px" }}>
                            <span style={{ color: prodPct >= 20 ? "#8B5CF6" : "#94A3B8", fontWeight: prodPct >= 20 ? 600 : 400 }}>{prodPct}%</span>
                          </td>
                          <td style={{ padding: "10px 12px", color: "#64748B" }}>{lpc}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </Layout>
  );
}
