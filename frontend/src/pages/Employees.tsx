import { useState, useMemo } from "react";
import { Download, SlidersHorizontal } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useEmployees, useTeams, usePermissions } from "../api/hooks";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, pct } from "../lib/utils";

type SortDir = "asc" | "desc";

const SOURCE_OPTS: { value: Source; label: string }[] = [
  { value: "all",      label: "All"      },
  { value: "smartflo", label: "Smartflo" },
  { value: "callyzer", label: "Callyzer" },
];

function MiniBar({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div style={{ height: 3, background: "var(--border)", borderRadius: 2, marginTop: 4, width: "100%" }}>
      <div style={{ width: `${pct}%`, height: "100%", background: color, borderRadius: 2, transition: "width 0.3s" }} />
    </div>
  );
}

function SortTh({ label, col, sortKey, sortDir, onSort }: { label: string; col: string; sortKey: string; sortDir: SortDir; onSort: (c: string) => void }) {
  const active = sortKey === col;
  return (
    <th onClick={() => onSort(col)} style={{
      padding: "10px 16px", fontSize: 10.5, fontWeight: 700,
      textTransform: "uppercase", letterSpacing: "0.07em",
      color: active ? "var(--accent)" : "var(--faint)",
      textAlign: "right", whiteSpace: "nowrap", cursor: "pointer",
      userSelect: "none", transition: "color 110ms",
    }}>
      {label} {active ? (sortDir === "desc" ? "↓" : "↑") : ""}
    </th>
  );
}

function calcScore(e: any) {
  const cr = Math.min((e.connect_rate / 70) * 30, 30);
  const tt = Math.min((e.talk_time / 7200) * 30, 30);
  const lpc = e.calls > 0 ? e.unique_leads / e.calls : 0;
  const lp = Math.min(lpc * 100 * 20, 20);
  const cp = Math.min((e.calls / 250) * 20, 20);
  return Math.round(cr + tt + lp + cp);
}

const TARGET_CALLS    = 200;
const TARGET_CONNECT  = 30;
const TARGET_TALKTIME = 7200;
const TARGET_PRODUCTIVE = 50;
function kpiColor(pct: number) { return pct >= 90 ? "var(--green)" : pct >= 60 ? "var(--amber)" : "var(--red)"; }

export default function Employees() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const [source, setSource] = useState<Source>("all");
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("calls");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [view, setView] = useState<"leaderboard" | "scorecard">("leaderboard");

  const { data: teamsData } = useTeams();
  const { data: perms } = usePermissions();
  const canExport = perms?.employees?.export ?? true;

  const { data, isLoading } = useEmployees(dates, source, teamId);

  function handleSort(col: string) {
    if (sortKey === col) setSortDir(d => d === "desc" ? "asc" : "desc");
    else { setSortKey(col); setSortDir("desc"); }
  }

  const filtered = useMemo(() => {
    let rows = (data ?? []).filter(e => e.agent_name && (!search || e.agent_name.toLowerCase().includes(search.toLowerCase())));
    rows.sort((a, b) => {
      const av = (a as any)[sortKey] ?? 0;
      const bv = (b as any)[sortKey] ?? 0;
      return sortDir === "desc" ? bv - av : av - bv;
    });
    return rows;
  }, [data, search, sortKey, sortDir]);

  // Totals
  const totalCalls      = filtered.reduce((s, e) => s + e.calls, 0);
  const totalOutgoing   = filtered.reduce((s, e) => s + e.outgoing, 0);
  const totalIncoming   = filtered.reduce((s, e) => s + e.incoming, 0);
  const totalConnected  = filtered.reduce((s, e) => s + e.connected, 0);
  const totalTalkTime   = filtered.reduce((s, e) => s + e.talk_time, 0);
  const totalProductive = filtered.reduce((s, e) => s + e.productive, 0);
  const totalLeads      = filtered.reduce((s, e) => s + e.unique_leads, 0);
  const avgConnectRate  = filtered.length ? filtered.reduce((s, e) => s + e.connect_rate, 0) / filtered.length : 0;
  const avgDuration     = filtered.length ? filtered.reduce((s, e) => s + (e.avg_duration ?? 0), 0) / filtered.length : 0;

  const maxCalls = filtered.length ? Math.max(...filtered.map(e => e.calls)) : 1;
  const maxTalk  = filtered.length ? Math.max(...filtered.map(e => e.talk_time)) : 1;

  const targetTotalCalls = filtered.length * TARGET_CALLS;
  const callsPct      = targetTotalCalls ? (totalCalls / targetTotalCalls) * 100 : 0;
  const connectPct    = TARGET_CONNECT ? (avgConnectRate / TARGET_CONNECT) * 100 : 0;
  const talktimePct   = filtered.length ? (totalTalkTime / (filtered.length * TARGET_TALKTIME)) * 100 : 0;
  const productivePct = filtered.length ? (totalProductive / (filtered.length * TARGET_PRODUCTIVE)) * 100 : 0;

  // Summary stats for top bar
  const topPerformer = filtered[0];
  const totalCounselors = filtered.length;

  function exportCSV() {
    const headers = ["Name", "Phone", "Calls", "Outgoing", "Incoming", "Connected", "Connect%", "TalkTime", "AvgDur", "Productive", "Leads"];
    const rows = filtered.map(e => [e.agent_name, e.agent_number ?? "", e.calls, e.outgoing, e.incoming, e.connected, e.connect_rate.toFixed(1), e.talk_time, e.avg_duration ?? 0, e.productive, e.unique_leads]);
    const csv = [headers, ...rows].map(r => r.join(",")).join("\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "employees.csv"; a.click();
  }

  const selSt: React.CSSProperties = {
    fontSize: 12.5, fontFamily: "inherit", border: "1px solid var(--border)",
    borderRadius: "var(--r-md)", padding: "7px 12px", background: "var(--card)",
    color: "var(--muted)", cursor: "pointer", outline: "none", fontWeight: 500,
  };

  return (
    <Layout>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 21, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.4px" }}>Employees</h1>
          <p style={{ fontSize: 13, color: "var(--muted)", margin: "3px 0 0" }}>Performance metrics, scorecard, and analytics</p>
        </div>
        <DateFilter preset={preset} fromDate={fromDate} toDate={toDate} onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* View tabs + source + team + actions */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        {/* View toggle */}
        <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3 }}>
          {(["leaderboard", "scorecard"] as const).map(v => (
            <button key={v} onClick={() => setView(v)} style={{
              padding: "5px 16px", borderRadius: 7, border: "none",
              fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", textTransform: "capitalize",
              background: view === v ? "var(--card)" : "transparent",
              color: view === v ? "var(--ink)" : "var(--muted)",
              boxShadow: view === v ? "var(--shadow-xs)" : "none", transition: "all 110ms",
            }}>{v.charAt(0).toUpperCase() + v.slice(1)}</button>
          ))}
        </div>

        {/* Source */}
        <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3 }}>
          {SOURCE_OPTS.map(o => (
            <button key={o.value} onClick={() => setSource(o.value)} style={{
              padding: "5px 13px", borderRadius: 7, border: "none",
              fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
              background: source === o.value ? "var(--accent)" : "transparent",
              color: source === o.value ? "white" : "var(--muted)",
              boxShadow: source === o.value ? "var(--shadow-xs)" : "none", transition: "all 110ms",
            }}>{o.label}</button>
          ))}
        </div>

        {/* Team */}
        <select value={teamId ?? ""} onChange={e => setTeamId(e.target.value ? Number(e.target.value) : undefined)} style={{ ...selSt, color: teamId ? "var(--accent)" : "var(--muted)" }}>
          <option value="">All Teams</option>
          {(teamsData ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>

        {/* Search */}
        <input type="text" placeholder="Search by name…" value={search} onChange={e => setSearch(e.target.value)}
          style={{ ...selSt, flex: 1, minWidth: 160 }} />

        {/* Export */}
        {canExport && (
          <button onClick={exportCSV} style={{
            display: "flex", alignItems: "center", gap: 6,
            padding: "7px 14px", borderRadius: "var(--r-md)",
            border: "1px solid var(--border)", background: "var(--card)",
            fontSize: 12.5, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600,
          }}><Download size={13} /> CSV</button>
        )}
      </div>

      {isLoading ? <Spinner /> : (
        <>
          {/* Summary stat cards */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 14, marginBottom: 20 }}>
            {[
              { label: "Total Counsellors", value: totalCounselors,         color: "var(--blue)"   },
              { label: "Avg Connect Rate",  value: pct(avgConnectRate),      color: "var(--green)"  },
              { label: "Top Performer",     value: topPerformer?.agent_name ?? "—", color: "var(--accent)", sub: topPerformer ? `${formatNumber(topPerformer.calls)} calls` : undefined },
              { label: "Total Calls",       value: formatNumber(totalCalls), color: "var(--ink)"    },
            ].map(s => (
              <div key={s.label} style={{
                background: "var(--card)", border: "1px solid var(--border)",
                borderRadius: "var(--r-lg)", padding: "18px 22px",
                boxShadow: "var(--shadow-sm)", transition: "box-shadow 150ms, transform 150ms",
              }}
                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.boxShadow = "var(--shadow-lift)"; (e.currentTarget as HTMLElement).style.transform = "translateY(-1px)"; }}
                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = "var(--shadow-sm)"; (e.currentTarget as HTMLElement).style.transform = ""; }}>
                <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", margin: "0 0 10px" }}>{s.label}</p>
                <p style={{ fontSize: s.label === "Top Performer" ? 18 : 26, fontWeight: 800, color: s.color, letterSpacing: s.label === "Top Performer" ? "-0.3px" : "-0.5px", margin: 0, lineHeight: 1.1 }}>{s.value}</p>
                {(s as any).sub && <p style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 4 }}>{(s as any).sub}</p>}
              </div>
            ))}
          </div>

          {/* Inbound / Outbound / Outcomes summary */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 14, marginBottom: 22 }}>
            {[
              { label: "Inbound",  color: "var(--blue)",  vals: [{ l: "Total", v: formatNumber(totalIncoming) }, { l: "Talk Time", v: formatDuration(totalTalkTime) }] },
              { label: "Outbound", color: "var(--amber)", vals: [{ l: "Total", v: formatNumber(totalOutgoing) }, { l: "Productive", v: formatNumber(totalProductive) }] },
              { label: "Outcomes", color: "var(--green)", vals: [{ l: "Connected", v: formatNumber(totalConnected) }, { l: "Not Connected", v: formatNumber(totalCalls - totalConnected) }] },
            ].map(card => (
              <div key={card.label} style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", padding: "16px 20px", boxShadow: "var(--shadow-sm)" }}>
                <p style={{ fontSize: 11, fontWeight: 700, color: card.color, textTransform: "uppercase", letterSpacing: "0.07em", margin: "0 0 14px" }}>{card.label}</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  {card.vals.map(v => (
                    <div key={v.l}>
                      <p style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>{v.l}</p>
                      <p style={{ fontSize: 20, fontWeight: 800, color: card.color, margin: 0, letterSpacing: "-0.2px" }}>{v.v}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Search count */}
          <div style={{ marginBottom: 10, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <p style={{ fontSize: 12.5, color: "var(--faint)", margin: 0 }}>{filtered.length} / {(data ?? []).filter(e => e.agent_name).length} agents</p>
          </div>

          {/* Table card */}
          <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
            <div style={{ overflowX: "auto" }}>
              {view === "leaderboard" ? (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                      <th style={{ padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", textAlign: "left" }}>#</th>
                      <th style={{ padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", textAlign: "left" }}>Name</th>
                      <SortTh label="Calls"      col="calls"        sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Outgoing"   col="outgoing"     sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Incoming"   col="incoming"     sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Connected"  col="connected"    sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Connect %"  col="connect_rate" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Talk Time"  col="talk_time"    sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Avg Dur"    col="avg_duration" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Productive" col="productive"   sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Leads"      col="unique_leads" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((e, i) => (
                      <tr key={`lb-${i}`} style={{ borderBottom: "1px solid var(--border)", transition: "background 100ms" }}
                        onMouseEnter={el => (el.currentTarget.style.background = "var(--card-hover)")}
                        onMouseLeave={el => (el.currentTarget.style.background = "")}>
                        <td style={{ padding: "11px 16px", color: "var(--faint)", fontSize: 12 }}>{i + 1}</td>
                        <td style={{ padding: "11px 16px", whiteSpace: "nowrap" }}>
                          <p style={{ fontWeight: 700, color: "var(--ink)", margin: 0 }}>{e.agent_name}</p>
                          <p style={{ fontSize: 11, color: "var(--faint)", margin: 0, fontFamily: "'JetBrains Mono',monospace" }}>{e.agent_number ?? "—"}</p>
                        </td>
                        <td style={{ padding: "11px 16px", textAlign: "right" }}>
                          <p style={{ fontWeight: 700, color: "var(--ink)", margin: 0 }}>{formatNumber(e.calls)}</p>
                          <MiniBar value={e.calls} max={maxCalls} color="var(--accent)" />
                        </td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{formatNumber(e.outgoing)}</td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{formatNumber(e.incoming)}</td>
                        <td style={{ padding: "11px 16px", color: "var(--green)", fontWeight: 700, textAlign: "right" }}>{formatNumber(e.connected)}</td>
                        <td style={{ padding: "11px 16px", textAlign: "right" }}>
                          <span style={{ fontWeight: 700, color: e.connect_rate >= 50 ? "var(--green)" : e.connect_rate >= 20 ? "var(--amber)" : "var(--red)" }}>{pct(e.connect_rate)}</span>
                        </td>
                        <td style={{ padding: "11px 16px", textAlign: "right" }}>
                          <p style={{ color: "var(--muted)", margin: 0 }}>{formatDuration(e.talk_time)}</p>
                          <MiniBar value={e.talk_time} max={maxTalk} color="var(--green)" />
                        </td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{formatDuration(e.avg_duration ?? 0)}</td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{e.productive}</td>
                        <td style={{ padding: "11px 16px", color: "var(--muted)", textAlign: "right" }}>{formatNumber(e.unique_leads)}</td>
                      </tr>
                    ))}
                  </tbody>
                  {filtered.length > 0 && (
                    <tfoot>
                      <tr style={{ background: "var(--ink)", color: "white" }}>
                        <td colSpan={2} style={{ padding: "12px 16px", fontWeight: 800, fontSize: 13 }}>TOTAL — {filtered.length} Agents</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 800 }}>{formatNumber(totalCalls)}</div>
                          <div style={{ height: 3, background: "rgba(255,255,255,0.15)", borderRadius: 2, marginTop: 4 }}>
                            <div style={{ width: `${Math.min(callsPct, 100)}%`, height: "100%", background: kpiColor(callsPct), borderRadius: 2 }} />
                          </div>
                          <div style={{ fontSize: 9, color: kpiColor(callsPct), marginTop: 2 }}>{callsPct.toFixed(0)}% of target</div>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>{formatNumber(totalOutgoing)}</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>{formatNumber(totalIncoming)}</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 800, color: kpiColor(connectPct) }}>{formatNumber(totalConnected)}</div>
                          <div style={{ fontSize: 9, color: kpiColor(connectPct), marginTop: 2 }}>{avgConnectRate.toFixed(1)}% rate</div>
                        </td>
                        <td colSpan={5} style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 800, color: kpiColor(talktimePct) }}>{formatDuration(totalTalkTime)}</div>
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              ) : (
                /* SCORECARD */
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                      <th style={{ padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", textAlign: "left" }}>#</th>
                      <th style={{ padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", textAlign: "left" }}>Name</th>
                      <th style={{ padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", textAlign: "left" }}>Grade</th>
                      <SortTh label="Score"        col="score"        sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Connect Rate" col="connect_rate" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Talk Time"    col="talk_time"    sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Leads/Call"   col="unique_leads" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="Total Calls"  col="calls"        sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortTh label="ACHT"         col="avg_duration" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((e, i) => {
                      const score = calcScore(e);
                      const grade = score >= 75 ? "A" : score >= 55 ? "B" : score >= 35 ? "C" : "D";
                      const gc = score >= 75 ? "var(--green)" : score >= 55 ? "var(--blue)" : score >= 35 ? "var(--amber)" : "var(--red)";
                      const lpc = e.calls > 0 ? (e.unique_leads / e.calls).toFixed(2) : "0.00";
                      return (
                        <tr key={`sc-${i}`} style={{ borderBottom: "1px solid var(--border)", transition: "background 100ms" }}
                          onMouseEnter={el => (el.currentTarget.style.background = "var(--card-hover)")}
                          onMouseLeave={el => (el.currentTarget.style.background = "")}>
                          <td style={{ padding: "11px 16px", color: "var(--faint)", fontSize: 12 }}>{i + 1}</td>
                          <td style={{ padding: "11px 16px", whiteSpace: "nowrap" }}>
                            <p style={{ fontWeight: 700, color: "var(--ink)", margin: 0 }}>{e.agent_name}</p>
                            <p style={{ fontSize: 11, color: "var(--faint)", margin: 0 }}>{formatNumber(e.calls)} calls total</p>
                          </td>
                          <td style={{ padding: "11px 16px" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: 7, background: gc + "18", fontSize: 13, fontWeight: 800, color: gc }}>{grade}</span>
                          </td>
                          <td style={{ padding: "11px 16px", textAlign: "right" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>
                              <div style={{ width: 56, height: 5, background: "var(--border)", borderRadius: 3 }}>
                                <div style={{ width: `${score}%`, height: "100%", background: gc, borderRadius: 3 }} />
                              </div>
                              <span style={{ fontSize: 12.5, fontWeight: 800, color: gc }}>{score}</span>
                            </div>
                          </td>
                          <td style={{ padding: "11px 16px", textAlign: "right", minWidth: 120 }}>
                            <span style={{ fontWeight: 700, color: e.connect_rate >= 50 ? "var(--green)" : e.connect_rate >= 20 ? "var(--amber)" : "var(--red)" }}>{pct(e.connect_rate)}</span>
                            <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>30%</span>
                            <div style={{ height: 3, background: "var(--border)", borderRadius: 2, marginTop: 4 }}>
                              <div style={{ width: `${Math.min(e.connect_rate, 100)}%`, height: "100%", borderRadius: 2, background: e.connect_rate >= 50 ? "var(--green)" : e.connect_rate >= 20 ? "var(--amber)" : "var(--red)" }} />
                            </div>
                          </td>
                          <td style={{ padding: "11px 16px", textAlign: "right", minWidth: 120 }}>
                            <span style={{ color: "var(--muted)" }}>{formatDuration(e.talk_time)}</span>
                            <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>30%</span>
                            <div style={{ height: 3, background: "var(--border)", borderRadius: 2, marginTop: 4 }}>
                              <div style={{ width: `${Math.min(e.talk_time / 7200 * 100, 100)}%`, height: "100%", borderRadius: 2, background: "var(--accent)" }} />
                            </div>
                          </td>
                          <td style={{ padding: "11px 16px", textAlign: "right", minWidth: 110 }}>
                            <span style={{ color: "var(--muted)" }}>{lpc}</span>
                            <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>20%</span>
                            <div style={{ height: 3, background: "var(--border)", borderRadius: 2, marginTop: 4 }}>
                              <div style={{ width: `${Math.min(parseFloat(lpc) * 100, 100)}%`, height: "100%", borderRadius: 2, background: "var(--purple)" }} />
                            </div>
                          </td>
                          <td style={{ padding: "11px 16px", textAlign: "right", minWidth: 110 }}>
                            <span style={{ color: "var(--muted)" }}>{formatNumber(e.calls)}</span>
                            <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>20%</span>
                            <div style={{ height: 3, background: "var(--border)", borderRadius: 2, marginTop: 4 }}>
                              <div style={{ width: `${Math.min(e.calls / 250 * 100, 100)}%`, height: "100%", borderRadius: 2, background: "var(--amber)" }} />
                            </div>
                          </td>
                          <td style={{ padding: "11px 16px", textAlign: "right", minWidth: 100 }}>
                            <span style={{ color: "var(--muted)" }}>{formatDuration(e.avg_duration ?? 0)}</span>
                            <div style={{ height: 3, background: "var(--border)", borderRadius: 2, marginTop: 4 }}>
                              <div style={{ width: `${Math.min((e.avg_duration ?? 0) / 120 * 100, 100)}%`, height: "100%", borderRadius: 2, background: "var(--blue)" }} />
                            </div>
                          </td>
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
