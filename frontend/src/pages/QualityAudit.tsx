import { useState } from "react";
import * as XLSX from "xlsx";
import Layout from "../components/Layout";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { get as apiGet, post as apiPost, del as apiDel } from "../api/client";
import AuditForm from "../components/AuditForm";
import { useDateRange } from "../lib/useDateRange";
import { useAuth } from "../lib/auth";

const get = (url: string, params?: any) => apiGet<any>(url, params);
const post = (url: string, body: any) => apiPost<any>(url, body);

function ScoreBadge({ pct, ztFailed }: { pct: number; ztFailed: boolean }) {
  const color = ztFailed ? "#EF4444" : pct >= 80 ? "#12B76A" : pct >= 60 ? "#F79009" : "#EF4444";
  const label = ztFailed ? "ZT Fatal" : pct >= 80 ? "Excellent" : pct >= 60 ? "Good" : "Needs Work";
  return (
    <span style={{ background: color + "20", color, border: `1px solid ${color}40`, borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>
      {ztFailed ? "⚠️ " : ""}{label} {ztFailed ? "" : `${pct}%`}
    </span>
  );
}



function exportAuditXLSX(submissions: any[], fromDate: string, toDate: string) {
  const headers = [
    "Date", "Agent", "Agent Email", "TL Email", "Client Number", "Auditor",
    "Priority", "Duration(s)", "Audio Link",
    "Greeting", "Branding", "Engaging", "Etiquettes", "Probing", "Rephrasing",
    "Accreditations", "Guidance", "Examination", "Assignment", "Objection",
    "Placements", "Registration", "Referrals", "FollowUp", "Urgency", "Closure",
    "CTQ Disposition", "CTQ Fee Structure", "CTQ Wrong Assurance", "CTQ Wrong Info",
    "ZT Rude TOV", "ZT Fake Admission",
    "Total Score", "Max Score", "Percentage", "ZT Failed", "Feedback"
  ];

  const rows = submissions.map((s: any) => {
    const sc = typeof s.scores === "string" ? JSON.parse(s.scores) : (s.scores || {});
    const ctq = typeof s.ctq_results === "string" ? JSON.parse(s.ctq_results) : (s.ctq_results || {});
    const zt = typeof s.zt_results === "string" ? JSON.parse(s.zt_results) : (s.zt_results || {});
    return [
      s.audit_date, s.agent_name, s.agent_email, s.tl_email,
      s.client_number, s.auditor_name, s.sales_priority, s.call_duration, s.audio_link,
      sc.greeting??0, sc.branding??0, sc.engaging??0, sc.etiquettes??0, sc.probing??0, sc.rephrasing??0,
      sc.accreditations??0, sc.guidance??0, sc.examination??0, sc.assignment??0, sc.objection??0,
      sc.placements??0, sc.registration??0, sc.referrals??0, sc.followup??0, sc.urgency??0, sc.closure??0,
      ctq.disposition??"", ctq.fee_structure??"", ctq.wrong_assurance??"", ctq.wrong_info??"",
      zt.rude_tov??"", zt.fake_admission??"",
      s.total_score, s.max_score, s.percentage + "%", s.zt_failed ? "Yes" : "No", s.feedback_text
    ];
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  XLSX.utils.book_append_sheet(wb, ws, "Audit Submissions");
  XLSX.writeFile(wb, `audit_submissions_${fromDate}_to_${toDate}.xlsx`);
}

export default function QualityAudit() {
  const { dates, preset, applyPreset, fromDate, toDate, setFromDate, setToDate } = useDateRange("today");
  const [showForm, setShowForm] = useState(false);
  const [activeTab, setActiveTab] = useState<"submissions"|"agent-report">("submissions");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editId, setEditId] = useState<number | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);
  const [agentFilter, setAgentFilter] = useState("");
  const [page, setPage] = useState(1);

  const qc = useQueryClient();
  const { data: perms } = useQuery({
    queryKey: ["audit-perms"],
    queryFn: () => apiGet<any>("/users/permissions"),
  });
  const canDelete = perms?.quality_audit?.edit ?? false;

  const { data: agentTrend } = useQuery({
    queryKey: ["audit-agent-trend", expandedAgent, dates],
    queryFn: () => apiGet<any>("/audit/agent-trend", { agent_name: expandedAgent, ...dates } as any),
    enabled: !!expandedAgent,
  });

  const { data: agentReport } = useQuery({
    queryKey: ["audit-agent-report", dates],
    queryFn: () => apiGet<any>("/audit/agent-report", dates as any),
  });

  const { data: summary } = useQuery({
    queryKey: ["audit-summary", dates],
    queryFn: () => get("/audit/summary", dates),
  });

  const { data: submissions, isLoading } = useQuery({
    queryKey: ["audit-submissions", dates, agentFilter, page],
    queryFn: () => get("/audit/submissions", { ...dates, ...(agentFilter ? { agent_name: agentFilter } : {}), page, limit: 50 } as any),
  });

  const handleDelete = async (id: number) => {
    try {
      await apiDel(`/audit/submissions/${id}`);
      qc.invalidateQueries({ queryKey: ["audit-submissions"] });
      qc.invalidateQueries({ queryKey: ["audit-summary"] });
      setDeleteId(null);
    } catch (e) {
      alert("Failed to delete audit");
      setDeleteId(null);
    }
  };

  const { data: detail } = useQuery({
    queryKey: ["audit-detail", selectedId],
    queryFn: () => get(`/audit/submissions/${selectedId}`),
    enabled: !!selectedId,
  });

  const selSt: any = { padding: "7px 12px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "var(--card)", color: "var(--muted)", fontFamily: "inherit", cursor: "pointer", outline: "none" };
  const PRESETS = ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "last_7", "last_30"];

  return (
    <Layout>
    <div style={{ padding: "28px 32px", maxWidth: 1200, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--ink)", margin: 0 }}>🎯 Quality Audit</h1>
          <p style={{ fontSize: 13, color: "var(--faint)", margin: "4px 0 0" }}>Call quality evaluation & analysis</p>
        </div>
        <button onClick={() => setShowForm(true)}
          style={{ padding: "9px 20px", borderRadius: 9, border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>
          + New Audit
        </button>
      </div>

      {/* Date filters */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: 10, padding: 3 }}>
          {PRESETS.map(p => (
            <button key={p} onClick={() => applyPreset(p as any)}
              style={{ padding: "5px 10px", borderRadius: 7, border: "none", fontSize: 11.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
                background: preset === p ? "var(--accent)" : "transparent", color: preset === p ? "white" : "var(--muted)" }}>
              {p.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())}
            </button>
          ))}
        </div>
        <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} style={selSt} />
        <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} style={selSt} />
        <input type="text" placeholder="Search agent..." value={agentFilter} onChange={e => { setAgentFilter(e.target.value); setPage(1); }}
          style={{ ...selSt, minWidth: 160 }} />
      </div>

      {/* Summary Cards */}
      {summary && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14, marginBottom: 24 }}>
          {[
            { label: "Total Audits",      value: summary.total_audits ?? 0,        cls: "accent-card-blue",   icon: "📋" },
            { label: "Avg Score",         value: `${summary.avg_score ?? 0}%`,     cls: "accent-card-green",  icon: "⭐" },
            { label: "Excellent (≥80%)",  value: summary.excellent ?? 0,           cls: "accent-card-purple", icon: "🏆" },
            { label: "Good (60–79%)",     value: summary.good ?? 0,                cls: "accent-card-amber",  icon: "👍" },
            { label: "Needs Work (<60%)", value: summary.needs_improvement ?? 0,   cls: "accent-card-pink",   icon: "📈" },
            { label: "ZT Failures",       value: summary.zt_failures ?? 0,         cls: "accent-card-red",    icon: "🚨" },
          ].map(c => (
            <div key={c.label} className={`accent-card ${c.cls} cm-lift`}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.65)", margin: "0 0 12px" }}>{c.icon} {c.label}</p>
              <p style={{ fontSize: 28, fontWeight: 800, color: "white", letterSpacing: "-0.5px", margin: 0 }}>{c.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3, marginBottom: 20, width: "fit-content" }}>
        {[{ v: "submissions", l: "📋 Submissions" }, { v: "agent-report", l: "👤 Agent Report" }].map(t => (
          <button key={t.v} onClick={() => setActiveTab(t.v as any)}
            style={{ padding: "6px 16px", borderRadius: "var(--r-sm)", border: "none", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
              background: activeTab === t.v ? "var(--card)" : "transparent",
              color: activeTab === t.v ? "var(--accent)" : "var(--muted)",
              boxShadow: activeTab === t.v ? "var(--shadow-sm)" : "none" }}>
            {t.l}
          </button>
        ))}
      </div>

      {/* Agent Report Tab */}
      {activeTab === "agent-report" && (
        <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>Agent-wise Audit Report</span>
            <span style={{ fontSize: 12, color: "var(--faint)" }}>{(agentReport ?? []).length} agents</span>
          </div>
          {(agentReport ?? []).length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "var(--faint)" }}>No audit data for this period</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "var(--subtle)", borderBottom: "1px solid var(--border)" }}>
                  {["#", "Agent", "Audits", "Avg Score", "Min", "Max", "Excellent", "Good", "Needs Work", "ZT Fails", "Last Audit"].map(h => (
                    <th key={h} style={{ padding: "10px 14px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(agentReport ?? []).map((a: any, i: number) => {
                  const scoreColor = a.zt_failures > 0 ? "#EF4444" : a.avg_score >= 80 ? "#12B76A" : a.avg_score >= 60 ? "#F79009" : "#EF4444";
                  return (
                    <>
                      <tr key={a.agent_name} style={{ borderBottom: expandedAgent === a.agent_name ? "none" : "1px solid var(--border)", cursor: "pointer", background: expandedAgent === a.agent_name ? "var(--subtle)" : "" }}
                      onClick={() => setExpandedAgent(expandedAgent === a.agent_name ? null : a.agent_name)}
                      onMouseEnter={e => (e.currentTarget.style.background = "var(--subtle)")}
                      onMouseLeave={e => (e.currentTarget.style.background = expandedAgent === a.agent_name ? "var(--subtle)" : "")}>
                      <td style={{ padding: "10px 14px", color: "var(--faint)", fontSize: 12 }}>{expandedAgent === a.agent_name ? "▼" : "▶"} {i + 1}</td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: "var(--ink)" }}>{a.agent_name || "—"}</td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{a.total_audits}</td>
                      <td style={{ padding: "10px 14px" }}>
                        <span style={{ fontWeight: 800, fontSize: 14, color: scoreColor }}>{a.avg_score ?? 0}%</span>
                        <div style={{ height: 3, background: "var(--border)", borderRadius: 2, marginTop: 4, width: 60 }}>
                          <div style={{ height: "100%", width: `${Math.min(a.avg_score ?? 0, 100)}%`, background: scoreColor, borderRadius: 2 }} />
                        </div>
                      </td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)", fontSize: 12 }}>{a.min_score ?? 0}%</td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)", fontSize: 12 }}>{a.max_score ?? 0}%</td>
                      <td style={{ padding: "10px 14px" }}>
                        <span style={{ background: "#F0FDF4", color: "#12B76A", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>{a.excellent}</span>
                      </td>
                      <td style={{ padding: "10px 14px" }}>
                        <span style={{ background: "#FFFBEB", color: "#F79009", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>{a.good}</span>
                      </td>
                      <td style={{ padding: "10px 14px" }}>
                        <span style={{ background: "#FEF2F2", color: "#EF4444", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>{a.needs_improvement}</span>
                      </td>
                      <td style={{ padding: "10px 14px" }}>
                        {a.zt_failures > 0
                          ? <span style={{ background: "#FEF2F2", color: "#EF4444", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>⚠️ {a.zt_failures}</span>
                          : <span style={{ color: "var(--faint)", fontSize: 12 }}>—</span>
                        }
                      </td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)", fontSize: 12 }}>{a.last_audit || "—"}</td>
                    </tr>
                    {expandedAgent === a.agent_name && (
                      <tr key={"trend-" + a.agent_name} style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                        <td colSpan={11} style={{ padding: "16px 20px" }}>
                          <div style={{ fontWeight: 700, fontSize: 13, color: "var(--ink)", marginBottom: 12 }}>📈 Score Trend — {a.agent_name}</div>
                          {(agentTrend as any[] ?? []).length === 0 ? (
                            <div style={{ color: "var(--faint)", fontSize: 13 }}>No trend data available for selected period</div>
                          ) : (
                            <div style={{ display: "flex", gap: 8, alignItems: "flex-end", height: 100, background: "var(--card)", borderRadius: 8, padding: "12px 16px", overflowX: "auto" }}>
                              {(agentTrend as any[]).map((t: any, idx: number) => {
                                const bc = t.zt_failures > 0 ? "#EF4444" : t.avg_score >= 80 ? "#12B76A" : t.avg_score >= 60 ? "#F79009" : "#EF4444";
                                return (
                                  <div key={idx} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 48, flex: 1 }}>
                                    <div style={{ fontSize: 10, fontWeight: 700, color: bc }}>{t.avg_score}%</div>
                                    <div style={{ width: "70%", background: bc, borderRadius: "3px 3px 0 0", height: String(Math.max(4, (t.avg_score / 100) * 56)) + "px" }} />
                                    <div style={{ fontSize: 9, color: "var(--faint)", whiteSpace: "nowrap" }}>{String(t.audit_date).slice(5)}</div>
                                    <div style={{ fontSize: 9, color: "var(--faint)" }}>{t.total_audits} audit{t.total_audits !== 1 ? "s" : ""}</div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === "submissions" && <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>Audit Submissions</span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "var(--faint)" }}>{submissions?.total ?? 0} total</span>
            {(submissions?.results ?? []).length > 0 && (
              <button onClick={() => exportAuditXLSX(submissions?.results ?? [], dates.from_date, dates.to_date)}
                style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--card)", color: "var(--muted)", fontSize: 12, cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
                ⬇ Export
              </button>
            )}
          </div>
        </div>
        {isLoading ? (
          <div style={{ padding: 40, textAlign: "center", color: "var(--faint)" }}>Loading...</div>
        ) : (submissions?.results ?? []).length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", color: "var(--faint)" }}>No audits found for this period</div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ background: "var(--subtle)", borderBottom: "1px solid var(--border)" }}>
                {["Date", "Agent", "Client", "Auditor", "Priority", "Duration", "Score", "Status", ""].map(h => (
                  <th key={h} style={{ padding: "10px 14px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(submissions?.results ?? []).map((s: any) => (
                <tr key={s.id} style={{ borderBottom: "1px solid var(--border)" }}
                  onMouseEnter={e => (e.currentTarget.style.background = "var(--subtle)")}
                  onMouseLeave={e => (e.currentTarget.style.background = "")}>
                  <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{s.audit_date}</td>
                  <td style={{ padding: "10px 14px", fontWeight: 600, color: "var(--ink)" }}>{s.agent_name || "—"}</td>
                  <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{s.client_number || "—"}</td>
                  <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{s.auditor_name || "—"}</td>
                  <td style={{ padding: "10px 14px" }}>
                    {s.sales_priority && <span style={{ background: s.sales_priority === "Hot" ? "#FEF2F2" : s.sales_priority === "Warm" ? "#FFFBEB" : "#EFF6FF", color: s.sales_priority === "Hot" ? "#EF4444" : s.sales_priority === "Warm" ? "#F79009" : "#2563EB", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>{s.sales_priority}</span>}
                  </td>
                  <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{s.call_duration ? `${Math.round(s.call_duration / 60)}m` : "—"}</td>
                  <td style={{ padding: "10px 14px", fontWeight: 700, color: s.zt_failed ? "#EF4444" : s.percentage >= 80 ? "#12B76A" : s.percentage >= 60 ? "#F79009" : "#EF4444" }}>
                    {s.zt_failed ? "0% (ZT)" : `${s.percentage}%`}
                  </td>
                  <td style={{ padding: "10px 14px" }}><ScoreBadge pct={s.percentage} ztFailed={s.zt_failed} /></td>
                  <td style={{ padding: "10px 14px" }}>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button onClick={() => setSelectedId(s.id)}
                        style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid var(--border)", background: "transparent", color: "var(--muted)", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>
                        View
                      </button>
                      {canDelete && (
                        <button onClick={() => setEditId(s.id)}
                          style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid var(--accent)", background: "var(--accent-soft)", color: "var(--accent)", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>
                          ✏️ Edit
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => setDeleteId(s.id)}
                          style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid #FECACA", background: "#FEF2F2", color: "#EF4444", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>
                          🗑
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {/* Pagination */}
        {(submissions?.total ?? 0) > 50 && (
          <div style={{ padding: "12px 20px", borderTop: "1px solid var(--border)", display: "flex", gap: 8, justifyContent: "center" }}>
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              style={{ padding: "5px 14px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--card)", color: "var(--muted)", cursor: "pointer", fontFamily: "inherit" }}>← Prev</button>
            <span style={{ padding: "5px 12px", fontSize: 13, color: "var(--faint)" }}>Page {page}</span>
            <button onClick={() => setPage(p => p + 1)} disabled={(page * 50) >= (submissions?.total ?? 0)}
              style={{ padding: "5px 14px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--card)", color: "var(--muted)", cursor: "pointer", fontFamily: "inherit" }}>Next →</button>
          </div>
        )}
      </div>}

      {/* Edit Audit Modal */}
      {editId && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", justifyContent: "flex-end" }}>
          <div style={{ width: "min(600px, 100vw)", background: "var(--bg)", height: "100%", overflowY: "auto", boxShadow: "-4px 0 24px rgba(0,0,0,0.15)" }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, background: "var(--bg)", zIndex: 1 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>✏️ Edit Audit #{editId}</span>
              <button onClick={() => setEditId(null)} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "var(--faint)" }}>✕</button>
            </div>
            <div style={{ padding: "20px 24px" }}>
              <AuditForm
                editId={editId}
                onClose={() => setEditId(null)}
                onSuccess={() => { qc.invalidateQueries({ queryKey: ["audit-submissions"] }); qc.invalidateQueries({ queryKey: ["audit-summary"] }); setTimeout(() => setEditId(null), 1500); }}
              />
            </div>
          </div>
        </div>
      )}

      {/* New Audit Modal */}
      {showForm && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", justifyContent: "flex-end" }}>
          <div style={{ width: "min(600px, 100vw)", background: "var(--bg)", height: "100%", overflowY: "auto", boxShadow: "-4px 0 24px rgba(0,0,0,0.15)" }}>
            <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, background: "var(--bg)", zIndex: 1 }}>
              <span style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>🎯 New Quality Audit</span>
              <button onClick={() => setShowForm(false)} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "var(--faint)" }}>✕</button>
            </div>
            <div style={{ padding: "20px 24px" }}>
              <AuditForm onClose={() => setShowForm(false)} onSuccess={() => setTimeout(() => setShowForm(false), 2000)} />
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {selectedId && detail && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: "min(560px, 95vw)", background: "var(--bg)", borderRadius: 16, boxShadow: "0 20px 60px rgba(0,0,0,0.3)", maxHeight: "85vh", overflowY: "auto" }}>
            <div style={{ padding: "18px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>Audit #{detail.id}</span>
              <button onClick={() => setSelectedId(null)} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "var(--faint)" }}>✕</button>
            </div>
            <div style={{ padding: "20px 24px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 20 }}>
                {[
                  ["Agent", detail.agent_name], ["Auditor", detail.auditor_name],
                  ["Date", detail.audit_date], ["Priority", detail.sales_priority],
                  ["Client", detail.client_number], ["Duration", detail.call_duration ? `${Math.round(detail.call_duration/60)}m` : "—"],
                ].map(([l, v]) => (
                  <div key={l as string}>
                    <div style={{ fontSize: 10, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", marginBottom: 3 }}>{l}</div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{v || "—"}</div>
                  </div>
                ))}
              </div>
              <div style={{ textAlign: "center", padding: "16px", background: (detail.zt_failed ? "#EF4444" : detail.percentage >= 80 ? "#12B76A" : detail.percentage >= 60 ? "#F79009" : "#EF4444") + "15", borderRadius: 12, marginBottom: 20 }}>
                <div style={{ fontSize: 36, fontWeight: 800, color: detail.zt_failed ? "#EF4444" : detail.percentage >= 80 ? "#12B76A" : detail.percentage >= 60 ? "#F79009" : "#EF4444" }}>
                  {detail.zt_failed ? "0% (ZT Fatal)" : `${detail.percentage}%`}
                </div>
                <div style={{ fontSize: 13, color: "var(--faint)" }}>{detail.total_score} / {detail.max_score} points</div>
              </div>
              {detail.feedback_text && (
                <div style={{ background: "var(--subtle)", borderRadius: 10, padding: "14px 16px" }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", marginBottom: 8 }}>📝 Feedback</div>
                  <div style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.6 }}>{detail.feedback_text}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {deleteId !== null && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "var(--card)", borderRadius: 16, padding: "28px 32px", maxWidth: 380, width: "90%", boxShadow: "0 20px 60px rgba(0,0,0,0.3)", textAlign: "center" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🗑️</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", marginBottom: 8 }}>Delete Audit Record?</div>
            <div style={{ fontSize: 13, color: "var(--faint)", marginBottom: 24, lineHeight: 1.6 }}>This action cannot be undone. The audit record will be permanently deleted.</div>
            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button onClick={() => setDeleteId(null)}
                style={{ padding: "10px 24px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", cursor: "pointer", fontWeight: 600 }}>
                Cancel
              </button>
              <button onClick={() => { if (deleteId !== null) handleDelete(deleteId); }}
                style={{ padding: "10px 24px", borderRadius: 8, border: "none", background: "#EF4444", color: "white", fontFamily: "inherit", cursor: "pointer", fontWeight: 700 }}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
    </Layout>
  );
}
