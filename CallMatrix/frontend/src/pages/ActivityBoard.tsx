import { useState, useEffect } from "react";
import { RefreshCw, Search, Users, PhoneCall, Clock, PhoneOff } from "lucide-react";
import { useEmployees } from "../api/hooks";
import type { Source } from "../api/hooks";
import { formatDuration, formatNumber } from "../lib/utils";
import { useDateRange } from "../lib/useDateRange";

function getInitials(name: string) {
  return name.split(" ").map(w => w[0]).join("").toUpperCase().slice(0, 2);
}

function getAvatarColor(name: string) {
  const colors = ["#6366F1","#10B981","#F59E0B","#EF4444","#8B5CF6","#0EA5E9","#FF1493","#F97316","#14B8A6","#EC4899"];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function formatTime(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
}

function AgentCard({ agent }: { agent: any }) {
  const isActive = agent.calls > 0;
  const color = getAvatarColor(agent.agent_name);
  const initials = getInitials(agent.agent_name);
  const connectRate = agent.connect_rate ?? 0;

  return (
    <div style={{ background: "white", borderRadius: 12, border: `1.5px solid ${isActive ? "#E2E8F0" : "#F1F5F9"}`,
      padding: "14px 16px", boxShadow: isActive ? "0 2px 8px rgba(0,0,0,0.06)" : "none",
      opacity: isActive ? 1 : 0.6, transition: "all 0.2s" }}>
      
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: color,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 13, fontWeight: 700, color: "white" }}>{initials}</div>
          <div>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#0F172A", margin: 0 }}>{agent.agent_name}</p>
            <p style={{ fontSize: 11, color: "#94A3B8", margin: 0 }}>{agent.team_name ?? "No Team"}</p>
          </div>
        </div>
        <span style={{ fontSize: 11, fontWeight: 600, padding: "3px 8px", borderRadius: 10,
          background: isActive ? "#F0FDF4" : "#F8FAFC",
          color: isActive ? "#10B981" : "#94A3B8",
          border: `1px solid ${isActive ? "#BBF7D0" : "#E2E8F0"}` }}>
          {isActive ? "Active" : "Inactive"}
        </span>
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 10 }}>
        <div style={{ textAlign: "center", background: "#F8FAFC", borderRadius: 8, padding: "6px 4px" }}>
          <p style={{ fontSize: 18, fontWeight: 700, color: "#0F172A", margin: 0 }}>{formatNumber(agent.calls)}</p>
          <p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", margin: 0 }}>Calls</p>
        </div>
        <div style={{ textAlign: "center", background: "#F0FDF4", borderRadius: 8, padding: "6px 4px" }}>
          <p style={{ fontSize: 18, fontWeight: 700, color: "#10B981", margin: 0 }}>{formatNumber(agent.connected)}</p>
          <p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", margin: 0 }}>Connected</p>
        </div>
        <div style={{ textAlign: "center", background: "#F8FAFC", borderRadius: 8, padding: "6px 4px" }}>
          <p style={{ fontSize: 14, fontWeight: 700, color: "#6366F1", margin: 0 }}>{formatDuration(agent.talk_time)}</p>
          <p style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase", margin: 0 }}>Talk Time</p>
        </div>
      </div>

      {/* Connect Rate Bar */}
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
          <span style={{ fontSize: 10, color: "#94A3B8", textTransform: "uppercase" }}>Connect Rate</span>
          <span style={{ fontSize: 11, fontWeight: 600, color: connectRate >= 50 ? "#10B981" : connectRate >= 20 ? "#F59E0B" : "#EF4444" }}>
            {connectRate.toFixed(1)}%
          </span>
        </div>
        <div style={{ height: 4, background: "#F1F5F9", borderRadius: 2 }}>
          <div style={{ height: "100%", width: `${Math.min(connectRate, 100)}%`, borderRadius: 2,
            background: connectRate >= 50 ? "#10B981" : connectRate >= 20 ? "#F59E0B" : "#EF4444" }} />
        </div>
      </div>

      {/* First / Last Call */}
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span style={{ fontSize: 11, color: "#94A3B8" }}>
          First: <span style={{ color: "#475569", fontWeight: 500 }}>{formatTime(agent.first_call)}</span>
        </span>
        <span style={{ fontSize: 11, color: "#94A3B8" }}>
          Last: <span style={{ color: "#475569", fontWeight: 500 }}>{formatTime(agent.last_call)}</span>
        </span>
      </div>
    </div>
  );
}

interface Props { source?: Source; teamId?: number; dates?: { from_date: string; to_date: string }; }

export default function ActivityBoard({ source: propSource, teamId: propTeamId, dates: propDates }: Props = {}) {
  const { dates: todayDates } = useDateRange("today");
  const dates = propDates ?? todayDates;
  const source = propSource ?? "all";
  const teamId = propTeamId;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "inactive">("all");
  const [lastRefresh, setLastRefresh] = useState(new Date());
  const { data, isLoading, refetch } = useEmployees(dates, source, teamId);

  // Auto refresh every 2 minutes
  useEffect(() => {
    const interval = setInterval(() => {
      refetch();
      setLastRefresh(new Date());
    }, 120000);
    return () => clearInterval(interval);
  }, [refetch]);

  const agents = (data ?? []).filter(e => e.agent_name);
  const activeAgents = agents.filter(e => e.calls > 0);
  const inactiveAgents = agents.filter(e => e.calls === 0);
  const totalCalls = agents.reduce((s, e) => s + e.calls, 0);
  const totalTalkTime = agents.reduce((s, e) => s + e.talk_time, 0);
  const maxCalls = agents.length ? Math.max(...agents.map(e => e.calls)) : 1;

  const filtered = agents.filter(e => {
    if (filter === "active" && e.calls === 0) return false;
    if (filter === "inactive" && e.calls > 0) return false;
    if (search && !e.agent_name!.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  }).sort((a, b) => b.calls - a.calls);

  const handleRefresh = () => { refetch(); setLastRefresh(new Date()); };

  return (
    <div>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <p style={{ fontSize: 11, color: "#94A3B8", margin: 0 }}>
            Real-time attendance and call activity board (today) · Last updated {lastRefresh.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
          </p>
        </div>
        <button onClick={handleRefresh}
          style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8,
            border: "1px solid #E2E8F0", background: "white", fontSize: 12, color: "#64748B", cursor: "pointer" }}>
          <RefreshCw size={13} /> Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12, marginBottom: 20 }}>
        {[
          { label: "Active Today",   value: activeAgents.length,            color: "#10B981", icon: Users,    bg: "#F0FDF4" },
          { label: "Inactive",       value: inactiveAgents.length,          color: "#EF4444", icon: PhoneOff, bg: "#FEF2F2" },
          { label: "Total Calls Today", value: formatNumber(totalCalls),    color: "#6366F1", icon: PhoneCall, bg: "#EEF2FF" },
          { label: "Talk Time Today",value: formatDuration(totalTalkTime),  color: "#F59E0B", icon: Clock,    bg: "#FFFBEB" },
        ].map((c, i) => (
          <div key={i} style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", padding: "16px 20px", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <p style={{ fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", color: "#94A3B8", margin: 0 }}>{c.label}</p>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: c.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <c.icon size={15} color={c.color} />
              </div>
            </div>
            <p style={{ fontSize: 26, fontWeight: 700, color: c.color, margin: 0 }}>{c.value}</p>
          </div>
        ))}
      </div>

      {/* Search + Filter */}
      <div style={{ display: "flex", gap: 10, marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }} />
          <input type="text" placeholder="Search employee..." value={search} onChange={e => setSearch(e.target.value)}
            style={{ width: "100%", fontSize: 13, border: "1px solid #E2E8F0", borderRadius: 8, padding: "7px 12px 7px 32px", outline: "none", color: "#0F172A", boxSizing: "border-box" }} />
        </div>
        <div style={{ display: "flex", gap: 2, background: "#F8FAFC", borderRadius: 8, padding: 3, border: "1px solid #E2E8F0" }}>
          {([
            { key: "all",      label: `All (${agents.length})` },
            { key: "active",   label: `Active (${activeAgents.length})` },
            { key: "inactive", label: `Inactive (${inactiveAgents.length})` },
          ] as const).map(f => (
            <button key={f.key} onClick={() => setFilter(f.key)}
              style={{ padding: "5px 14px", borderRadius: 6, border: "none", fontSize: 12, fontWeight: 500, cursor: "pointer",
                background: filter === f.key ? "white" : "transparent",
                color: filter === f.key ? "#0F172A" : "#94A3B8",
                boxShadow: filter === f.key ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}>{f.label}</button>
          ))}
        </div>
      </div>

      {/* Agent Cards Grid */}
      {isLoading ? (
        <div style={{ textAlign: "center", padding: 40, color: "#94A3B8" }}>Loading agents...</div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
          {filtered.map((agent, i) => (
            <AgentCard key={i} agent={agent} />
          ))}
          {filtered.length === 0 && (
            <div style={{ gridColumn: "1/-1", textAlign: "center", padding: 40, color: "#94A3B8" }}>
              No agents found
            </div>
          )}
        </div>
      )}
    </div>
  );
}
