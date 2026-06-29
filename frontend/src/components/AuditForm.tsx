import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { get as apiGet, post as apiPost, put as apiPut } from "../api/client";
import { useAuth } from "../lib/auth";

const get = (url: string, params?: any) => apiGet<any>(url, params);
const post = (url: string, body: any) => apiPost<any>(url, body);

function AuditForm({ callInfo, editId, onClose, onSuccess }: { callInfo?: any; editId?: number; onClose: () => void; onSuccess: () => void }) {
  const { data: config } = useQuery({ queryKey: ["audit-config"], queryFn: () => get("/audit/form-config") });
  const { user } = useAuth();
  const qc = useQueryClient();

  const [form, setForm] = useState({
    interaction_date: callInfo?.date ?? new Date().toISOString().split("T")[0],
    audio_link: callInfo?.recording_url ?? "",
    sales_priority: "",
    call_duration: callInfo?.call_duration ?? "",
    agent_name: callInfo?.agent_name ?? "",
    agent_email: "",
    tl_email: "",
    call_id: callInfo?.call_id ?? "",
    client_number: callInfo?.client_number ?? "",
    feedback_text: "",
  });

  const [scores, setScores] = useState<Record<string, number>>({});
  const [ctq, setCtq] = useState<Record<string, string>>(() => {
    const defaults: Record<string, string> = {};
    ["disposition", "fee_structure", "wrong_assurance", "wrong_info"].forEach(id => { defaults[id] = "pass"; });
    return defaults;
  });
  const [zt, setZt] = useState<Record<string, string>>(() => {
    const defaults: Record<string, string> = {};
    ["rude_tov", "fake_admission"].forEach(id => { defaults[id] = "pass"; });
    return defaults;
  });
  const [submitting, setSubmitting] = useState(false);
  const [showPriorityModal, setShowPriorityModal] = useState(false);
  const [ccAuditors, setCcAuditors] = useState<string[]>([]);
  const { data: auditorsList } = useQuery({
    queryKey: ["audit-auditors"],
    queryFn: () => get("/audit/auditors"),
  });

  // Pre-select all auditors by default
  useEffect(() => {
    if (auditorsList && (auditorsList as any[]).length > 0 && ccAuditors.length === 0) {
      setCcAuditors((auditorsList as any[]).map((a: any) => a.email));
    }
  }, [auditorsList]);

  // Autofill agent email and TL email when agent_name is available
  useEffect(() => {
    if (form.agent_name) {
      get("/audit/agent-details", { agent_name: form.agent_name }).then((d: any) => {
        if (d.email || d.tl_email) {
          setForm(f => ({
            ...f,
            agent_email: f.agent_email || d.email || "",
            tl_email: f.tl_email || d.tl_email || "",
          }));
        }
      }).catch(() => {});
    }
  }, [form.agent_name]);

  // Load existing audit data for editing
  useEffect(() => {
    if (editId) {
      get('/audit/submissions/' + editId).then((d: any) => {
        setForm({
          interaction_date: d.interaction_date || new Date().toISOString().split('T')[0],
          audio_link: d.audio_link || '',
          sales_priority: d.sales_priority || '',
          call_duration: d.call_duration || '',
          agent_name: d.agent_name || '',
          agent_email: d.agent_email || '',
          tl_email: d.tl_email || '',
          call_id: d.call_id || '',
          client_number: d.client_number || '',
          feedback_text: d.feedback_text || '',
        });
        try { if (d.scores) setScores(typeof d.scores === 'string' ? JSON.parse(d.scores) : d.scores); } catch(e) {}
        try { if (d.ctq_results) setCtq(typeof d.ctq_results === 'string' ? JSON.parse(d.ctq_results) : d.ctq_results); } catch(e) {}
        try { if (d.zt_results) setZt(typeof d.zt_results === 'string' ? JSON.parse(d.zt_results) : d.zt_results); } catch(e) {}
      }).catch(() => {});
    }
  }, [editId]);

  const [result, setResult] = useState<any>(null);

  const maxScore = config?.max_score ?? 100;
  const currentTotal = (config?.scored_parameters ?? []).reduce((s: number, p: any) => s + (scores[p.id] || 0), 0);
  const ztFailed = Object.values(zt).some(v => v === "fail");
  const ctqFailed = Object.values(ctq).some(v => v === "fail");
  const anyFatal = ztFailed || ctqFailed;
  const livePct = anyFatal ? 0 : Math.round((currentTotal / maxScore) * 100);
  const pctColor = anyFatal ? "#EF4444" : livePct >= 80 ? "#12B76A" : livePct >= 60 ? "#F79009" : "#EF4444";

  const inputSt: any = { width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", boxSizing: "border-box" };
  const labelSt: any = { fontSize: 11, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 5 };
  const sectionSt: any = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, padding: "18px 20px", marginBottom: 16 };
  const sectionTitleSt: any = { fontSize: 14, fontWeight: 800, color: "var(--ink)", margin: "0 0 16px" };

  const handleSubmit = async () => {
    if (!form.sales_priority) {
      setShowPriorityModal(true);
      return;
    }
    setSubmitting(true);
    try {
      const payload = { ...form, scores, ctq_results: ctq, zt_results: zt, cc_emails: ccAuditors };
      const res = editId
        ? await apiPut<any>(`/audit/submissions/${editId}`, payload)
        : await post("/audit/submit", payload);
      setResult(res);
      qc.invalidateQueries({ queryKey: ["audit-submissions"] });
      qc.invalidateQueries({ queryKey: ["audit-summary"] });
      onSuccess();
    } catch (e) {
      alert("Failed to submit audit");
    } finally {
      setSubmitting(false);
    }
  };

  if (result) return (
    <div style={{ textAlign: "center", padding: 40 }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>{result.zt_failed ? "⚠️" : result.percentage >= 80 ? "🏆" : result.percentage >= 60 ? "👍" : "📋"}</div>
      <div style={{ fontSize: 32, fontWeight: 800, color: pctColor, marginBottom: 8 }}>{result.zt_failed ? "ZT Fatal — 0%" : `${result.percentage}%`}</div>
      <div style={{ fontSize: 14, color: "var(--faint)", marginBottom: 24 }}>Score: {result.total_score} / {maxScore}</div>
      <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
        <button onClick={onClose} style={{ padding: "10px 24px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", cursor: "pointer", fontWeight: 600 }}>Close</button>
        <button onClick={() => setResult(null)} style={{ padding: "10px 24px", borderRadius: 8, border: "none", background: "var(--accent)", color: "white", fontFamily: "inherit", cursor: "pointer", fontWeight: 600 }}>New Audit</button>
      </div>
    </div>
  );

  return (
    <>
      {showPriorityModal && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "var(--card)", borderRadius: 16, padding: "28px 32px", maxWidth: 360, width: "90%", boxShadow: "0 20px 60px rgba(0,0,0,0.3)", textAlign: "center" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>⚠️</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", marginBottom: 8 }}>Sales Priority Required</div>
            <div style={{ fontSize: 13, color: "var(--faint)", marginBottom: 24, lineHeight: 1.6 }}>Please select a Sales Priority (Hot, Warm, or Cold) before submitting the audit.</div>
            <button onClick={() => setShowPriorityModal(false)}
              style={{ padding: "10px 28px", borderRadius: 8, border: "none", background: "var(--accent)", color: "white", fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer" }}>
              Got it
            </button>
          </div>
        </div>
      )}
    <div style={{ padding: "0 4px" }}>
      {/* Live Score */}
      <div style={{ background: pctColor + "15", border: `1px solid ${pctColor}30`, borderRadius: 12, padding: "14px 20px", marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, color: pctColor, textTransform: "uppercase", letterSpacing: "0.07em" }}>Live Quality Score</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: pctColor, letterSpacing: "-0.5px" }}>{ztFailed ? "ZT Fatal — 0%" : ctqFailed ? "CTQ Fail — 0%" : `${livePct}%`}</div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 11, color: "var(--faint)" }}>Points</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: "var(--ink)" }}>{ztFailed ? 0 : currentTotal} / {maxScore}</div>
        </div>
      </div>

      {/* Call Information */}
      <div style={sectionSt}>
        <p style={sectionTitleSt}>📋 Call Information</p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div><label style={labelSt}>Interaction Date *</label><input type="date" value={form.interaction_date} onChange={e => setForm(f => ({ ...f, interaction_date: e.target.value }))} style={inputSt} /></div>
          <div><label style={labelSt}>Call Duration (sec)</label><input type="number" value={form.call_duration} onChange={e => setForm(f => ({ ...f, call_duration: e.target.value }))} style={inputSt} /></div>
          <div style={{ gridColumn: "1/-1" }}><label style={labelSt}>Audio Link</label><input type="text" value={form.audio_link} onChange={e => setForm(f => ({ ...f, audio_link: e.target.value }))} style={inputSt} placeholder="https://..." /></div>
          <div><label style={labelSt}>Sales Priority *</label>
            <select value={form.sales_priority} onChange={e => setForm(f => ({ ...f, sales_priority: e.target.value }))} style={{ ...inputSt, borderColor: !form.sales_priority ? "#EF4444" : "var(--border)" }}>
              <option value="">— Select —</option>
              {(config?.sales_priority_options ?? []).map((o: string) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div><label style={labelSt}>Client Number</label><input type="text" value={form.client_number} onChange={e => setForm(f => ({ ...f, client_number: e.target.value }))} style={inputSt} /></div>
        </div>
      </div>

      {/* Counsellor Details */}
      <div style={sectionSt}>
        <p style={sectionTitleSt}>👤 Counsellor Details</p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div><label style={labelSt}>Counsellor Name *</label><input type="text" value={form.agent_name} onChange={e => setForm(f => ({ ...f, agent_name: e.target.value }))} style={inputSt} /></div>
          <div><label style={labelSt}>Counsellor Email *</label><input type="email" value={form.agent_email} onChange={e => setForm(f => ({ ...f, agent_email: e.target.value }))} style={inputSt} /></div>
          <div><label style={labelSt}>TL Email *</label><input type="email" value={form.tl_email} onChange={e => setForm(f => ({ ...f, tl_email: e.target.value }))} style={inputSt} /></div>
          <div style={{ gridColumn: "1/-1" }}>
            <label style={labelSt}>CC Auditors</label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
              {(auditorsList as any[] ?? []).map((a: any) => {
                const selected = ccAuditors.includes(a.email);
                return (
                  <button key={a.id} type="button"
                    onClick={() => setCcAuditors(prev => selected ? prev.filter(e => e !== a.email) : [...prev, a.email])}
                    style={{ padding: "5px 12px", borderRadius: 20, border: `1.5px solid ${selected ? "var(--accent)" : "var(--border)"}`, background: selected ? "var(--accent-soft)" : "transparent", color: selected ? "var(--accent)" : "var(--muted)", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                    {selected ? "✓ " : ""}{a.name}
                  </button>
                );
              })}
              {(auditorsList as any[] ?? []).length === 0 && <span style={{ fontSize: 12, color: "var(--faint)" }}>No auditors available</span>}
            </div>
          </div>
        </div>
      </div>

      {/* Scored Parameters */}
      <div style={sectionSt}>
        <p style={sectionTitleSt}>⭐ Scored Parameters</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {(config?.scored_parameters ?? []).map((p: any) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "var(--subtle)", borderRadius: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{p.name}</div>
                <div style={{ fontSize: 11, color: "var(--faint)", marginTop: 2 }}>Max: {p.max} pts</div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button onClick={() => setScores(s => ({ ...s, [p.id]: 0 }))}
                  style={{ padding: "6px 14px", borderRadius: 7, border: `1.5px solid ${(scores[p.id] ?? 0) === 0 ? "#EF4444" : "var(--border)"}`, background: (scores[p.id] ?? 0) === 0 ? "#FEF2F2" : "transparent", color: (scores[p.id] ?? 0) === 0 ? "#EF4444" : "var(--muted)", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                  0
                </button>
                <button onClick={() => setScores(s => ({ ...s, [p.id]: p.max }))}
                  style={{ padding: "6px 14px", borderRadius: 7, border: `1.5px solid ${(scores[p.id] ?? 0) === p.max ? "#12B76A" : "var(--border)"}`, background: (scores[p.id] ?? 0) === p.max ? "#F0FDF4" : "transparent", color: (scores[p.id] ?? 0) === p.max ? "#12B76A" : "var(--muted)", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                  {p.max}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* CTQ */}
      <div style={sectionSt}>
        <p style={sectionTitleSt}>⚠️ Critical to Quality (CTQ)</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {(config?.ctq_parameters ?? []).map((p: any) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "var(--subtle)", borderRadius: 8 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", flex: 1 }}>{p.name}</div>
              <select value={ctq[p.id] ?? ""} onChange={e => setCtq(c => ({ ...c, [p.id]: e.target.value }))}
                style={{ padding: "6px 10px", borderRadius: 7, border: "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: ctq[p.id] === "fail" ? "#EF4444" : ctq[p.id] === "pass" ? "#12B76A" : "var(--muted)", fontFamily: "inherit", cursor: "pointer" }}>
                <option value="">— Select —</option>
                <option value="pass">✅ Pass</option>
                <option value="fail">❌ Fail</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* ZT Fatals */}
      <div style={{ ...sectionSt, border: "1px solid #FCA5A5", background: "#FEF2F2" }}>
        <p style={{ ...sectionTitleSt, color: "#EF4444" }}>🚨 Zero Tolerance Fatals</p>
        <div style={{ fontSize: 12, color: "#EF4444", marginBottom: 12, fontWeight: 600 }}>⚠️ Fail resets total score to 0%</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {(config?.zt_parameters ?? []).map((p: any) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "white", borderRadius: 8, border: "1px solid #FCA5A5" }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "#EF4444", flex: 1 }}>{p.name}</div>
              <select value={zt[p.id] ?? ""} onChange={e => setZt(z => ({ ...z, [p.id]: e.target.value }))}
                style={{ padding: "6px 10px", borderRadius: 7, border: "1px solid #FCA5A5", fontSize: 12, background: "white", color: zt[p.id] === "fail" ? "#EF4444" : zt[p.id] === "pass" ? "#12B76A" : "#EF4444", fontFamily: "inherit", cursor: "pointer" }}>
                <option value="">— Select —</option>
                <option value="pass">✅ Pass</option>
                <option value="fail">❌ Fail</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Feedback */}
      <div style={sectionSt}>
        <p style={sectionTitleSt}>📝 Areas of Improvement</p>
        <textarea value={form.feedback_text} onChange={e => setForm(f => ({ ...f, feedback_text: e.target.value }))}
          placeholder="Detailed feedback & improvement areas..."
          rows={4} style={{ ...inputSt, resize: "vertical", lineHeight: 1.5 }} />
      </div>

      {/* Submit */}
      <button onClick={handleSubmit} disabled={submitting}
        style={{ width: "100%", padding: "13px", borderRadius: 10, border: "none", background: anyFatal ? "#EF4444" : "var(--accent)", color: "white", fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: submitting ? "not-allowed" : "pointer", opacity: submitting ? 0.7 : 1 }}>
        {submitting ? (editId ? "Updating..." : "Submitting...") : ztFailed ? "⚠️ Submit (ZT Fatal — Score = 0%)" : ctqFailed ? "⚠️ Submit (CTQ Fail — Score = 0%)" : editId ? `Update Audit — ${livePct}%` : `Submit Audit — ${livePct}%`}
      </button>
    </div>
    </>
  );
}

export default AuditForm;
