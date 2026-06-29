import { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import { RefreshCw, Search, Download } from "lucide-react";
import { useEmployees } from "../api/hooks";
import { useQuery } from "@tanstack/react-query";
import { get as apiGet } from "../api/client";
import type { Source } from "../api/hooks";
import { formatDuration, formatNumber } from "../lib/utils";
import { useDateRange } from "../lib/useDateRange";

function getInitials(name: string) {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}
function getColor(name: string) {
  const colors = ["#FF1493","#2563EB","#12B76A","#F79009","#7C3AED","#0891B2","#DB2777","#EA580C"];
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return colors[Math.abs(h) % colors.length];
}
function fmtTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function AgentCard({ agent, secondCall }: { agent: any; secondCall?: string }) {
  const isActive = agent.calls > 0;
  const color = getColor(agent.agent_name);
  const cr = agent.connect_rate ?? 0;
  const crColor = cr >= 50 ? "var(--green)" : cr >= 20 ? "var(--amber)" : "var(--red)";

  return (
    <div className="cm-lift" style={{
      background: "var(--card)", border: "1px solid var(--border)",
      borderRadius: "var(--r-lg)", padding: "16px 18px",
      opacity: isActive ? 1 : 0.45,
      boxShadow: isActive ? "var(--shadow-sm)" : "var(--shadow-xs)",
    }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 38, height: 38, borderRadius: 11,
            background: `linear-gradient(135deg, ${color}, ${color}CC)`,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 12, fontWeight: 800, color: "white", flexShrink: 0,
            boxShadow: `0 4px 10px ${color}40`,
          }}>{getInitials(agent.agent_name)}</div>
          <div>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", margin: 0 }}>{agent.agent_name}</p>
            <p style={{ fontSize: 11, color: "var(--faint)", margin: 0 }}>{agent.team_name ?? "No Team"}</p>
          </div>
        </div>
        <span style={{
          fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20,
          background: isActive ? "rgba(18,183,106,0.12)" : "rgba(158,163,176,0.10)",
          color: isActive ? "var(--green)" : "var(--faint)",
          border: `1px solid ${isActive ? "rgba(18,183,106,0.20)" : "var(--border)"}`,
        }}>{isActive ? "Active" : "Inactive"}</span>
      </div>

      {/* Net Points */}
      <div style={{ background: "rgba(124,58,237,0.09)", borderRadius: "var(--r-md)", padding: "10px 12px", marginBottom: 10, textAlign: "center" }}>
        <div style={{ fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "#7C3AED", marginBottom: 4 }}>⭐ Net Points</div>
        <div style={{ fontSize: 28, fontWeight: 800, color: "#7C3AED", letterSpacing: "-0.5px" }}>{formatNumber(agent.net_points ?? 0)}</div>
      </div>
      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 14 }}>
        {[
          { label: "Calls",     value: formatNumber(agent.calls),       bg: "var(--subtle)",                  color: "var(--ink)"    },
          { label: "Connected", value: formatNumber(agent.connected),   bg: "rgba(18,183,106,0.08)",          color: "var(--green)"  },
          { label: "Talk",      value: formatDuration(agent.talk_time), bg: "rgba(37,99,235,0.08)",           color: "var(--blue)"   },
        ].map(s => (
          <div key={s.label} style={{ textAlign: "center", background: s.bg, borderRadius: "var(--r-md)", padding: "8px 4px" }}>
            <p style={{ fontSize: 17, fontWeight: 800, color: s.color, margin: 0, letterSpacing: "-0.3px" }}>{s.value}</p>
            <p style={{ fontSize: 9.5, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em", margin: 0, marginTop: 2 }}>{s.label}</p>
          </div>
        ))}
      </div>

      {/* Connect rate */}
      <div style={{ marginBottom: 11 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
          <span style={{ fontSize: 10.5, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Connect Rate</span>
          <span style={{ fontSize: 12, fontWeight: 800, color: crColor }}>{cr.toFixed(1)}%</span>
        </div>
        <div style={{ height: 5, background: "var(--border)", borderRadius: 3 }}>
          <div style={{ height: "100%", width: `${Math.min(cr, 100)}%`, borderRadius: 3, background: crColor, transition: "width 0.4s" }} />
        </div>
      </div>

      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span style={{ fontSize: 11, color: "var(--faint)" }}>First <span style={{ color: "var(--muted)", fontWeight: 600 }}>{fmtTime(agent.first_call)}</span></span>
        <span style={{ fontSize: 11, color: "var(--faint)" }}>2nd <span style={{ color: "var(--muted)", fontWeight: 600 }}>{secondCall ? fmtTime(secondCall) : "—"}</span></span>
        <span style={{ fontSize: 11, color: "var(--faint)" }}>Last <span style={{ color: "var(--muted)", fontWeight: 600 }}>{fmtTime(agent.last_call)}</span></span>
      </div>
    </div>
  );
}

interface Props { source?: Source; teamId?: number; teamLeader?: string; dates?: { from_date: string; to_date: string }; }


function exportActivityXLSX(agents: any[], secondCalls: any, fromDate: string, toDate: string, dailyData?: any) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Summary
  const headers = ["Name", "Team Leader", "Manager", "Role", "Calls", "Outgoing", "Incoming", "Connected", "Connect%", "Talk Time(min)", "Avg Duration(s)", "Productive", "Leads", "Fake Dials", "Net Points", "First Call", "2nd Call", "Last Call"];
  const rows = agents.map((e: any) => {
    const talkMins = Math.round((e.talk_time ?? 0) / 60);
    const fake = e.fake_dials ?? 0;
    const net = Math.round(e.calls + talkMins - fake);
    return [
      e.agent_name ?? "",
      e.team_leader ?? "",
      e.manager ?? "",
      e.role_name ?? "",
      e.calls, e.outgoing, e.incoming, e.connected,
      e.connect_rate ?? 0, talkMins, e.avg_duration ?? 0,
      e.productive, e.unique_leads ?? 0, fake, net,
      e.first_call ? new Date(e.first_call).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "",
      secondCalls?.[e.agent_name ?? ""] ? new Date(secondCalls[e.agent_name ?? ""]).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "",
      e.last_call ? new Date(e.last_call).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "",
    ];
  });

  const ws1 = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  XLSX.utils.book_append_sheet(wb, ws1, "Summary");

  // Sheet 2: Date-wise breakdown
  if (dailyData && Object.keys(dailyData).length > 0) {
    const allDates = Array.from(new Set(
      Object.values(dailyData as any).flatMap((d: any) => Object.keys(d))
    )).sort() as string[];

    const dateHeaders = ["Name", "Team Leader", "Date", "Calls", "Outgoing", "Incoming", "Connected", "Connect%", "Talk(min)", "Productive", "Fake Dials", "Net Points", "First Call", "2nd Call", "Last Call"];
    const dateRows: any[] = [];

    agents.forEach((e: any) => {
      const agentData = (dailyData as any)[e.agent_name ?? ""];
      if (!agentData) return;
      allDates.forEach((d: string) => {
        const day = agentData[d];
        if (!day) return;
        const fmtT = (iso: string | null) => iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }) : "";
        dateRows.push([
          e.agent_name ?? "", e.team_leader ?? "", d,
          day.calls, day.outgoing, day.incoming, day.connected,
          day.connect_rate, day.talk_mins, day.productive,
          day.fake_dials, day.net_points,
          fmtT(day.first_call), fmtT(day.second_call), fmtT(day.last_call)
        ]);
      });
    });

    const ws2 = XLSX.utils.aoa_to_sheet([dateHeaders, ...dateRows]);
    XLSX.utils.book_append_sheet(wb, ws2, "Date-wise");
  }

  XLSX.writeFile(wb, `activity_board_${fromDate}_to_${toDate}.xlsx`);
}

export default function ActivityBoard({ source: ps, teamId, teamLeader, dates: pd }: Props = {}) {
  const { dates: todayDates } = useDateRange("today");
  const dates = pd ?? todayDates;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const { data, isLoading, refetch } = useEmployees(dates, ps ?? "all", teamId, teamLeader);

  useEffect(() => {
    const iv = setInterval(() => { refetch(); setLastRefresh(new Date()); }, 120000);
    return () => clearInterval(iv);
  }, [refetch]);

  const agents = (data ?? []).filter(e => e.agent_name);
  const { data: dailyBreakdown } = useQuery({
    queryKey: ["daily-breakdown-activity", dates, ps, teamLeader],
    queryFn: () => apiGet<any>("/employees/daily-breakdown", {
      ...dates, source: ps ?? "all",
      ...(teamLeader ? { team_leader: teamLeader } : {}),
    } as any),
    enabled: dates.from_date !== dates.to_date,
  });

  const { data: secondCalls } = useQuery({
    queryKey: ["second-calls", dates],
    queryFn: () => apiGet<any>("/employees/second-calls", { ...dates, source: ps ?? "all", ...(teamLeader ? { team_leader: teamLeader } : {}) } as any),
  });

  const active = agents.filter(e => e.calls > 0);
  const inactive = agents.filter(e => e.calls === 0);
  const totalCalls = agents.reduce((s, e) => s + e.calls, 0);
  const totalTalk = agents.reduce((s, e) => s + e.talk_time, 0);

  const filtered = agents.filter(e => {
    if (filter === "active" && e.calls === 0) return false;
    if (filter === "inactive" && e.calls > 0) return false;
    if (search && !e.agent_name!.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => b.calls - a.calls);

  return (
    <div>
      {/* Sub-header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 10 }}>
        <p style={{ fontSize: 13, color: "var(--faint)", margin: 0 }}>
          Real-time attendance · Updated {lastRefresh.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
        </p>
        <button onClick={() => { refetch(); setLastRefresh(new Date()); }} style={{
          display: "flex", alignItems: "center", gap: 7, padding: "7px 14px",
          borderRadius: "var(--r-md)", border: "1px solid var(--border)",
          background: "var(--card)", fontSize: 12.5, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 500,
        }}><RefreshCw size={13} /> Refresh</button>
          <button onClick={() => exportActivityXLSX(filtered, secondCalls, dates.from_date, dates.to_date, dailyBreakdown)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 13px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--card)", fontSize: 12.5, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 500 }}>
          <Download size={13} /> Export</button>
      </div>

      {/* KPI accent cards */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 14, marginBottom: 22 }}>
        {[
          { label: "Active Today",  value: active.length,           cls: "accent-card-green"  },
          { label: "Inactive",      value: inactive.length,          cls: "accent-card-blue"   },
          { label: "Total Calls",   value: formatNumber(totalCalls), cls: "accent-card-pink"   },
          { label: "Talk Time",     value: formatDuration(totalTalk), cls: "accent-card-amber"  },
        ].map(k => (
          <div key={k.label} className={`accent-card ${k.cls} cm-lift`}>
            <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.65)", margin: "0 0 12px" }}>{k.label}</p>
            <p style={{ fontSize: 28, fontWeight: 800, color: "white", margin: 0, letterSpacing: "-0.5px" }}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Search + filter */}
      <div style={{ display: "flex", gap: 10, marginBottom: 18, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <Search size={13} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--faint)", pointerEvents: "none" }} />
          <input type="text" placeholder="Search employee…" value={search} onChange={e => setSearch(e.target.value)} style={{
            width: "100%", fontSize: 13, fontFamily: "inherit",
            border: "1px solid var(--border)", borderRadius: "var(--r-md)",
            padding: "8px 12px 8px 34px", background: "var(--card)", color: "var(--ink)",
            outline: "none", boxSizing: "border-box", fontWeight: 500,
          }} />
        </div>
        <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3 }}>
          {([
            { key: "all",      label: `All (${agents.length})` },
            { key: "active",   label: `Active (${active.length})` },
            { key: "inactive", label: `Inactive (${inactive.length})` },
          ] as const).map(f => (
            <button key={f.key} onClick={() => setFilter(f.key)} style={{
              padding: "5px 14px", borderRadius: 9, border: "none", fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
              background: filter === f.key ? "var(--card)" : "transparent",
              color: filter === f.key ? "var(--ink)" : "var(--muted)",
              boxShadow: filter === f.key ? "var(--shadow-xs)" : "none",
              transition: "all 110ms",
            }}>{f.label}</button>
          ))}
        </div>
      </div>

      {/* Agent grid */}
      {isLoading ? (
        <div style={{ textAlign: "center", padding: 52, color: "var(--faint)" }}>Loading agents…</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(265px, 1fr))", gap: 14 }}>
          {filtered.map((agent, i) => <AgentCard key={i} agent={agent} secondCall={(secondCalls as any)?.[agent.agent_name ?? ""]} />)}
          {!filtered.length && <div style={{ gridColumn: "1/-1", textAlign: "center", padding: 52, color: "var(--faint)" }}>No agents found</div>}
        </div>
      )}
    </div>
  );
}
