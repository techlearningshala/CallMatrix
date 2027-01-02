import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, Download, ChevronDown, ChevronUp, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { get as apiGet } from "../api/client";
import { useDateRange } from "../lib/useDateRange";
import { useTeams } from "../api/hooks";
import type { Source } from "../api/hooks";
import { maskPhone } from "../lib/utils";
import { useAuth } from "../lib/auth";
import { usePermissions, useTeamLeaders } from "../api/hooks";

const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";

function authHeaders(): HeadersInit {
  const token = localStorage.getItem("cm_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function formatSeconds(s: number | null) {
  if (!s || s < 0) return "—";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function formatDT(dt: string | null) {
  if (!dt) return "—";
  const d = new Date(dt);
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
}

function StatusBadge({ status }: { status: string }) {
  const cfg = {
    connected: { color: "var(--green)",  label: "✅ Connected" },
    attempted: { color: "var(--amber)",  label: "🔄 Attempted" },
    pending:   { color: "var(--red)",    label: "⏳ Pending" },
  }[status] ?? { color: "var(--muted)", label: status };
  return <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 10, background: "var(--subtle)", color: cfg.color, border: "1px solid currentColor" }}>{cfg.label}</span>;
}

function LogsModal({ clientNumber, fromDate, toDate, source, onClose, canViewPhone }: any) {
  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["missed-logs", clientNumber, fromDate, toDate],
    queryFn: () => fetch(`${API}/missed-calls/logs/${encodeURIComponent(clientNumber)}?from_date=${fromDate}&to_date=${toDate}&source=${source}`, { headers: authHeaders() }).then(r => r.json()),
  });

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: "var(--card)", borderRadius: 16, width: "100%", maxWidth: 700, maxHeight: "80vh", overflow: "auto" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>Call Timeline</h3>
            <div style={{ fontSize: 12, color: "var(--faint)", marginTop: 2 }}>
              {canViewPhone ? clientNumber : maskPhone(clientNumber)}
            </div>
          </div>
          <button onClick={onClose} style={{ border: "none", background: "none", fontSize: 20, cursor: "pointer", color: "var(--faint)" }}>×</button>
        </div>
        <div style={{ padding: 20 }}>
          {isLoading ? <Spinner /> : (
            <div style={{ position: "relative" }}>
              <div style={{ position: "absolute", left: 16, top: 0, bottom: 0, width: 2, background: "var(--border)" }} />
              {(logs as any[]).map((l: any, i: number) => {
                const isInbound = l.direction === "inbound";
                const isMissed = l.status === "missed";
                const isConnected = l.status === "connected";
                const dotColor = isMissed ? "#EF4444" : isConnected ? "#10B981" : "#F59E0B";
                return (
                  <div key={i} style={{ display: "flex", gap: 16, marginBottom: 16, paddingLeft: 8 }}>
                    <div style={{ width: 24, height: 24, borderRadius: "50%", background: dotColor, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, position: "relative", zIndex: 1 }}>
                      {isInbound ? <PhoneIncoming size={12} color="white" /> : <PhoneOutgoing size={12} color="white" />}
                    </div>
                    <div style={{ background: "var(--subtle)", borderRadius: 8, padding: "10px 14px", flex: 1 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 700, color: isInbound ? "#8B5CF6" : "#3B82F6" }}>
                          {isInbound ? "📥 Inbound" : "📤 Outbound"} — <StatusBadge status={l.status} />
                        </span>
                        <span style={{ fontSize: 11, color: "var(--faint)" }}>{formatDT(l.call_time_ist)}</span>
                      </div>
                      <div style={{ fontSize: 12, color: "var(--muted)" }}>
                        {l.agent_name && <span>Agent: <strong>{l.agent_name}</strong> · </span>}
                        Duration: {l.call_duration}s
                        {l.talk_time > 0 && <span> · Talk: {l.talk_time}s</span>}
                        <span style={{ fontSize: 10, color: "var(--faint)", marginLeft: 8 }}>[{l.source}]</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function MissedCalls() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate, timeWindow, setTimeWindow } = useDateRange("today");
  const [source, setSource] = useState<Source>("all");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [teamLeader, setTeamLeader] = useState("");
  const [selectedNumber, setSelectedNumber] = useState<string | null>(null);
  const { user } = useAuth();
  const { data: perms } = usePermissions();
  const { data: teamLeadersData } = useTeamLeaders();
  const roleLevel = (user as any)?.role_level ?? 5;
  const canExport = perms?.missed_calls?.export ?? false;
  const canView = perms?.missed_calls?.view ?? false;
  const canViewPhone = perms?.missed_calls?.view_phone ?? false;

  const { data, isLoading } = useQuery({
    queryKey: ["missed-calls", dates, source, statusFilter, teamLeader],
    queryFn: () => apiGet<any>("/missed-calls", { ...dates, source, ...(statusFilter ? { status_filter: statusFilter } : {}), ...(teamLeader ? { team_leader: teamLeader } : {}) } as Record<string, string>),
    staleTime: 60000,
  });

  const summary = data?.summary;
  const results = (data?.results ?? []).filter((r: any) =>
    !search || r.client_number?.includes(search) || r.missed_agent_name?.toLowerCase().includes(search.toLowerCase())
  );

  const selSt: React.CSSProperties = { fontSize: 12.5, fontFamily: "inherit", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: "7px 12px", background: "var(--card)", color: "var(--muted)", cursor: "pointer", outline: "none", fontWeight: 500 };

  function exportCSV() {
    const rows = results.map((r: any) => [
      canViewPhone ? r.client_number : maskPhone(r.client_number),
      r.missed_at_ist ? new Date(r.missed_at_ist).toLocaleString("en-IN") : "",
      r.missed_agent_name ?? "—",
      r.callback_result,
      r.callback_attempts ?? 0,
      r.first_callback_ist ? new Date(r.first_callback_ist).toLocaleString("en-IN") : "—",
      formatSeconds(r.callback_wait_seconds),
      r.connected_agent ?? "—",
      r.source,
    ]);
    const headers = ["Client Number", "Missed At", "Missed Agent", "Status", "Callback Attempts", "First Callback", "Wait Time", "Connected By", "Source"];
    const csv = [headers, ...rows].map(r => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `missed_calls_${dates.from_date}_to_${dates.to_date}.csv`;
    a.click();
  }

  if (!canView) return <Layout><div style={{ padding: 40, textAlign: "center", color: "var(--faint)" }}>You do not have permission to view this page.</div></Layout>;
  return (
    <Layout>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>📞 Missed Call Report</h1>
          <p style={{ fontSize: 13, color: "var(--muted)", margin: "3px 0 0" }}>
            Inbound missed calls and callback tracking
            {timeWindow.from_time && " · Callbacks use the selected dates."}
          </p>
        </div>
        <DateFilter timeWindow={timeWindow} onTimeWindow={setTimeWindow} preset={preset} fromDate={fromDate} toDate={toDate} onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* Summary Cards */}
      {summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14, marginBottom: 20 }}>
          {[
            { label: "Total Missed", value: summary.total_missed, cls: "accent-card-pink", icon: "📵" },
            { label: "Connected", value: summary.connected, cls: "accent-card-green", icon: "✅" },
            { label: "Attempted", value: summary.attempted, cls: "accent-card-amber", icon: "🔄" },
            { label: "Pending", value: summary.pending, cls: "accent-card-teal", icon: "⏳" },
            { label: "Callback Rate", value: `${summary.callback_rate}%`, cls: "accent-card-purple", icon: "📊" },
            { label: "Avg Wait Time", value: formatSeconds(summary.avg_callback_seconds), cls: "accent-card-blue", icon: "⏱" },
          ].map(c => (
            <div key={c.label} className={`accent-card ${c.cls} cm-lift`}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.65)", margin: "0 0 12px" }}>{c.icon} {c.label}</p>
              <p style={{ fontSize: 30, fontWeight: 800, color: "white", letterSpacing: "-0.7px", margin: 0 }}>{c.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
        <select value={source} onChange={e => setSource(e.target.value as Source)} style={selSt}>
          <option value="all">All Sources</option>
          <option value="smartflo">Smartflo</option>
          <option value="callyzer">Callyzer</option>
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} style={selSt}>
          <option value="">All Status</option>
          <option value="pending">⏳ Pending</option>
          <option value="attempted">🔄 Attempted</option>
          <option value="connected">✅ Connected</option>
        </select>
        {roleLevel <= 3 && (teamLeadersData ?? []).length > 0 && (
          <select value={teamLeader} onChange={e => setTeamLeader(e.target.value)} style={selSt}>
            <option value="">All Team Leaders</option>
            {(teamLeadersData ?? []).map((tl: any) => (
              <option key={tl.id} value={tl.name}>{tl.name}</option>
            ))}
          </select>
        )}
        <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
          <Search size={13} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--faint)", pointerEvents: "none" }} />
          <input type="text" placeholder="Search by number or agent…" value={search} onChange={e => setSearch(e.target.value)}
            style={{ ...selSt, paddingLeft: 34, width: "100%", boxSizing: "border-box" }} />
        </div>
        {canExport && <button onClick={exportCSV} style={{ display: "flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--card)", color: "var(--muted)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
          <Download size={13} /> Export CSV
        </button>}
        <button onClick={() => { setSource("all"); setStatusFilter(""); setSearch(""); setTeamLeader(""); applyPreset("today"); }}
          style={{ padding: "7px 14px", borderRadius: 8, border: "1px solid #EF4444", background: "#FEF2F2", color: "#EF4444", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
          ✕ Reset All
        </button>
      </div>

      {/* Table */}
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
        {isLoading ? <Spinner /> : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "var(--subtle)", borderBottom: "1px solid var(--border)" }}>
                  {["Client Number", "Missed At", "Missed By", "Source", "Status", "Callbacks", "First Callback", "Wait Time", "Connected By", "Logs"].map(h => (
                    <th key={h} style={{ padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", textAlign: "left", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {results.map((r: any, i: number) => (
                  <tr key={i} style={{ borderBottom: "1px solid var(--border)", background: r.callback_result === "pending" ? "rgba(239,68,68,0.02)" : "transparent" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--subtle)")}
                    onMouseLeave={e => (e.currentTarget.style.background = r.callback_result === "pending" ? "rgba(239,68,68,0.02)" : "transparent")}>
                    <td style={{ padding: "10px 14px", fontFamily: "monospace", fontSize: 12 }}>
                      {canViewPhone ? r.client_number : maskPhone(r.client_number)}
                    </td>
                    <td style={{ padding: "10px 14px", fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap" }}>{formatDT(r.missed_at_ist)}</td>
                    <td style={{ padding: "10px 14px", fontWeight: 600 }}>{r.missed_agent_name ?? "—"}</td>
                    <td style={{ padding: "10px 14px" }}>
                      <span style={{ fontSize: 10, fontWeight: 600, padding: "2px 6px", borderRadius: 6, background: "var(--subtle)", color: "var(--muted)", border: "1px solid var(--border)" }}>{r.source}</span>
                    </td>
                    <td style={{ padding: "10px 14px" }}><StatusBadge status={r.callback_result} /></td>
                    <td style={{ padding: "10px 14px", textAlign: "center" }}>{r.callback_attempts ?? 0}</td>
                    <td style={{ padding: "10px 14px", fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap" }}>{formatDT(r.first_callback_ist)}</td>
                    <td style={{ padding: "10px 14px", fontWeight: 600, color: r.callback_wait_seconds > 3600 ? "#EF4444" : r.callback_wait_seconds > 1800 ? "#F59E0B" : "#10B981" }}>
                      {formatSeconds(r.callback_wait_seconds)}
                    </td>
                    <td style={{ padding: "10px 14px", fontSize: 12 }}>{r.connected_agent ?? "—"}</td>
                    <td style={{ padding: "10px 14px" }}>
                      <button onClick={() => setSelectedNumber(r.client_number)}
                        style={{ fontSize: 11, fontWeight: 600, color: "var(--accent)", background: "var(--accent-soft)", border: "1px solid var(--accent)", borderRadius: 6, padding: "3px 10px", cursor: "pointer" }}>
                        View
                      </button>
                    </td>
                  </tr>
                ))}
                {!results.length && (
                  <tr><td colSpan={10} style={{ padding: 52, textAlign: "center", color: "var(--faint)" }}>No missed calls found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedNumber && (
        <LogsModal
          clientNumber={selectedNumber}
          fromDate={dates.from_date}
          toDate={dates.to_date}
          source={source}
          onClose={() => setSelectedNumber(null)}
          canViewPhone={canViewPhone}
        />
      )}
    </Layout>
  );
}
