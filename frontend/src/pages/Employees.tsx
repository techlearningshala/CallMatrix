import { useState, useMemo } from "react";
import { Users, TrendingUp, Phone, Star, Download, PhoneIncoming, PhoneOutgoing, Target, ChevronUp, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useAuth } from "../lib/auth";
import { useEmployees, useTeams, usePermissions, useAttendance, useTeamLeaders } from "../api/hooks";
import { get as apiGet } from "../api/client";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, pct } from "../lib/utils";

const SOURCE_OPTIONS: { value: Source; label: string; color: string }[] = [
  { value: "all",      label: "All",      color: "#6B7280" },
  { value: "smartflo", label: "Smartflo", color: "#FF1493" },
  { value: "callyzer", label: "Callyzer", color: "#0EA5E9" },
];

const TABS = ["Leaderboard", "Scorecard", "Attendance"] as const;
type Tab = typeof TABS[number];

type SortKey = "calls" | "outgoing" | "incoming" | "connected" | "connect_rate" | "talk_time" | "avg_duration" | "productive" | "unique_leads" | "score" | "points" | "audit_score";
type SortDir = "asc" | "desc";

function MiniBar({ value, max, color = "#FF1493" }: { value: number; max: number; color?: string }) {
  const p = max > 0 ? Math.min((value / max) * 100, 100) : 0;
  return (
    <div style={{ width: "100%", height: 4, background: "var(--subtle)", borderRadius: 2, marginTop: 4 }}>
      <div style={{ width: `${p}%`, height: "100%", background: color, borderRadius: 2 }} />
    </div>
  );
}

function SortableTh({ label, col, sortKey, sortDir, onSort }: { label: string; col: SortKey; sortKey: SortKey; sortDir: SortDir; onSort: (k: SortKey) => void }) {
  const active = col === sortKey;
  return (
    <th onClick={() => onSort(col)}
      style={{ padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em",
        color: active ? "var(--accent)" : "var(--faint)", textAlign: "left", whiteSpace: "nowrap", cursor: "pointer", userSelect: "none" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 2 }}>
        {label}
        {active
          ? sortDir === "asc" ? <ChevronUp size={12} color="var(--accent)" /> : <ChevronDown size={12} color="var(--accent)" />
          : <span style={{ color: "var(--border)", fontSize: 10 }}>↕</span>}
      </span>
    </th>
  );
}

function exportXLSX(agents: any[], fromDate: string, toDate: string, _attendanceData?: any, dailyData?: any, auditScoresData?: any) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Cumulative Summary
  const headers = ["Date","Name","Designation","Team Leader","Manager","Number","Calls","Outgoing","Incoming","Connected","Connect%","TalkTime(min)","AvgDur","Productive","Leads","Audit Score","Audit Count","Points","FakeDials","NetPoints"];
  const rows = agents.map(e => {
    const talkMins = Math.round((e.talk_time ?? 0) / 60);
    const grossPts = Math.round(e.calls + talkMins);
    const fake = e.fake_dials ?? 0;
    const netPts = Math.max(grossPts - fake, 0);
    return [
      fromDate === toDate ? fromDate : fromDate + " to " + toDate,
      e.agent_name ?? "",
      e.role_name === "Agent" ? "Counselor" : e.role_name === "Team Lead" ? "Team Lead" : e.role_name === "Manager" ? "Team Head" : e.role_name ?? "",
      e.team_leader ?? "",
      e.manager ?? "",
      (e.agent_number ?? "").split(",")[0].trim(),
      e.calls, e.outgoing, e.incoming, e.connected,
      e.connect_rate, talkMins, e.avg_duration ?? 0,
      e.productive, e.unique_leads,
      (auditScoresData as any)?.[e.agent_name ?? ""]?.avg_audit_score ?? "", (auditScoresData as any)?.[e.agent_name ?? ""]?.audit_count ?? "",
      grossPts, fake, netPts
    ];
  });
  const totalCalls = agents.reduce((s, e) => s + e.calls, 0);
  const totalConn  = agents.reduce((s, e) => s + e.connected, 0);
  const totalTT    = agents.reduce((s, e) => s + e.talk_time, 0);
  const avgCR      = totalCalls > 0 ? (totalConn / totalCalls * 100).toFixed(1) : 0;
  const avgDur     = totalConn > 0 ? Math.round(agents.reduce((s,e) => s + (e.avg_duration??0)*e.connected,0)/totalConn) : 0;
  const totalOut   = agents.reduce((s,e)=>s+e.outgoing,0);
  const totalIn    = agents.reduce((s,e)=>s+e.incoming,0);
  const totalProd  = agents.reduce((s,e)=>s+e.productive,0);
  const totalLeads = agents.reduce((s,e)=>s+(e.unique_leads??0),0);
  const totalPts   = agents.reduce((s,e)=>s+Math.round(e.calls+Math.round((e.talk_time??0)/60)),0);
  const totalFake  = agents.reduce((s,e)=>s+(e.fake_dials??0),0);
  const totalNetPts= agents.reduce((s,e)=>s+Math.max(Math.round(e.calls+Math.round((e.talk_time??0)/60))-(e.fake_dials??0),0),0);
  const auditAgents = agents.filter((e: any) => (auditScoresData as any)?.[e.agent_name ?? ""]);
  const avgAuditScore = auditAgents.length > 0
    ? (auditAgents.reduce((s: number, e: any) => s + ((auditScoresData as any)[e.agent_name ?? ""]?.avg_audit_score ?? 0), 0) / auditAgents.length).toFixed(1)
    : "";
  const totalAudits = auditAgents.reduce((s: number, e: any) => s + ((auditScoresData as any)[e.agent_name ?? ""]?.audit_count ?? 0), 0);
  const summaryRow = ["", "TOTAL - " + agents.length + " Agents", "", "", "", "",
    totalCalls, totalOut, totalIn, totalConn, avgCR, Math.round(totalTT/60), avgDur,
    totalProd, totalLeads, avgAuditScore ? avgAuditScore + "%" : "", totalAudits || "",
    totalPts, totalFake, totalNetPts];

  const ws1 = XLSX.utils.aoa_to_sheet([headers, ...rows, summaryRow]);
  XLSX.utils.book_append_sheet(wb, ws1, "Summary");

  // Sheet 2: Date-wise full metrics
  if (dailyData && Object.keys(dailyData).length > 0) {
    // Get all unique dates sorted
    const allDates = Array.from(new Set(
      Object.values(dailyData as any).flatMap((d: any) => Object.keys(d))
    )).sort() as string[];

    const metrics = ["Calls","Outgoing","Incoming","Connected","Connect%","Talk(min)","Productive","FakeDials","NetPoints"];
    const dateHeaders = ["Name", "Team Leader", "Date", ...metrics];
    
    const dateRows: any[] = [];
    // Filter agents to only those in current filtered view
    const visibleAgents = agents.map((e: any) => e.agent_name).filter(Boolean);
    
    visibleAgents.forEach((agentName: string) => {
      const agentData = (dailyData as any)[agentName];
      if (!agentData) return;
      const tl = agents.find((e:any) => e.agent_name === agentName)?.team_leader ?? "";
      
      allDates.forEach((d: string) => {
        const day = agentData[d];
        if (!day) return;
        dateRows.push([
          agentName, tl, d,
          day.calls, day.outgoing, day.incoming, day.connected,
          day.connect_rate, day.talk_mins, day.productive,
          day.fake_dials, day.net_points
        ]);
      });
    });

    const ws2 = XLSX.utils.aoa_to_sheet([dateHeaders, ...dateRows]);
    XLSX.utils.book_append_sheet(wb, ws2, "Date-wise");
  }

  XLSX.writeFile(wb, `employees_${fromDate === toDate ? fromDate : fromDate + "_to_" + toDate}.xlsx`);
}

function calcScore(e: any) {
  const talkTimeNorm = Math.min(e.talk_time / 7200, 1) * 100;
  const callNorm     = Math.min(e.calls / 250, 1) * 100;
  const activityNorm = Math.max(talkTimeNorm, callNorm);
  const leadsNorm    = Math.min(e.unique_leads / Math.max(e.calls, 1), 1) * 100;
  const penalty      = e.calls < 10 ? 0.4 : 1.0;
  return Math.round(((e.connect_rate * 0.30) + (activityNorm * 0.30) + (leadsNorm * 0.20) + (callNorm * 0.20)) * penalty);
}

export default function Employees() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate, timeWindow, setTimeWindow } = useDateRange("today");
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<Source>("all");
  const [tab, setTab] = useState<Tab>("Leaderboard");
  const [showFilters, setShowFilters] = useState(false);
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const [teamLeader, setTeamLeader] = useState<string>("");
  const [sortKey, setSortKey] = useState<SortKey>("calls");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [minCalls, setMinCalls] = useState(""); const [maxCalls, setMaxCalls] = useState("");
  const [minTalkTime, setMinTalkTime] = useState(""); const [maxTalkTime, setMaxTalkTime] = useState("");
  const [minConnectRate, setMinConnectRate] = useState(""); const [maxConnectRate, setMaxConnectRate] = useState("");
  const [minProductive, setMinProductive] = useState(""); const [maxProductive, setMaxProductive] = useState("");

  const { data: teamsData } = useTeams();
  const { data: teamLeadersData } = useTeamLeaders();
  const { data: dailyBreakdown } = useQuery({
    queryKey: ["daily-breakdown", dates, source, teamId, teamLeader],
    queryFn: () => apiGet<any>("/employees/daily-breakdown", {
      ...dates, source,
      ...(teamId ? { team_id: teamId } : {}),
      ...(teamLeader ? { team_leader: teamLeader } : {}),
    } as any),
    enabled: dates.from_date !== dates.to_date,
  });

  const { data: auditScores } = useQuery({
    queryKey: ["audit-scores", dates],
    queryFn: () => apiGet<any>("/audit/scores-by-agent", { from_date: dates.from_date, to_date: dates.to_date }),
  });
  const [attSort, setAttSort] = useState<"name"|"present"|"absent"|"points">("points");
  const [attSortDir, setAttSortDir] = useState<"asc"|"desc">("desc");
  const attData = useAttendance({ ...dates, source, ...(teamId ? { team_id: teamId } : {}) });
  const { user } = useAuth();
  const { data: perms } = usePermissions();
  const roleLevel = (user as any)?.role_level ?? 5;
  const canExport = perms?.employees?.export ?? true;
  const { data, isLoading } = useEmployees(dates, source, teamId, teamLeader);
  const agents = useMemo(() => (data ?? []).filter(e => e.agent_name), [data]);

  const filtered = useMemo(() => {
    let result = agents.filter(e => {
      if (search && !e.agent_name!.toLowerCase().includes(search.toLowerCase()) && !(e.agent_number ?? "").includes(search)) return false;
      if (minCalls && e.calls < parseInt(minCalls)) return false;
      if (maxCalls && e.calls > parseInt(maxCalls)) return false;
      if (minTalkTime && e.talk_time < parseInt(minTalkTime) * 60) return false;
      if (maxTalkTime && e.talk_time > parseInt(maxTalkTime) * 60) return false;
      if (minConnectRate && e.connect_rate < parseFloat(minConnectRate)) return false;
      if (maxConnectRate && e.connect_rate > parseFloat(maxConnectRate)) return false;
      if (minProductive && e.productive < parseInt(minProductive)) return false;
      if (maxProductive && e.productive > parseInt(maxProductive)) return false;
      return true;
    });
    return [...result].sort((a, b) => {
      const av = sortKey === "score" ? calcScore(a) : sortKey === "points" ? Math.max(a.calls + Math.round((a.talk_time??0)/60) - (a.fake_dials??0), 0) : (a as any)[sortKey] ?? 0;
      const bv = sortKey === "score" ? calcScore(b) : sortKey === "points" ? Math.max(b.calls + Math.round((b.talk_time??0)/60) - (b.fake_dials??0), 0) : (b as any)[sortKey] ?? 0;
      return sortDir === "asc" ? av - bv : bv - av;
    });
  }, [agents, search, minCalls, maxCalls, minTalkTime, maxTalkTime, minConnectRate, maxConnectRate, minProductive, maxProductive, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("desc"); }
  };
  const resetFilters = () => {
    setMinCalls(""); setMaxCalls(""); setMinTalkTime(""); setMaxTalkTime("");
    setMinConnectRate(""); setMaxConnectRate(""); setMinProductive(""); setMaxProductive("");
    setTeamId(undefined); setSearch("");
  };
  const hasFilters = !!(minCalls || maxCalls || minTalkTime || maxTalkTime || minConnectRate || maxConnectRate || minProductive || maxProductive);

  const totalCalls     = filtered.reduce((s, e) => s + e.calls, 0);
  const totalIncoming  = filtered.reduce((s, e) => s + e.incoming, 0);
  const totalOutgoing  = filtered.reduce((s, e) => s + e.outgoing, 0);
  const totalTalkTime  = filtered.reduce((s, e) => s + e.talk_time, 0);
  const totalConnected = filtered.reduce((s, e) => s + e.connected, 0);
  const totalMissed    = totalCalls - totalConnected;
  const totalLeads     = filtered.reduce((s, e) => s + (e.unique_leads ?? 0), 0);
  const totalProductive = filtered.reduce((s, e) => s + e.productive, 0);
  const avgConnectRate = totalCalls > 0 ? (totalConnected / totalCalls * 100) : 0;
  const avgDuration    = totalConnected > 0 ? filtered.reduce((s, e) => s + (e.avg_duration ?? 0) * e.connected, 0) / totalConnected : 0;

  const TARGET_CALLS = 250; const TARGET_TALKTIME = 7200; const TARGET_CONNECT = 60;
  const agentCount = filtered.length;
  const targetTotalCalls = TARGET_CALLS * agentCount;
  const targetTotalTalktime = TARGET_TALKTIME * agentCount;
  const callsPct = targetTotalCalls > 0 ? (totalCalls / targetTotalCalls * 100) : 0;
  const talktimePct = targetTotalTalktime > 0 ? (totalTalkTime / targetTotalTalktime * 100) : 0;
  const connectPct = avgConnectRate / TARGET_CONNECT * 100;
  const productivePct = Math.min(totalProductive / Math.max(totalCalls * 0.3, 1) * 100, 100);

  function kpiColor(p: number) { return p >= 90 ? "#10B981" : p >= 70 ? "#F59E0B" : "#EF4444"; }

  const avgRate    = agents.length ? agents.reduce((s, e) => s + e.connect_rate, 0) / agents.length : 0;
  const top        = agents.length ? agents.reduce((a, b) => a.calls > b.calls ? a : b) : null;
  const maxCallsVal = agents.length ? Math.max(...agents.map(e => e.calls)) : 1;
  const maxTalkVal  = agents.length ? Math.max(...agents.map(e => e.talk_time)) : 1;
  const card: React.CSSProperties = { background: "var(--card)", borderRadius: 12, border: "1px solid var(--border)", padding: "16px 20px", boxShadow: "var(--shadow-sm)" };
  const inputStyle: React.CSSProperties = { fontSize: 12, border: "1px solid var(--border)", borderRadius: 6, padding: "5px 8px", width: "75px", color: "var(--ink)", background: "var(--subtle)", outline: "none", fontFamily: "inherit" };

  return (
    <Layout>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.5px" }}>Employees</h1>
          <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>Performance metrics, scorecard, and analytics</p>
        </div>
        <DateFilter timeWindow={timeWindow} onTimeWindow={setTimeWindow} preset={preset} fromDate={fromDate} toDate={toDate} onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* Controls */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 10 }}>
        <div style={{ display: "flex", gap: 2, background: "var(--subtle)", borderRadius: 8, padding: 3, border: "1px solid var(--border)" }}>
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)} style={{ padding: "5px 16px", borderRadius: 6, border: "none", fontSize: 13, fontWeight: 500, cursor: "pointer", fontFamily: "inherit",
              background: tab === t ? "#FF1493" : "transparent", color: tab === t ? "white" : "#64748B",
              boxShadow: tab === t ? "0 4px 14px rgba(255,20,147,0.40)" : "none", transition: "all 150ms" }}>{t}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <div style={{ display: "flex", gap: 3, background: "var(--subtle)", borderRadius: 8, padding: 3, border: "1px solid var(--border)" }}>
            {SOURCE_OPTIONS.map(opt => (
              <button key={opt.value} onClick={() => setSource(opt.value)} style={{ padding: "5px 12px", borderRadius: 6, border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
                background: source === opt.value ? "var(--accent)" : "transparent",
                color: source === opt.value ? "white" : "var(--muted)",
                boxShadow: source === opt.value ? "var(--shadow-xs)" : "none", transition: "all 110ms" }}>{opt.label}</button>
            ))}
          </div>

          {/* Team filter - Admin/SuperAdmin only */}
          {(roleLevel <= 2 || roleLevel === 25) && (
            <select value={teamId ?? ""} onChange={e => { setTeamId(e.target.value ? Number(e.target.value) : undefined); setTeamLeader(""); }}
              style={{ fontSize: 12, border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", color: teamId ? "var(--accent)" : "var(--muted)", background: "var(--card)", cursor: "pointer", fontWeight: 500 }}>
              <option value="">All Teams</option>
              {(teamsData ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          )}
          {/* Team Leader filter - Admin/SuperAdmin + Manager */}
          {(roleLevel <= 3 || roleLevel === 25) && (teamLeadersData ?? []).length > 0 && (
            <select value={teamLeader} onChange={e => { setTeamLeader(e.target.value); setTeamId(undefined); }}
              style={{ fontSize: 12, border: "1px solid var(--border)", borderRadius: 8, padding: "6px 12px", color: teamLeader ? "var(--accent)" : "var(--muted)", background: "var(--card)", cursor: "pointer", fontWeight: 500 }}>
              <option value="">All Team Leaders</option>
              {(teamLeadersData ?? []).map((tl: any) => (
                <option key={tl.id} value={tl.name}>{tl.name}</option>
              ))}
            </select>
          )}
          <button onClick={() => setShowFilters(f => !f)}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8, fontFamily: "inherit",
              border: `1px solid ${showFilters ? "var(--accent)" : "var(--border)"}`,
              background: showFilters ? "var(--accent-soft)" : "var(--card)", fontSize: 12, fontWeight: 600,
              color: showFilters ? "var(--accent)" : "var(--muted)", cursor: "pointer" }}>
            <SlidersHorizontal size={13} /> Filters
            {hasFilters && <span style={{ background: "var(--accent)", color: "white", borderRadius: 10, padding: "1px 6px", fontSize: 10, marginLeft: 2 }}>ON</span>}
          </button>
          {canExport && (
            <button onClick={() => exportXLSX(filtered, dates.from_date, dates.to_date, attData.data, dailyBreakdown, auditScores)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8, fontFamily: "inherit",
              border: "1px solid var(--border)", background: "var(--card)", fontSize: 12, fontWeight: 600, color: "var(--muted)", cursor: "pointer" }}>
              <Download size={13} /> CSV
            </button>
          )}
        </div>
      </div>

      {/* Filter Panel */}
      {showFilters && (
        <div style={{ background: "var(--card)", borderRadius: 12, border: "1.5px solid var(--border)", padding: "16px 20px", marginBottom: 16, boxShadow: "var(--shadow-sm)" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", margin: 0 }}>Drill-down Filters</p>
            {hasFilters && (
              <button onClick={resetFilters} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--red)", background: "var(--red-soft)", border: "1px solid rgba(240,68,56,0.20)", borderRadius: 6, padding: "3px 10px", cursor: "pointer", fontWeight: 600, fontFamily: "inherit" }}>
                <X size={11} /> Clear All
              </button>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 16 }}>
            {[
              { label: "Total Calls",     unit: "calls", min: minCalls,       setMin: setMinCalls,       max: maxCalls,       setMax: setMaxCalls       },
              { label: "Talk Time",       unit: "min",   min: minTalkTime,    setMin: setMinTalkTime,    max: maxTalkTime,    setMax: setMaxTalkTime    },
              { label: "Connect Rate",    unit: "%",     min: minConnectRate, setMin: setMinConnectRate, max: maxConnectRate, setMax: setMaxConnectRate },
              { label: "Productive Calls",unit: "calls", min: minProductive,  setMin: setMinProductive,  max: maxProductive,  setMax: setMaxProductive  },
            ].map(f => (
              <div key={f.label}>
                <p style={{ fontSize: 11, fontWeight: 600, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>{f.label}</p>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <input type="number" placeholder={`Min ${f.unit}`} value={f.min} onChange={e => f.setMin(e.target.value)} style={inputStyle} />
                  <span style={{ fontSize: 11, color: "var(--faint)" }}>–</span>
                  <input type="number" placeholder={`Max ${f.unit}`} value={f.max} onChange={e => f.setMax(e.target.value)} style={inputStyle} />
                  <span style={{ fontSize: 10, color: "var(--faint)" }}>{f.unit}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {isLoading ? <Spinner /> : (
        <>
          {/* KPI Cards */}
          <div className="kpi-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(160px,1fr))", gap: 12, marginBottom: 12 }}>
            {([
              { label: "Total Counsellors", value: agents.length,            icon: Users,      color: "#6366F1" },
              { label: "Avg Connect Rate",  value: pct(avgRate),             icon: TrendingUp, color: "#10B981" },
              { label: "Top Performer",     value: top?.agent_name ?? "—",   icon: Star,       color: "#F59E0B", sub: top ? `${formatNumber(top.calls)} calls` : "" },
              { label: "Total Calls",       value: formatNumber(totalCalls),  icon: Phone,      color: "#8B5CF6" },
            ] as const).map((c, idx) => (
              <div key={idx} style={card}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12 }}>
                  <p style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--muted)" }}>{c.label}</p>
                  <div style={{ width: 32, height: 32, borderRadius: 8, background: c.color + "18", display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <c.icon size={15} color={c.color} />
                  </div>
                </div>
                <p style={{ fontSize: 24, fontWeight: 700, color: "var(--ink)", letterSpacing: "-0.5px", lineHeight: 1 }}>{c.value}</p>
                {"sub" in c && c.sub && <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>{c.sub}</p>}
              </div>
            ))}
          </div>

          {/* Inbound / Outbound / Outcomes */}
          <div className="ioo-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <div style={{ width: 28, height: 28, borderRadius: 7, background: "var(--blue-soft)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <PhoneIncoming size={13} color="var(--blue)" />
                </div>
                <div><p style={{ fontSize: 12, fontWeight: 700, color: "var(--blue)", margin: 0 }}>INBOUND</p><p style={{ fontSize: 11, color: "var(--muted)", margin: 0 }}>Calls received</p></div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div><p style={{ fontSize: 10, color: "var(--faint)", textTransform: "uppercase", marginBottom: 2 }}>Total</p><p style={{ fontSize: 20, fontWeight: 700, color: "var(--ink)" }}>{formatNumber(totalIncoming)}</p></div>
                <div><p style={{ fontSize: 10, color: "var(--faint)", textTransform: "uppercase", marginBottom: 2 }}>Talk Time</p><p style={{ fontSize: 20, fontWeight: 700, color: "var(--blue)" }}>{formatDuration(totalTalkTime)}</p></div>
              </div>
            </div>
            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <div style={{ width: 28, height: 28, borderRadius: 7, background: "var(--amber-soft)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <PhoneOutgoing size={13} color="var(--amber)" />
                </div>
                <div><p style={{ fontSize: 12, fontWeight: 700, color: "var(--amber)", margin: 0 }}>OUTBOUND</p><p style={{ fontSize: 11, color: "var(--muted)", margin: 0 }}>Calls made</p></div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div><p style={{ fontSize: 10, color: "var(--faint)", textTransform: "uppercase", marginBottom: 2 }}>Total</p><p style={{ fontSize: 20, fontWeight: 700, color: "var(--ink)" }}>{formatNumber(totalOutgoing)}</p></div>
                <div><p style={{ fontSize: 10, color: "var(--faint)", textTransform: "uppercase", marginBottom: 2 }}>Productive</p><p style={{ fontSize: 20, fontWeight: 700, color: "var(--amber)" }}>{formatNumber(totalProductive)}</p></div>
              </div>
            </div>
            <div style={card}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
                <div style={{ width: 28, height: 28, borderRadius: 7, background: "var(--green-soft)", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <Target size={13} color="var(--green)" />
                </div>
                <div><p style={{ fontSize: 12, fontWeight: 700, color: "var(--green)", margin: 0 }}>OUTCOMES</p><p style={{ fontSize: 11, color: "var(--muted)", margin: 0 }}>Results summary</p></div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <div><p style={{ fontSize: 10, color: "var(--faint)", textTransform: "uppercase", marginBottom: 2 }}>Connected</p><p style={{ fontSize: 20, fontWeight: 700, color: "var(--green)" }}>{formatNumber(totalConnected)}</p></div>
                <div><p style={{ fontSize: 10, color: "var(--faint)", textTransform: "uppercase", marginBottom: 2 }}>Not Connected</p><p style={{ fontSize: 20, fontWeight: 700, color: "var(--red)" }}>{formatNumber(totalMissed)}</p></div>
              </div>
            </div>
          </div>

          {/* Table container */}
          <div style={{ background: "var(--card)", borderRadius: 12, border: "1px solid var(--border)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
            <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 10 }}>
              <input type="text" placeholder="Search by name or number..." value={search} onChange={e => setSearch(e.target.value)}
                style={{ flex: 1, fontSize: 13, border: "1px solid var(--border)", borderRadius: 8, padding: "7px 12px", outline: "none", color: "var(--ink)", background: "var(--subtle)", fontFamily: "inherit" }} />
              <span style={{ fontSize: 12, color: "var(--faint)", whiteSpace: "nowrap" }}>{filtered.length} / {agents.length} agents</span>
            </div>
            <div style={{ overflowX: "auto" }}>
              {tab === "Leaderboard" && (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                      <th style={{ padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>#</th>
                      <th style={{ padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>Name</th>
                      <SortableTh label="Calls"      col="calls"        sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Outgoing"   col="outgoing"     sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Incoming"   col="incoming"     sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Connected"  col="connected"    sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Connect %"  col="connect_rate" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Talk Time"  col="talk_time"    sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Avg Dur"    col="avg_duration" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Productive" col="productive"   sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Leads"      col="unique_leads" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Audit Score" col="audit_score"  sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((e, i) => (
                      <tr key={`lb-${i}`} style={{ borderBottom: "1px solid var(--border)" }}
                        onMouseEnter={el => (el.currentTarget.style.background = "var(--card-hover)")}
                        onMouseLeave={el => (el.currentTarget.style.background = "")}>
                        <td style={{ padding: "10px 12px", color: "var(--faint)", fontSize: 12 }}>{i + 1}</td>
                        <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                          <p style={{ fontWeight: 600, color: "var(--ink)", margin: 0 }}>{e.agent_name}</p>
                          <p style={{ fontSize: 11, color: "var(--muted)", margin: 0 }}>{e.agent_number ?? "—"}</p>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <p style={{ fontWeight: 700, color: "var(--ink)", margin: 0 }}>{formatNumber(e.calls)}</p>
                          <MiniBar value={e.calls} max={maxCallsVal} color="#6366F1" />
                        </td>
                        <td style={{ padding: "10px 12px", color: "var(--muted)" }}>{formatNumber(e.outgoing)}</td>
                        <td style={{ padding: "10px 12px", color: "var(--muted)" }}>{formatNumber(e.incoming)}</td>
                        <td style={{ padding: "10px 12px", color: "var(--green)", fontWeight: 600 }}>{formatNumber(e.connected)}</td>
                        <td style={{ padding: "10px 12px" }}>
                          <span style={{ fontWeight: 600, color: e.connect_rate >= 50 ? "var(--green)" : e.connect_rate >= 20 ? "var(--amber)" : "var(--red)" }}>{pct(e.connect_rate)}</span>
                        </td>
                        <td style={{ padding: "10px 12px" }}>
                          <p style={{ color: "var(--muted)", margin: 0 }}>{formatDuration(e.talk_time)}</p>
                          <MiniBar value={e.talk_time} max={maxTalkVal} color="var(--green)" />
                        </td>
                        <td style={{ padding: "10px 12px", color: "var(--muted)" }}>{formatDuration(e.avg_duration ?? 0)}</td>
                        <td style={{ padding: "10px 12px", color: "var(--muted)" }}>{e.productive}</td>
                        <td style={{ padding: "10px 12px", color: "var(--muted)" }}>{formatNumber(e.unique_leads)}</td>
                        <td style={{ padding: "10px 12px" }}>
                          {(() => { const s = (auditScores as any)?.[e.agent_name ?? ""]; return s ? (
                            <span style={{ fontWeight: 700, color: s.avg_audit_score >= 80 ? "#12B76A" : s.avg_audit_score >= 60 ? "#F79009" : "#EF4444" }}>
                              {s.avg_audit_score}%
                              <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>({s.audit_count})</span>
                            </span>
                          ) : <span style={{ color: "var(--faint)", fontSize: 11 }}>—</span>; })()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  {filtered.length > 0 && (
                    <tfoot>
                      <tr style={{ background: "#1E293B", color: "white" }}>
                        <td colSpan={2} style={{ padding: "12px 16px", fontWeight: 700, fontSize: 13 }}>TOTAL — {filtered.length} Agents</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 700 }}>{formatNumber(totalCalls)}</div>
                          <div style={{ height: 3, background: "rgba(255,255,255,0.2)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(callsPct, 100)}%`, height: "100%", background: kpiColor(callsPct), borderRadius: 2 }} /></div>
                          <div style={{ fontSize: 9, color: kpiColor(callsPct), marginTop: 2 }}>{callsPct.toFixed(0)}% of target ({formatNumber(targetTotalCalls)})</div>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>{formatNumber(totalOutgoing)}</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>{formatNumber(totalIncoming)}</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: kpiColor(connectPct) }}>{formatNumber(totalConnected)}</div>
                          <div style={{ height: 3, background: "rgba(255,255,255,0.2)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(connectPct, 100)}%`, height: "100%", background: kpiColor(connectPct), borderRadius: 2 }} /></div>
                          <div style={{ fontSize: 9, color: kpiColor(connectPct), marginTop: 2 }}>{avgConnectRate.toFixed(1)}% rate</div>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: kpiColor(connectPct) }}>{avgConnectRate.toFixed(1)}%</div>
                          <div style={{ height: 3, background: "rgba(255,255,255,0.2)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(connectPct, 100)}%`, height: "100%", background: kpiColor(connectPct), borderRadius: 2 }} /></div>
                          <div style={{ fontSize: 9, color: kpiColor(connectPct), marginTop: 2 }}>target {TARGET_CONNECT}%</div>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: kpiColor(talktimePct) }}>{formatDuration(totalTalkTime)}</div>
                          <div style={{ height: 3, background: "rgba(255,255,255,0.2)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(talktimePct, 100)}%`, height: "100%", background: kpiColor(talktimePct), borderRadius: 2 }} /></div>
                          <div style={{ fontSize: 9, color: kpiColor(talktimePct), marginTop: 2 }}>{talktimePct.toFixed(0)}% of target</div>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>{formatDuration(Math.round(avgDuration))}</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}><div style={{ fontSize: 14, fontWeight: 700, color: kpiColor(productivePct) }}>{formatNumber(totalProductive)}</div></td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>{formatNumber(totalLeads)}</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          {(() => {
                            const auditAgentsList = filtered.filter((e: any) => (auditScores as any)?.[e.agent_name ?? ""]);
                            if (!auditAgentsList.length) return <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 12 }}>—</span>;
                            const avg = (auditAgentsList.reduce((s: number, e: any) => s + ((auditScores as any)[e.agent_name ?? ""]?.avg_audit_score ?? 0), 0) / auditAgentsList.length).toFixed(1);
                            const total = auditAgentsList.reduce((s: number, e: any) => s + ((auditScores as any)[e.agent_name ?? ""]?.audit_count ?? 0), 0);
                            return <><div style={{ fontSize: 14, fontWeight: 700 }}>{avg}%</div><div style={{ fontSize: 9, color: "rgba(255,255,255,0.6)", marginTop: 2 }}>{total} audits</div></>;
                          })()}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              )}
              {tab === "Scorecard" && (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                      <th style={{ padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>#</th>
                      <th style={{ padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>Name</th>
                      <th style={{ padding: "10px 12px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>Grade</th>
                      <SortableTh label="Score"        col="score"        sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Connect Rate"  col="connect_rate" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Talk Time"     col="talk_time"    sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Leads/Call"    col="unique_leads" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Total Calls"   col="calls"        sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="ACHT"          col="avg_duration" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                      <SortableTh label="Points" col="points" sortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((e, i) => {
                      const score = calcScore(e);
                      const grade = score >= 75 ? "A" : score >= 55 ? "B" : score >= 35 ? "C" : "D";
                      const gc = score >= 75 ? "#10B981" : score >= 55 ? "#3B82F6" : score >= 35 ? "#F59E0B" : "#EF4444";
                      const lpc = e.calls > 0 ? (e.unique_leads / e.calls).toFixed(2) : "0.00";
                      return (
                        <tr key={`sc-${i}`} style={{ borderBottom: "1px solid var(--border)" }}
                          onMouseEnter={el => (el.currentTarget.style.background = "var(--card-hover)")}
                          onMouseLeave={el => (el.currentTarget.style.background = "")}>
                          <td style={{ padding: "10px 12px", color: "var(--faint)", fontSize: 12 }}>{i + 1}</td>
                          <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>
                            <p style={{ fontWeight: 600, color: "var(--ink)", margin: 0 }}>{e.agent_name}</p>
                            <p style={{ fontSize: 11, color: "var(--muted)", margin: 0 }}>{formatNumber(e.calls)} calls total</p>
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: 6, background: gc + "18", fontSize: 14, fontWeight: 800, color: gc }}>{grade}</span>
                          </td>
                          <td style={{ padding: "10px 12px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                              <div style={{ width: 60, height: 6, background: "var(--subtle)", borderRadius: 3 }}><div style={{ width: `${score}%`, height: "100%", background: gc, borderRadius: 3 }} /></div>
                              <span style={{ fontSize: 12, fontWeight: 700, color: gc }}>{score}</span>
                            </div>
                          </td>
                          <td style={{ padding: "10px 12px", minWidth: 110 }}>
                            <span style={{ fontWeight: 600, color: e.connect_rate >= 50 ? "var(--green)" : e.connect_rate >= 20 ? "var(--amber)" : "var(--red)" }}>{pct(e.connect_rate)}</span>
                            <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>30%</span>
                            <div style={{ height: 3, background: "var(--subtle)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(e.connect_rate, 100)}%`, height: "100%", borderRadius: 2, background: e.connect_rate >= 50 ? "var(--green)" : e.connect_rate >= 20 ? "var(--amber)" : "var(--red)" }} /></div>
                          </td>
                          <td style={{ padding: "10px 12px", minWidth: 110 }}>
                            <span style={{ color: "var(--muted)" }}>{formatDuration(e.talk_time)}</span>
                            <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>30%</span>
                            <div style={{ height: 3, background: "var(--subtle)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(e.talk_time / 7200 * 100, 100)}%`, height: "100%", borderRadius: 2, background: "#6366F1" }} /></div>
                          </td>
                          <td style={{ padding: "10px 12px", minWidth: 100 }}>
                            <span style={{ color: "var(--muted)" }}>{lpc}</span>
                            <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>20%</span>
                            <div style={{ height: 3, background: "var(--subtle)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(parseFloat(lpc) * 100, 100)}%`, height: "100%", borderRadius: 2, background: "#8B5CF6" }} /></div>
                          </td>
                          <td style={{ padding: "10px 12px", minWidth: 100 }}>
                            <span style={{ color: "var(--muted)" }}>{formatNumber(e.calls)}</span>
                            <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>20%</span>
                            <div style={{ height: 3, background: "var(--subtle)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(e.calls / 250 * 100, 100)}%`, height: "100%", borderRadius: 2, background: "var(--amber)" }} /></div>
                          </td>
                          <td style={{ padding: "10px 12px", minWidth: 100 }}>
                            <span style={{ color: "var(--muted)" }}>{formatDuration(e.avg_duration ?? 0)}</span>
                            <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 4 }}>avg</span>
                            <div style={{ height: 3, background: "var(--subtle)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min((e.avg_duration ?? 0) / 120 * 100, 100)}%`, height: "100%", borderRadius: 2, background: "#0EA5E9" }} /></div>
                          </td>
                          <td style={{ padding: "10px 12px", minWidth: 110, textAlign: "right" }}>
                            {(() => {
                              const talkMins = Math.round((e.talk_time ?? 0) / 60);
                              const grossPts = e.calls + talkMins;
                              const fakeDials = e.fake_dials ?? 0;
                              const pts = Math.max(grossPts - fakeDials, 0);
                              const days = Math.max(1, Math.ceil((new Date(dates.to_date).getTime() - new Date(dates.from_date).getTime()) / 86400000) + 1);
                              const p = Math.min(pts / (320 * days) * 100, 100);
                              const col = p >= 90 ? "var(--green)" : p >= 70 ? "var(--amber)" : "var(--red)";
                              return (
                                <>
                                  <span style={{ color: col, fontWeight: 600 }}>{pts}pts</span>
                                  <div style={{ fontSize: 9, color: "var(--muted)" }}>{e.calls}c·{talkMins}m</div>
                                  <div style={{ height: 3, background: "var(--subtle)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${p}%`, height: "100%", borderRadius: 2, background: col }} /></div>
                                  <div style={{ fontSize: 9, color: col, marginTop: 2 }}>{p.toFixed(0)}% of target</div>
                                  {fakeDials > 0 && <div style={{ fontSize: 9, color: "var(--red)", marginTop: 3 }}>⚠️ {fakeDials} fake dials</div>}
                                  {(e.ctc_total ?? 0) > 0 && <div style={{ fontSize: 9, color: "var(--amber)", marginTop: 2 }}>📞 {e.ctc_cancelled}/{e.ctc_total} CTC cancelled</div>}
                                </>
                              );
                            })()}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {filtered.length > 0 && (
                    <tfoot>
                      <tr style={{ background: "#1E293B", color: "white" }}>
                        <td colSpan={3} style={{ padding: "12px 16px", fontWeight: 700, fontSize: 13 }}>TOTAL — {filtered.length} Agents</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>—</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: kpiColor(connectPct) }}>{avgConnectRate.toFixed(1)}%</div>
                          <div style={{ height: 3, background: "rgba(255,255,255,0.2)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(connectPct, 100)}%`, height: "100%", background: kpiColor(connectPct), borderRadius: 2 }} /></div>
                          <div style={{ fontSize: 9, color: kpiColor(connectPct), marginTop: 2 }}>target {TARGET_CONNECT}%</div>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: kpiColor(talktimePct) }}>{formatDuration(totalTalkTime)}</div>
                          <div style={{ height: 3, background: "rgba(255,255,255,0.2)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(talktimePct, 100)}%`, height: "100%", background: kpiColor(talktimePct), borderRadius: 2 }} /></div>
                          <div style={{ fontSize: 9, color: kpiColor(talktimePct), marginTop: 2 }}>{talktimePct.toFixed(0)}% of target</div>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>{(totalLeads / Math.max(totalCalls, 1)).toFixed(2)}</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          <div style={{ fontSize: 14, fontWeight: 700, color: kpiColor(callsPct) }}>{formatNumber(totalCalls)}</div>
                          <div style={{ height: 3, background: "rgba(255,255,255,0.2)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${Math.min(callsPct, 100)}%`, height: "100%", background: kpiColor(callsPct), borderRadius: 2 }} /></div>
                          <div style={{ fontSize: 9, color: kpiColor(callsPct), marginTop: 2 }}>{callsPct.toFixed(0)}% of target</div>
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>{formatDuration(Math.round(avgDuration))}</td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          {(() => {
                            const days = Math.max(1, Math.ceil((new Date(dates.to_date).getTime() - new Date(dates.from_date).getTime()) / 86400000) + 1);
                            const totalPts = filtered.reduce((s, e) => s + e.calls + Math.round((e.talk_time ?? 0) / 60), 0);
                            const targetPts = 320 * filtered.length * days;
                            const p = targetPts > 0 ? Math.min(totalPts / targetPts * 100, 100) : 0;
                            const col = p >= 90 ? "#10B981" : p >= 70 ? "#F59E0B" : "#EF4444";
                            const totalMins = filtered.reduce((s, e) => s + Math.round((e.talk_time ?? 0) / 60), 0);
                            return (
                              <>
                                <span style={{ color: col, fontWeight: 700 }}>{totalPts}pts</span>
                                <div style={{ fontSize: 9, color: "rgba(255,255,255,0.6)" }}>{totalCalls}c·{totalMins}m</div>
                                <div style={{ height: 3, background: "rgba(255,255,255,0.2)", borderRadius: 2, marginTop: 4 }}><div style={{ width: `${p}%`, height: "100%", borderRadius: 2, background: col }} /></div>
                                <div style={{ fontSize: 9, color: col, marginTop: 2 }}>{p.toFixed(0)}% of {targetPts}</div>
                              </>
                            );
                          })()}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              )}
            </div>
          </div>

          {/* Attendance Tab */}
          {tab === "Attendance" && (
            <>
            {timeWindow.from_time && (
              <p style={{ fontSize: 12, color: "var(--muted)" }}>
                Attendance points use calls in the selected window against the daily 320-point threshold.
              </p>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 12, marginBottom: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontSize: 12, color: "var(--faint)", fontWeight: 600 }}>Sort by:</span>
              {([{k:"points",l:"Points"},{k:"present",l:"✅ Present"},{k:"absent",l:"❌ Absent"},{k:"name",l:"Name"}] as const).map(s => (
                <button key={s.k} onClick={() => { if(attSort===s.k) setAttSortDir(d=>d==="asc"?"desc":"asc"); else {setAttSort(s.k);setAttSortDir("desc");} }}
                  style={{ padding: "4px 12px", borderRadius: 16, border: "1.5px solid",
                    borderColor: attSort===s.k ? "var(--accent)" : "var(--border)",
                    background: attSort===s.k ? "var(--accent)" : "transparent",
                    color: attSort===s.k ? "white" : "var(--faint)",
                    fontSize: 11, fontWeight: 600, cursor: "pointer" }}>
                  {s.l} {attSort===s.k ? (attSortDir==="desc"?"↓":"↑") : ""}
                </button>
              ))}
            </div>
            <div style={{ overflowX: "auto", background: "var(--card)", borderRadius: 12, border: "1px solid var(--border)", marginTop: 0, boxShadow: "var(--shadow-sm)" }}>
              {attData.isLoading ? <Spinner /> : !attData.data?.agents?.length ? (
                <p style={{ padding: 32, textAlign: "center", color: "var(--faint)" }}>No attendance data for this period</p>
              ) : (
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: "var(--subtle)", borderBottom: "1.5px solid var(--border)" }}>
                      <th style={{ padding: "10px 16px", textAlign: "left", minWidth: 160, position: "sticky", left: 0, background: "var(--subtle)", color: "var(--faint)", fontSize: 11, fontWeight: 700, textTransform: "uppercase" }}>Agent</th>
                      <th style={{ padding: "10px 8px", textAlign: "center", color: "var(--green)", minWidth: 70, fontSize: 11, fontWeight: 700 }}>✅ Present</th>
                      <th style={{ padding: "10px 8px", textAlign: "center", color: "var(--red)", minWidth: 70, fontSize: 11, fontWeight: 700 }}>❌ Absent</th>
                      {(attData.data?.dates ?? []).map((d: string) => {
                        const dt = new Date(d);
                        return (
                          <th key={d} style={{ padding: "6px 8px", textAlign: "center", minWidth: 68, fontSize: 10,
                            color: dt.getDay() === 0 ? "var(--red)" : dt.getDay() === 6 ? "var(--amber)" : "var(--muted)" }}>
                            <div>{dt.toLocaleDateString("en-IN", { weekday: "short" })}</div>
                            <div style={{ fontSize: 9, color: "var(--faint)" }}>{dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {[...(attData.data?.agents ?? [])].sort((a: any, b: any) => {
                        const mul = attSortDir === "desc" ? -1 : 1;
                        if (attSort === "name") return mul * a.agent_name.localeCompare(b.agent_name);
                        if (attSort === "present") return mul * (a.present_count - b.present_count);
                        if (attSort === "absent") return mul * (a.absent_count - b.absent_count);
                        return mul * ((a.total_net_points ?? a.total_points) - (b.total_net_points ?? b.total_points));
                      }).map((agent: any, i: number) => (
                      <tr key={agent.agent_name} style={{ borderBottom: "1px solid var(--border)", background: i % 2 === 0 ? "var(--card)" : "var(--subtle)" }}>
                        <td style={{ padding: "8px 16px", fontWeight: 600, color: "var(--ink)", position: "sticky", left: 0, background: i % 2 === 0 ? "var(--card)" : "var(--subtle)" }}>{agent.agent_name}</td>
                        <td style={{ padding: "8px", textAlign: "center" }}>
                          <span style={{ background: "var(--green-soft)", color: "var(--green)", fontWeight: 700, padding: "2px 8px", borderRadius: 10 }}>{agent.present_count}</span>
                        </td>
                        <td style={{ padding: "8px", textAlign: "center" }}>
                          <span style={{ background: agent.absent_count > 0 ? "var(--red-soft)" : "var(--subtle)", color: agent.absent_count > 0 ? "var(--red)" : "var(--faint)", fontWeight: 700, padding: "2px 8px", borderRadius: 10 }}>{agent.absent_count}</span>
                        </td>
                        {(attData.data?.dates ?? []).map((d: string) => {
                          const day = agent.days[d];
                          if (!day) return <td key={d} style={{ padding: "8px", textAlign: "center", color: "var(--faint)" }}>—</td>;
                          return (
                            <td key={d} style={{ padding: "4px 6px", textAlign: "center" }}>
                              <div style={{ display: "inline-flex", flexDirection: "column", alignItems: "center",
                                background: day.present ? "var(--green-soft)" : "var(--red-soft)", borderRadius: 8, padding: "4px 6px", minWidth: 54 }}>
                                <span>{day.present ? "✅" : "❌"}</span>
                                <span style={{ fontSize: 9, color: day.present ? "var(--green)" : "var(--red)", fontWeight: 600 }}>{Math.round(day.points)}pts</span>
                                <span style={{ fontSize: 8, color: "var(--faint)" }}>{day.calls}c·{Math.round(day.talk_minutes)}m</span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ background: "#1E293B", color: "white", fontWeight: 700 }}>
                      <td style={{ padding: "10px 16px", position: "sticky", left: 0, background: "#1E293B" }}>SUMMARY</td>
                      <td style={{ padding: "10px 8px", textAlign: "center" }}>{(attData.data?.agents ?? []).reduce((s: number, a: any) => s + a.present_count, 0)}</td>
                      <td style={{ padding: "10px 8px", textAlign: "center" }}>{(attData.data?.agents ?? []).reduce((s: number, a: any) => s + a.absent_count, 0)}</td>
                      {(attData.data?.dates ?? []).map((d: string) => {
                        const ags = attData.data?.agents ?? [];
                        const pc = ags.filter((a: any) => a.days[d]?.present).length;
                        const tot = ags.length;
                        const p = tot > 0 ? Math.round(pc / tot * 100) : 0;
                        return (
                          <td key={d} style={{ padding: "6px 8px", textAlign: "center" }}>
                            <div style={{ fontSize: 11 }}>{pc}/{tot}</div>
                            <div style={{ fontSize: 9, color: p >= 90 ? "#10B981" : p >= 70 ? "#F59E0B" : "#EF4444" }}>{p}%</div>
                          </td>
                        );
                      })}
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
            </>
          )}
        </>
      )}
    </Layout>
  );
}
