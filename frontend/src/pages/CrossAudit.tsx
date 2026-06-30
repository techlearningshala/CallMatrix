import { useState, useEffect } from "react";
import Layout from "../components/Layout";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { get as apiGet, post as apiPost, put as apiPut, del as apiDel } from "../api/client";
import { useDateRange } from "../lib/useDateRange";

const SCORED_LABELS: Record<string, string> = {
  greeting: "Greeting & Self Introduction", branding: "Branding",
  engaging: "Kept the call engaging", etiquettes: "Call etiquettes & Pace",
  probing: "Probing + Profiling", rephrasing: "Rephrasing if Required",
  accreditations: "Accreditations & Ranking", guidance: "Guidance on Program",
  examination: "Examination Pattern", assignment: "Assignment Assistance",
  objection: "Objection Handling", placements: "Placements",
  registration: "Registration Process", referrals: "Referrals",
  followup: "Follow-Up / Call Back", urgency: "Urgency Creation", closure: "Closure with Code Words"
};
const MAX_MAP: Record<string, number> = {
  greeting: 2, branding: 2, engaging: 5, etiquettes: 5, probing: 15, rephrasing: 2,
  accreditations: 10, guidance: 10, examination: 7, assignment: 2, objection: 10,
  placements: 3, registration: 7, referrals: 7, followup: 3, urgency: 5, closure: 5
};
const CTQ_LABELS: Record<string, string> = {
  disposition: "Marked incorrect dispositions", fee_structure: "Fee Structure not pitched",
  wrong_assurance: "Wrong Assurance Provided", wrong_info: "Wrong information provided"
};
const ZT_LABELS: Record<string, string> = {
  rude_tov: "Rude TOV", fake_admission: "Fake/Unethical admissions"
};

function ReviewPanel({ originalId, editId, onClose, onSuccess }: { originalId: number; editId?: number; onClose: () => void; onSuccess: () => void }) {
  const { data: original } = useQuery({
    queryKey: ["cross-audit-detail", originalId],
    queryFn: () => apiGet<any>(`/audit/cross-audit/${originalId}/detail`),
  });
  const { data: editData } = useQuery({
    queryKey: ["cross-audit-edit-detail", editId],
    queryFn: () => apiGet<any>(`/audit/cross-audit/${editId}/edit-detail`),
    enabled: !!editId,
  });
  const [crossScores, setCrossScores] = useState<Record<string, number>>({});
  const [crossCtq, setCrossCtq] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    Object.keys(CTQ_LABELS).forEach(id => { init[id] = "pass"; });
    return init;
  });
  const [crossZt, setCrossZt] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    Object.keys(ZT_LABELS).forEach(id => { init[id] = "pass"; });
    return init;
  });
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);

  const origScores = original ? (typeof original.scores === "string" ? JSON.parse(original.scores) : original.scores) : {};
  const origCtq = original ? (typeof original.ctq_results === "string" ? JSON.parse(original.ctq_results) : original.ctq_results) : {};
  const origZt = original ? (typeof original.zt_results === "string" ? JSON.parse(original.zt_results) : original.zt_results) : {};

  useEffect(() => {
    if (editData) {
      const sc = typeof editData.cross_scores === "string" ? JSON.parse(editData.cross_scores) : editData.cross_scores;
      const ctq = typeof editData.cross_ctq_results === "string" ? JSON.parse(editData.cross_ctq_results) : editData.cross_ctq_results;
      const zt = typeof editData.cross_zt_results === "string" ? JSON.parse(editData.cross_zt_results) : editData.cross_zt_results;
      setCrossScores(sc || {});
      setCrossCtq(ctq || {});
      setCrossZt(zt || {});
      setRemarks(editData.remarks || "");
    }
  }, [editData]);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const payload = { original_audit_id: originalId, cross_scores: crossScores, cross_ctq_results: crossCtq, cross_zt_results: crossZt, remarks };
      const res = editId
        ? await apiPut(`/audit/cross-audit/${editId}`, payload)
        : await apiPost("/audit/cross-audit/submit", payload);
      setResult(res);
      onSuccess();
    } catch { alert("Failed to submit cross-audit"); }
    finally { setSubmitting(false); }
  };

  if (!original) return <div style={{ padding: 40, textAlign: "center", color: "var(--faint)" }}>Loading...</div>;

  if (result) return (
    <div style={{ textAlign: "center", padding: 40 }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>✅</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", marginBottom: 8 }}>Cross-Audit Submitted</div>
      <div style={{ fontSize: 14, color: "var(--faint)", marginBottom: 4 }}>Cross Score: {result.cross_percentage}%</div>
      <div style={{ fontSize: 14, fontWeight: 700, color: result.overall_deviation > 20 ? "#EF4444" : result.overall_deviation > 10 ? "#F79009" : "#12B76A" }}>
        Deviation: {result.overall_deviation}%
      </div>
      <button onClick={onClose} style={{ marginTop: 20, padding: "10px 24px", borderRadius: 8, border: "none", background: "var(--accent)", color: "white", fontFamily: "inherit", cursor: "pointer", fontWeight: 600 }}>Close</button>
    </div>
  );

  const cardSt: any = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, padding: "16px 20px", marginBottom: 14 };

  return (
    <div>
      <div style={{ ...cardSt, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <div><div style={{ fontSize: 10, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase" }}>Agent</div><div style={{ fontWeight: 700 }}>{original.agent_name}</div></div>
        <div><div style={{ fontSize: 10, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase" }}>Original Auditor</div><div style={{ fontWeight: 700 }}>{original.auditor_name}</div></div>
        <div><div style={{ fontSize: 10, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase" }}>Original Score</div><div style={{ fontWeight: 800, fontSize: 18, color: original.percentage >= 80 ? "#12B76A" : original.percentage >= 60 ? "#F79009" : "#EF4444" }}>{original.zt_failed ? "0% (ZT)" : `${original.percentage}%`}</div></div>
        <div><div style={{ fontSize: 10, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase" }}>Audio</div>{original.audio_link ? <a href={original.audio_link} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)" }}>▶ Play</a> : "—"}</div>
      </div>

      <div style={cardSt}>
        <p style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)", margin: "0 0 14px" }}>⭐ Scored Parameters (Side-by-Side)</p>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 8, fontSize: 11, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", marginBottom: 8 }}>
          <div>Parameter</div><div style={{ textAlign: "center" }}>Original</div><div style={{ textAlign: "center" }}>Your Score</div>
        </div>
        {Object.entries(SCORED_LABELS).map(([id, label]) => {
          const max = MAX_MAP[id];
          const origVal = origScores[id] ?? 0;
          const crossVal = crossScores[id] ?? 0;
          const diff = Math.abs(origVal - crossVal);
          return (
            <div key={id} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr", gap: 8, alignItems: "center", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
              <div style={{ fontSize: 13 }}>{label} <span style={{ color: "var(--faint)", fontSize: 11 }}>(max {max})</span></div>
              <div style={{ textAlign: "center", fontWeight: 700, color: origVal === max ? "#12B76A" : origVal === 0 ? "#EF4444" : "#F79009" }}>{origVal}/{max}</div>
              <div style={{ display: "flex", gap: 4, justifyContent: "center" }}>
                <button onClick={() => setCrossScores(s => ({ ...s, [id]: 0 }))} style={{ padding: "4px 10px", borderRadius: 6, border: `1.5px solid ${crossVal === 0 ? "#EF4444" : "var(--border)"}`, background: crossVal === 0 ? "#FEF2F2" : "transparent", color: crossVal === 0 ? "#EF4444" : "var(--muted)", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>0</button>
                <button onClick={() => setCrossScores(s => ({ ...s, [id]: max }))} style={{ padding: "4px 10px", borderRadius: 6, border: `1.5px solid ${crossVal === max ? "#12B76A" : "var(--border)"}`, background: crossVal === max ? "#F0FDF4" : "transparent", color: crossVal === max ? "#12B76A" : "var(--muted)", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>{max}</button>
                {diff > 0 && <span style={{ fontSize: 9, color: "#EF4444", alignSelf: "center", marginLeft: 4 }}>⚠ Δ{diff}</span>}
              </div>
            </div>
          );
        })}
      </div>

      <div style={cardSt}>
        <p style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)", margin: "0 0 14px" }}>⚠️ Critical to Quality (CTQ)</p>
        {Object.entries(CTQ_LABELS).map(([id, label]) => {
          const origVal = origCtq[id] ?? "pass";
          const crossVal = crossCtq[id] ?? "";
          const mismatch = crossVal && crossVal !== origVal;
          return (
            <div key={id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
              <div style={{ fontSize: 13, flex: 1 }}>{label}</div>
              <div style={{ fontSize: 11, fontWeight: 700, marginRight: 12, color: origVal === "pass" ? "#12B76A" : "#EF4444" }}>Original: {origVal === "pass" ? "Pass" : "Fail"}</div>
              <select value={crossVal} onChange={e => setCrossCtq(c => ({ ...c, [id]: e.target.value }))}
                style={{ padding: "5px 10px", borderRadius: 6, border: mismatch ? "1.5px solid #EF4444" : "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: crossVal === "fail" ? "#EF4444" : crossVal === "pass" ? "#12B76A" : "var(--muted)" }}>
                <option value="">— Select —</option>
                <option value="pass">✅ Pass</option>
                <option value="fail">❌ Fail</option>
              </select>
            </div>
          );
        })}
      </div>

      <div style={{ ...cardSt, border: "1px solid #FCA5A5", background: "#FEF2F2" }}>
        <p style={{ fontSize: 14, fontWeight: 800, color: "#EF4444", margin: "0 0 14px" }}>🚨 Zero Tolerance Fatals</p>
        {Object.entries(ZT_LABELS).map(([id, label]) => {
          const origVal = origZt[id] ?? "pass";
          const crossVal = crossZt[id] ?? "";
          const mismatch = crossVal && crossVal !== origVal;
          return (
            <div key={id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 0" }}>
              <div style={{ fontSize: 13, flex: 1 }}>{label}</div>
              <div style={{ fontSize: 11, fontWeight: 700, marginRight: 12, color: origVal === "pass" ? "#12B76A" : "#EF4444" }}>Original: {origVal === "pass" ? "Pass" : "Fail"}</div>
              <select value={crossVal} onChange={e => setCrossZt(c => ({ ...c, [id]: e.target.value }))}
                style={{ padding: "5px 10px", borderRadius: 6, border: mismatch ? "1.5px solid #EF4444" : "1px solid var(--border)", fontSize: 12, background: "white", color: crossVal === "fail" ? "#EF4444" : crossVal === "pass" ? "#12B76A" : "var(--muted)" }}>
                <option value="">— Select —</option>
                <option value="pass">✅ Pass</option>
                <option value="fail">❌ Fail</option>
              </select>
            </div>
          );
        })}
      </div>

      <div style={cardSt}>
        <p style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)", margin: "0 0 14px" }}>📝 Remarks</p>
        <textarea value={remarks} onChange={e => setRemarks(e.target.value)} rows={3}
          placeholder="Notes on deviation, coaching points for the original auditor..."
          style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", resize: "vertical", boxSizing: "border-box" }} />
      </div>

      <button onClick={handleSubmit} disabled={submitting}
        style={{ width: "100%", padding: "13px", borderRadius: 10, border: "none", background: "var(--accent)", color: "white", fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: submitting ? "not-allowed" : "pointer", opacity: submitting ? 0.7 : 1 }}>
        {submitting ? "Submitting..." : "Submit Cross-Audit Review"}
      </button>
    </div>
  );
}

export default function CrossAudit() {
  const { dates, preset, applyPreset, fromDate, toDate, setFromDate, setToDate } = useDateRange("30d");
  const [tab, setTab] = useState<"pending" | "my-reviews" | "deviation">("pending");
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [editingCross, setEditingCross] = useState<{ id: number; originalId: number } | null>(null);
  const [deleteCrossId, setDeleteCrossId] = useState<number | null>(null);
  const [agentFilter, setAgentFilter] = useState("");
  const qc = useQueryClient();

  const { data: pending } = useQuery({
    queryKey: ["cross-audit-pending", dates, agentFilter],
    queryFn: () => apiGet<any[]>("/audit/cross-audit/pending", { ...dates, ...(agentFilter ? { agent_name: agentFilter } : {}) } as any),
  });
  const { data: myReviews } = useQuery({
    queryKey: ["cross-audit-my-reviews"],
    queryFn: () => apiGet<any[]>("/audit/cross-audit/my-reviews"),
  });
  const { data: deviationReport } = useQuery({
    queryKey: ["cross-audit-deviation", dates],
    queryFn: () => apiGet<any[]>("/audit/cross-audit/deviation-report", dates as any),
  });

  const handleDeleteCross = async (id: number) => {
    try {
      await apiDel(`/audit/cross-audit/${id}`);
      qc.invalidateQueries({ queryKey: ["cross-audit-my-reviews"] });
      qc.invalidateQueries({ queryKey: ["cross-audit-pending"] });
      qc.invalidateQueries({ queryKey: ["cross-audit-deviation"] });
      setDeleteCrossId(null);
    } catch { alert("Failed to delete"); }
  };

  const inputSt: any = { padding: "7px 12px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit" };

  return (
    <Layout>
      <div style={{ padding: "28px 32px", maxWidth: 1200, margin: "0 auto" }}>
        <div style={{ marginBottom: 24 }}>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "var(--ink)", margin: 0 }}>🔍 Cross Audit</h1>
          <p style={{ fontSize: 13, color: "var(--faint)", margin: "4px 0 0" }}>Quality assurance review of auditors — measure scoring consistency</p>
        </div>

        <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: 10, padding: 3 }}>
            {(["today","yesterday","7d","30d","this_month"] as const).map(p => (
              <button key={p} onClick={() => applyPreset(p as any)} style={{ padding: "5px 10px", borderRadius: 7, border: "none", fontSize: 11.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: preset === p ? "var(--accent)" : "transparent", color: preset === p ? "white" : "var(--muted)" }}>
                {p.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())}
              </button>
            ))}
          </div>
          <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} style={inputSt} />
          <input type="date" value={toDate} onChange={e => setToDate(e.target.value)} style={inputSt} />
          <input type="text" placeholder="Search agent..." value={agentFilter} onChange={e => setAgentFilter(e.target.value)} style={{ ...inputSt, minWidth: 160 }} />
        </div>

        <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: 10, padding: 3, marginBottom: 20, width: "fit-content" }}>
          {[{ v: "pending", l: "📋 Pending Review" }, { v: "my-reviews", l: "✅ My Cross-Audits" }, { v: "deviation", l: "📊 Deviation Report" }].map(t => (
            <button key={t.v} onClick={() => setTab(t.v as any)} style={{ padding: "6px 16px", borderRadius: 7, border: "none", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", background: tab === t.v ? "var(--card)" : "transparent", color: tab === t.v ? "var(--accent)" : "var(--muted)", boxShadow: tab === t.v ? "var(--shadow-sm)" : "none" }}>
              {t.l}
            </button>
          ))}
        </div>

        {tab === "pending" && (
          <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>Completed Audits Available for Review</span>
              <span style={{ fontSize: 12, color: "var(--faint)", marginLeft: 10 }}>{(pending ?? []).length} audits</span>
            </div>
            {(pending ?? []).length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: "var(--faint)" }}>No audits found for this period</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr style={{ background: "var(--subtle)", borderBottom: "1px solid var(--border)" }}>
                  {["Date","Agent","Original Auditor","Score","Priority","Cross-Audits",""].map(h => <th key={h} style={{ padding: "10px 14px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {(pending ?? []).map((a: any) => (
                    <tr key={a.id} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{a.audit_date}</td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: "var(--ink)" }}>{a.agent_name}</td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{a.auditor_name}</td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: a.zt_failed ? "#EF4444" : a.percentage >= 80 ? "#12B76A" : a.percentage >= 60 ? "#F79009" : "#EF4444" }}>{a.zt_failed ? "0% (ZT)" : `${a.percentage}%`}</td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{a.sales_priority || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>{a.cross_audit_count > 0 ? <span style={{ background: "#F0FDF4", color: "#12B76A", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>{a.cross_audit_count} done</span> : <span style={{ color: "var(--faint)", fontSize: 11 }}>None yet</span>}</td>
                      <td style={{ padding: "10px 14px" }}><button onClick={() => setReviewingId(a.id)} style={{ padding: "5px 14px", borderRadius: 7, border: "1px solid var(--accent)", background: "var(--accent-soft)", color: "var(--accent)", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>Review</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === "my-reviews" && (
          <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>My Cross-Audit Reviews</span>
              <span style={{ fontSize: 12, color: "var(--faint)", marginLeft: 10 }}>{(myReviews ?? []).length} reviews</span>
            </div>
            {(myReviews ?? []).length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: "var(--faint)" }}>No cross-audits done yet</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr style={{ background: "var(--subtle)", borderBottom: "1px solid var(--border)" }}>
                  {["Date","Agent","Original Auditor","Original Score","Your Score","Deviation","Remarks","Actions"].map(h => <th key={h} style={{ padding: "10px 14px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {(myReviews ?? []).map((r: any) => (
                    <tr key={r.id} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{r.orig_audit_date}</td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: "var(--ink)" }}>{r.agent_name}</td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{r.original_auditor_name}</td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: r.orig_zt_failed ? "#EF4444" : r.orig_percentage >= 80 ? "#12B76A" : r.orig_percentage >= 60 ? "#F79009" : "#EF4444" }}>{r.orig_zt_failed ? "0% (ZT)" : (r.orig_percentage ?? "—") + "%"}</td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: r.cross_zt_failed ? "#EF4444" : r.cross_percentage >= 80 ? "#12B76A" : r.cross_percentage >= 60 ? "#F79009" : "#EF4444" }}>{r.cross_percentage}%</td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: r.overall_deviation > 20 ? "#EF4444" : r.overall_deviation > 10 ? "#F79009" : "#12B76A" }}>{r.overall_deviation}%</td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)", fontSize: 12, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.remarks || "—"}</td>
                      <td style={{ padding: "10px 14px" }}>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button onClick={() => setEditingCross({ id: r.id, originalId: r.original_audit_id })} style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid var(--accent)", background: "var(--accent-soft)", color: "var(--accent)", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>✏️ Edit</button>
                          <button onClick={() => setDeleteCrossId(r.id)} style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid #FECACA", background: "#FEF2F2", color: "#EF4444", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>🗑</button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === "deviation" && (
          <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>Auditor Deviation Report</span>
              <span style={{ fontSize: 12, color: "var(--faint)", marginLeft: 10 }}>{(deviationReport ?? []).length} auditors</span>
            </div>
            {(deviationReport ?? []).length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: "var(--faint)" }}>No cross-audit data for this period</div>
            ) : (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr style={{ background: "var(--subtle)", borderBottom: "1px solid var(--border)" }}>
                  {["Auditor","Cross-Audits","Avg Original Score","Avg Cross Score","Avg Deviation","Tendency"].map(h => <th key={h} style={{ padding: "10px 14px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {(deviationReport ?? []).map((r: any) => (
                    <tr key={r.auditor_name} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: "var(--ink)" }}>{r.auditor_name}</td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{r.cross_audit_count}</td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{r.avg_original_score}%</td>
                      <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{r.avg_cross_score}%</td>
                      <td style={{ padding: "10px 14px", fontWeight: 800, color: r.avg_deviation > 20 ? "#EF4444" : r.avg_deviation > 10 ? "#F79009" : "#12B76A" }}>{r.avg_deviation}%</td>
                      <td style={{ padding: "10px 14px" }}>
                        <span style={{ background: r.tendency === "consistent" ? "#F0FDF4" : r.tendency === "over-scoring" ? "#FFFBEB" : "#FEF2F2", color: r.tendency === "consistent" ? "#12B76A" : r.tendency === "over-scoring" ? "#F79009" : "#EF4444", borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>
                          {r.tendency === "over-scoring" ? "⬆ Over-scoring" : r.tendency === "under-scoring" ? "⬇ Under-scoring" : "✓ Consistent"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {editingCross && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", justifyContent: "flex-end" }}>
            <div style={{ width: "min(700px, 100vw)", background: "var(--bg)", height: "100%", overflowY: "auto", boxShadow: "-4px 0 24px rgba(0,0,0,0.15)" }}>
              <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, background: "var(--bg)", zIndex: 1 }}>
                <span style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>✏️ Edit Cross-Audit Review</span>
                <button onClick={() => setEditingCross(null)} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "var(--faint)" }}>✕</button>
              </div>
              <div style={{ padding: "20px 24px" }}>
                <ReviewPanel key={`edit-${editingCross.id}`} originalId={editingCross.originalId} editId={editingCross.id} onClose={() => setEditingCross(null)} onSuccess={() => {
                  qc.invalidateQueries({ queryKey: ["cross-audit-my-reviews"] });
                  qc.invalidateQueries({ queryKey: ["cross-audit-deviation"] });
                }} />
              </div>
            </div>
          </div>
        )}

        {deleteCrossId !== null && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <div style={{ background: "var(--card)", borderRadius: 16, padding: "28px 32px", maxWidth: 380, width: "90%", boxShadow: "0 20px 60px rgba(0,0,0,0.3)", textAlign: "center" }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>🗑️</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", marginBottom: 8 }}>Delete Cross-Audit Review?</div>
              <div style={{ fontSize: 13, color: "var(--faint)", marginBottom: 24, lineHeight: 1.6 }}>This action cannot be undone.</div>
              <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
                <button onClick={() => setDeleteCrossId(null)} style={{ padding: "10px 24px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", cursor: "pointer", fontWeight: 600 }}>Cancel</button>
                <button onClick={() => handleDeleteCross(deleteCrossId)} style={{ padding: "10px 24px", borderRadius: 8, border: "none", background: "#EF4444", color: "white", fontFamily: "inherit", cursor: "pointer", fontWeight: 700 }}>Delete</button>
              </div>
            </div>
          </div>
        )}

        {reviewingId && (
          <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", justifyContent: "flex-end" }}>
            <div style={{ width: "min(700px, 100vw)", background: "var(--bg)", height: "100%", overflowY: "auto", boxShadow: "-4px 0 24px rgba(0,0,0,0.15)" }}>
              <div style={{ padding: "20px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", position: "sticky", top: 0, background: "var(--bg)", zIndex: 1 }}>
                <span style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>🔍 Cross-Audit Review</span>
                <button onClick={() => setReviewingId(null)} style={{ background: "none", border: "none", fontSize: 20, cursor: "pointer", color: "var(--faint)" }}>✕</button>
              </div>
              <div style={{ padding: "20px 24px" }}>
                <ReviewPanel key={`new-${reviewingId}`} originalId={reviewingId} onClose={() => setReviewingId(null)} onSuccess={() => {
                  qc.invalidateQueries({ queryKey: ["cross-audit-pending"] });
                  qc.invalidateQueries({ queryKey: ["cross-audit-my-reviews"] });
                  qc.invalidateQueries({ queryKey: ["cross-audit-deviation"] });
                }} />
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
