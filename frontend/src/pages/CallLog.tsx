import { useState } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Layout from "../components/Layout";
import Badge from "../components/Badge";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useCalls, useTeams, usePermissions } from "../api/hooks";
import { maskPhone } from "../lib/utils";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatDate, formatNumber } from "../lib/utils";
import AuditForm from "../components/AuditForm";
import { useQuery } from "@tanstack/react-query";
import { get as apiGet } from "../api/client";

const PAGE_SIZE = 50;
const SOURCE_OPTS: { value: Source; label: string }[] = [
  { value: "all", label: "All" },
  { value: "smartflo", label: "Smartflo" },
  { value: "callyzer", label: "Callyzer" },
];

const selSt: React.CSSProperties = {
  fontSize: 12.5, fontFamily: "inherit",
  border: "1px solid var(--border)", borderRadius: "var(--r-md)",
  padding: "7px 12px", background: "var(--card)", color: "var(--muted)",
  cursor: "pointer", outline: "none", fontWeight: 500,
};

export default function CallLog() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate, timeWindow, setTimeWindow } = useDateRange("today");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState<Source>("all");
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const [callType, setCallType] = useState<string>("all");
  const [showFilters, setShowFilters] = useState(false);
  const [hasRecording, setHasRecording] = useState<string>("");
  const [minDuration, setMinDuration] = useState("");
  const [maxDuration, setMaxDuration] = useState("");
  const [minTalkTime, setMinTalkTime] = useState("");
  const [maxTalkTime, setMaxTalkTime] = useState("");
  const [auditCall, setAuditCall] = useState<any>(null);
  const [auditedCallIds, setAuditedCallIds] = useState<Set<string>>(new Set());
  const { data: perms } = usePermissions();
  const canViewPhone = perms?.calls?.view_phone ?? false;
  const canAudit = perms?.quality_audit?.edit ?? false;
  const { data: auditedIds } = useQuery({
    queryKey: ["audited-call-ids", dates],
    queryFn: () => apiGet<string[]>("/audit/audited-call-ids", dates as any),
    enabled: canAudit,
  });
  const allAuditedIds = new Set([...Array.from(auditedCallIds), ...(auditedIds ?? [])]);
  const { data: teamsData } = useTeams();

  const params = {
    ...dates, page, limit: PAGE_SIZE, source,
    ...(callType !== "all" ? { call_type: callType } : {}),
    ...(search && { search }),
    ...(direction && { direction }),
    ...(status && { status }),
  };
  const { data, isLoading } = useCalls({
    ...params,
    ...(teamId ? { team_id: teamId } : {}),
    ...(minDuration ? { min_duration: minDuration } : {}),
    ...(maxDuration ? { max_duration: maxDuration } : {}),
    ...(minTalkTime ? { min_talk_time: minTalkTime } : {}),
    ...(maxTalkTime ? { max_talk_time: maxTalkTime } : {}),
    ...(hasRecording ? { has_recording: hasRecording } : {}),
  });
  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 1;

  const statCards = data ? [
    { label: "Total", value: formatNumber(data.stats.total), cls: "accent-card-blue" },
    { label: "Connected", value: formatNumber(data.stats.connected), cls: "accent-card-green" },
    { label: "Avg Duration", value: formatDuration(data.stats.avg_duration), cls: "accent-card-amber" },
  ] : [];

  return (
    <Layout>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 22, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.5px" }}>Call Log</h1>
          <p style={{ fontSize: 13, color: "var(--muted)", margin: "3px 0 0" }}>Browse all CDR records</p>
        </div>
        <DateFilter timeWindow={timeWindow} onTimeWindow={(window => { setTimeWindow(window); setPage(1); })} preset={preset} fromDate={fromDate} toDate={toDate} onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* Source tabs */}
      <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3, marginBottom: 20, width: "fit-content" }}>
        {SOURCE_OPTS.map(opt => (
          <button key={opt.value} onClick={() => { setSource(opt.value); setPage(1); if (opt.value === "callyzer") setCallType("all"); }}
            style={{
              padding: "5px 18px", borderRadius: 9, border: "none",
              fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
              background: source === opt.value ? "var(--accent)" : "transparent",
              color: source === opt.value ? "white" : "var(--muted)",
              boxShadow: source === opt.value ? "0 4px 12px rgba(255,20,147,0.28)" : "none",
              transition: "all 120ms",
            }}>{opt.label}</button>
        ))}
      </div>

      {/* Accent stat cards */}
      {data && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 14, marginBottom: 22 }}>
          {statCards.map(s => (
            <div key={s.label} className={`accent-card ${s.cls} cm-lift`}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.65)", margin: "0 0 12px" }}>{s.label}</p>
              <p style={{ fontSize: 32, fontWeight: 800, color: "white", letterSpacing: "-0.8px", margin: 0 }}>{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Table card */}
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
        {/* Filter bar */}
        <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <select value={teamId ?? ""} onChange={e => { setTeamId(e.target.value ? Number(e.target.value) : undefined); setPage(1); }}
            style={{ ...selSt, color: teamId ? "var(--accent)" : "var(--muted)" }}>
            <option value="">All Teams</option>
            {(teamsData ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>

          <div style={{ position: "relative", flex: 1, minWidth: 200 }}>
            <Search size={13} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--faint)", pointerEvents: "none" }} />
            <input type="text" placeholder="Search employee or number…" value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              style={{ ...selSt, paddingLeft: 34, width: "100%", boxSizing: "border-box" }} />
          </div>

          {source !== "callyzer" && (
            <div style={{ display: "flex", gap: 6 }}>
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

          <div style={{ display: "flex", gap: 6 }}>
            {[{ v: "yes", l: "🎙 Has Recording" }, { v: "no", l: "No Recording" }].map(r => (
              <button key={r.v} onClick={() => { setHasRecording(hasRecording === r.v ? "" : r.v); setPage(1); }} style={{
                padding: "6px 14px", borderRadius: 20, fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
                border: `1.5px solid ${hasRecording === r.v ? "var(--ink)" : "var(--border)"}`,
                background: hasRecording === r.v ? "var(--ink)" : "transparent",
                color: hasRecording === r.v ? "var(--canvas)" : "var(--muted)",
              }}>{r.l}</button>
            ))}
          </div>
          <select value={direction} onChange={e => { setDirection(e.target.value); setPage(1); }} style={selSt}>
            <option value="">All Directions</option>
            <option value="outbound">Outbound</option>
            <option value="inbound">Inbound</option>
          </select>
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }} style={selSt}>
            <option value="">All Statuses</option>
            <option value="connected">Connected</option>
            <option value="missed">Missed</option>
          </select>
          <button onClick={() => setShowFilters(f => !f)}
            style={{
              display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8, fontFamily: "inherit",
              border: `1px solid ${showFilters ? "var(--accent)" : "var(--border)"}`,
              background: showFilters ? "var(--accent-soft)" : "var(--card)", fontSize: 12, fontWeight: 600,
              color: showFilters ? "var(--accent)" : "var(--muted)", cursor: "pointer"
            }}>
            ⚙ Filters {(minDuration || maxDuration || minTalkTime || maxTalkTime) ? "●" : ""}
          </button>
        </div>

        {/* Advanced Filters Panel */}
        {showFilters && (
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)", background: "var(--subtle)", display: "flex", flexWrap: "wrap", gap: 16 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--faint)", marginBottom: 6, textTransform: "uppercase" }}>Duration (seconds)</div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input type="number" placeholder="Min" value={minDuration} onChange={e => { setMinDuration(e.target.value); setPage(1); }}
                  style={{ width: 80, padding: "5px 8px", borderRadius: 7, border: "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: "var(--text)" }} />
                <span style={{ color: "var(--faint)", fontSize: 12 }}>–</span>
                <input type="number" placeholder="Max" value={maxDuration} onChange={e => { setMaxDuration(e.target.value); setPage(1); }}
                  style={{ width: 80, padding: "5px 8px", borderRadius: 7, border: "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: "var(--text)" }} />
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 600, color: "var(--faint)", marginBottom: 6, textTransform: "uppercase" }}>Talk Time (seconds)</div>
              <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input type="number" placeholder="Min" value={minTalkTime} onChange={e => { setMinTalkTime(e.target.value); setPage(1); }}
                  style={{ width: 80, padding: "5px 8px", borderRadius: 7, border: "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: "var(--text)" }} />
                <span style={{ color: "var(--faint)", fontSize: 12 }}>–</span>
                <input type="number" placeholder="Max" value={maxTalkTime} onChange={e => { setMaxTalkTime(e.target.value); setPage(1); }}
                  style={{ width: 80, padding: "5px 8px", borderRadius: 7, border: "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: "var(--text)" }} />
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "flex-end" }}>
              <button onClick={() => { setMinDuration(""); setMaxDuration(""); setMinTalkTime(""); setMaxTalkTime(""); setPage(1); }}
                style={{ padding: "5px 14px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--card)", color: "var(--faint)", fontSize: 12, cursor: "pointer" }}>
                Clear Filters
              </button>
            </div>
          </div>
        )}

        {isLoading ? <Spinner /> : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                  {["Employee", "Client", "Direction", "Status", "Date & Time", "Duration", "Talk Time", "Disposition", "Recording", ...(canAudit ? ["Audit"] : [])].map(h => (
                    <th key={h} style={{ padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", textAlign: "left", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(data?.results ?? []).map(c => (
                  <tr key={c.call_id} style={{ borderBottom: "1px solid var(--border)", transition: "background 100ms" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--card-hover)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "")}>
                    <td style={{ padding: "11px 16px", fontWeight: 700, color: "var(--ink)", whiteSpace: "nowrap" }}>{c.agent_name ?? "—"}</td>
                    <td style={{ padding: "11px 16px", color: "var(--muted)", fontFamily: "'JetBrains Mono',monospace", fontSize: 12 }}>
                      {/* {canViewPhone ? (c.client_number ?? "—") : maskPhone(c.client_number)} */}
                      {c.client_number ? maskPhone(c.client_number) : "—"}
                    </td>
                    <td style={{ padding: "11px 16px" }}><Badge text={c.direction} /></td>
                    <td style={{ padding: "11px 16px" }}><Badge text={c.status} /></td>
                    <td style={{ padding: "11px 16px", color: "var(--muted)", fontSize: 12, whiteSpace: "nowrap" }}>{formatDate(c.start_time)}</td>
                    <td style={{ padding: "11px 16px", color: "var(--ink-mid)" }}>{formatDuration(c.call_duration)}</td>
                    <td style={{ padding: "11px 16px", color: "var(--ink-mid)" }}>{formatDuration(c.talk_time)}</td>
                    <td style={{ padding: "11px 16px", color: "var(--faint)", fontSize: 12 }}>{c.disposition ?? "—"}</td>
                    <td style={{ padding: "11px 16px" }}>
                      {c.recording_url ? (
                        <a href={c.recording_url} target="_blank" rel="noopener noreferrer"
                          style={{
                            display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 600,
                            color: "var(--accent)", textDecoration: "none", padding: "3px 8px",
                            borderRadius: 6, border: "1px solid var(--accent)", background: "var(--accent-soft)"
                          }}>
                          ▶ Play
                        </a>
                      ) : <span style={{ color: "var(--faint)", fontSize: 11 }}>—</span>}
                    </td>
                    <td style={{ padding: "11px 16px" }}>
                      {c.status === "connected" && canAudit && (
                        <button onClick={() => setAuditCall(c)}
                          style={{ padding: "3px 10px", borderRadius: 6, border: "none", background: allAuditedIds.has(c.call_id) ? "#12B76A" : "var(--accent)", color: "white", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                          {allAuditedIds.has(c.call_id) ? "✅ Audited" : "🎯 Audit"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {!data?.results?.length && (
                  <tr><td colSpan={9} style={{ padding: 52, textAlign: "center", color: "var(--faint)" }}>No records found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ padding: "12px 16px", borderTop: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 12.5, color: "var(--faint)" }}>Page {page} of {totalPages} · {formatNumber(data?.total ?? 0)} records</span>
          <div style={{ display: "flex", gap: 4 }}>
            {[{ dir: -1, Icon: ChevronLeft, dis: page === 1 }, { dir: 1, Icon: ChevronRight, dis: page === totalPages }].map(btn => (
              <button key={btn.dir}
                onClick={() => setPage(p => Math.max(1, Math.min(totalPages, p + btn.dir)))}
                disabled={btn.dis}
                style={{ padding: "5px 9px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--card)", color: "var(--muted)", cursor: btn.dis ? "not-allowed" : "pointer", opacity: btn.dis ? 0.35 : 1, display: "flex", alignItems: "center", transition: "all 110ms" }}>
                <btn.Icon size={14} />
              </button>
            ))}
          </div>
        </div>
      </div>
      {auditCall && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", justifyContent: "flex-end" }}>
          <div style={{ width: "min(600px, 100vw)", background: "var(--bg)", height: "100%", overflowY: "auto", boxShadow: "-4px 0 24px rgba(0,0,0,0.15)" }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, background: "var(--bg)", zIndex: 1 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>🎯 Quality Audit</span>
              <button onClick={() => setAuditCall(null)} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "var(--faint)" }}>✕</button>
            </div>
            <div style={{ padding: "20px 24px" }}>
              <AuditForm
                callInfo={{
                  call_id: auditCall.call_id,
                  client_number: auditCall.client_number,
                  call_duration: auditCall.call_duration,
                  recording_url: auditCall.recording_url,
                  agent_name: auditCall.agent_name,
                  date: auditCall.start_time?.split("T")[0],
                }}
                onClose={() => setAuditCall(null)}
                onSuccess={() => { setAuditedCallIds(prev => new Set(prev).add(auditCall.call_id)); setTimeout(() => setAuditCall(null), 2000); }}
              />
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
