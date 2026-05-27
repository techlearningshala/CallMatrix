import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import { Plus, Pencil, Trash2, Play, ToggleLeft, ToggleRight, Clock, Mail, CheckCircle, XCircle } from "lucide-react";

const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";

function authHeaders() {
  const token = localStorage.getItem("cm_token");
  return { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

function get(path: string) {
  return fetch(API + path, { headers: authHeaders() }).then(r => r.json());
}

function post(path: string, body: any) {
  return fetch(API + path, { method: "POST", headers: authHeaders(), body: JSON.stringify(body) }).then(r => r.json());
}

function put(path: string, body: any) {
  return fetch(API + path, { method: "PUT", headers: authHeaders(), body: JSON.stringify(body) }).then(r => r.json());
}

function del(path: string) {
  return fetch(API + path, { method: "DELETE", headers: authHeaders() });
}

function patch(path: string) {
  return fetch(API + path, { method: "PATCH", headers: authHeaders() }).then(r => r.json());
}

const KPI_OPTIONS = [
  { key: "calls", label: "Total Calls" },
  { key: "outgoing", label: "Outgoing" },
  { key: "incoming", label: "Incoming" },
  { key: "connected", label: "Connected" },
  { key: "connect_rate", label: "Connect Rate %" },
  { key: "talk_time", label: "Talk Time" },
  { key: "avg_duration", label: "Avg Duration" },
  { key: "productive", label: "Productive" },
  { key: "unique_leads", label: "Leads" },
  { key: "points", label: "Points" },
  { key: "fake_dials", label: "Fake Dials" },
];

const ROLE_OPTIONS = ["Manager", "Team Lead", "Agent"];
const FREQ_OPTIONS = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "hourly", label: "Hourly" },
];
const DAY_OPTIONS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const defaultForm = {
  name: "",
  report_type: "daily_digest",
  frequency: "daily",
  schedule_time: "19:00",
  schedule_day: "Monday",
  recipient_roles: [] as string[],
  recipient_user_ids: [] as number[],
  kpi_columns: ["calls", "connect_rate", "talk_time", "points"],
  is_active: true,
  external_emails: [] as string[],
};


function ExternalEmailInput({ emails, onChange }: { emails: string[]; onChange: (emails: string[]) => void }) {
  const [val, setVal] = useState("");
  function add() {
    const trimmed = val.trim();
    if (trimmed && !emails.includes(trimmed)) {
      onChange([...emails, trimmed]);
      setVal("");
    }
  }
  return (
    <div>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <input value={val} onChange={e => setVal(e.target.value)} onKeyDown={e => e.key === "Enter" && add()}
          type="email" placeholder="email@example.com"
          style={{ flex: 1, padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "var(--bg)", color: "var(--text)" }} />
        <button type="button" onClick={add}
          style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "var(--accent)", color: "white", fontSize: 13, cursor: "pointer" }}>Add</button>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {emails.map(email => (
          <span key={email} style={{ fontSize: 12, padding: "3px 10px", borderRadius: 16, background: "var(--subtle)", color: "var(--faint)", display: "flex", alignItems: "center", gap: 6 }}>
            {email}
            <button onClick={() => onChange(emails.filter(e => e !== email))}
              style={{ background: "none", border: "none", cursor: "pointer", color: "#EF4444", fontSize: 14, lineHeight: "1" }}>×</button>
          </span>
        ))}
      </div>
    </div>
  );
}

function ReportModal({ report, users, onClose }: { report?: any; users: any[]; onClose: () => void }) {
  const qc = useQueryClient();
  const isEdit = !!report;
  const [form, setForm] = useState(report ? {
    name: report.name,
    report_type: report.report_type,
    frequency: report.frequency,
    schedule_time: report.schedule_time,
    schedule_day: report.schedule_day || "Monday",
    recipient_roles: report.recipient_roles || [],
    recipient_user_ids: report.recipient_user_ids || [],
    kpi_columns: report.kpi_columns || ["calls", "connect_rate", "talk_time", "points"],
    is_active: report.is_active,
    external_emails: report.external_emails || [],
  } : { ...defaultForm });

  const save = useMutation({
    mutationFn: () => isEdit ? put(`/reports/${report.id}`, form) : post("/reports", form),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["reports"] }); onClose(); }
  });

  const toggleKpi = (key: string) => {
    setForm(f => ({
      ...f,
      kpi_columns: f.kpi_columns.includes(key)
        ? f.kpi_columns.filter((k: string) => k !== key)
        : [...f.kpi_columns, key]
    }));
  };

  const toggleRole = (role: string) => {
    setForm(f => ({
      ...f,
      recipient_roles: f.recipient_roles.includes(role)
        ? f.recipient_roles.filter((r: string) => r !== role)
        : [...f.recipient_roles, role]
    }));
  };

  const toggleUser = (id: number) => {
    setForm(f => ({
      ...f,
      recipient_user_ids: f.recipient_user_ids.includes(id)
        ? f.recipient_user_ids.filter((i: number) => i !== id)
        : [...f.recipient_user_ids, id]
    }));
  };

  const card: any = { background: "var(--card)", borderRadius: 12, border: "1px solid var(--border)", padding: 20, marginBottom: 16 };
  const input: any = { width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "var(--bg)", color: "var(--text)", boxSizing: "border-box" };
  const label: any = { fontSize: 11, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.06em", display: "block", marginBottom: 6 };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: "var(--card)", borderRadius: 16, width: "100%", maxWidth: 680, maxHeight: "90vh", overflowY: "auto", padding: 28 }}>
        <h2 style={{ margin: "0 0 20px", fontSize: 18, fontWeight: 800 }}>{isEdit ? "Edit Report" : "Create Scheduled Report"}</h2>

        {/* Name */}
        <div style={card}>
          <label style={label}>Report Name</label>
          <input style={input} value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Daily Team Performance" />
        </div>

        {/* Schedule */}
        <div style={card}>
          <label style={label}>Schedule</label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
            <div>
              <label style={{ ...label, fontSize: 10 }}>Frequency</label>
              <select style={input} value={form.frequency} onChange={e => setForm(f => ({ ...f, frequency: e.target.value }))}>
                {FREQ_OPTIONS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ ...label, fontSize: 10 }}>Time (IST)</label>
              <input style={input} type="time" value={form.schedule_time} onChange={e => setForm(f => ({ ...f, schedule_time: e.target.value }))} />
            </div>
            {form.frequency === "weekly" && (
              <div>
                <label style={{ ...label, fontSize: 10 }}>Day</label>
                <select style={input} value={form.schedule_day} onChange={e => setForm(f => ({ ...f, schedule_day: e.target.value }))}>
                  {DAY_OPTIONS.map(d => <option key={d}>{d}</option>)}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* KPI Columns */}
        <div style={card}>
          <label style={label}>KPI Columns to Include</label>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {KPI_OPTIONS.map(k => (
              <button key={k.key} onClick={() => toggleKpi(k.key)}
                style={{ padding: "5px 12px", borderRadius: 20, border: "1.5px solid",
                  borderColor: form.kpi_columns.includes(k.key) ? "var(--accent)" : "var(--border)",
                  background: form.kpi_columns.includes(k.key) ? "var(--accent)" : "transparent",
                  color: form.kpi_columns.includes(k.key) ? "white" : "var(--faint)",
                  fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                {k.label}
              </button>
            ))}
          </div>
        </div>

        {/* Recipients by Role */}
        <div style={card}>
          <label style={label}>Send To — Roles</label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {ROLE_OPTIONS.map(role => (
              <button key={role} onClick={() => toggleRole(role)}
                style={{ padding: "5px 14px", borderRadius: 20, border: "1.5px solid",
                  borderColor: form.recipient_roles.includes(role) ? "#10B981" : "var(--border)",
                  background: form.recipient_roles.includes(role) ? "#F0FDF4" : "transparent",
                  color: form.recipient_roles.includes(role) ? "#10B981" : "var(--faint)",
                  fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                {role}
              </button>
            ))}
          </div>
          <p style={{ fontSize: 11, color: "var(--faint)", marginTop: 8 }}>Each recipient receives data for their own team hierarchy only.</p>
        </div>

        {/* Recipients by User */}
        <div style={card}>
          <label style={label}>Send To — Specific Users</label>
          <div style={{ maxHeight: 180, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
            {users.filter((u: any) => u.email && (u.role_level <= 4 || u.role_level === 25)).map((u: any) => (
              <label key={u.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 8px", borderRadius: 6, cursor: "pointer",
                background: form.recipient_user_ids.includes(u.id) ? "var(--subtle)" : "transparent" }}>
                <input type="checkbox" checked={form.recipient_user_ids.includes(u.id)} onChange={() => toggleUser(u.id)} />
                <span style={{ fontSize: 13, fontWeight: 600 }}>{u.name}</span>
                <span style={{ fontSize: 11, color: "var(--faint)" }}>{u.role_name} · {u.email}</span>
              </label>
            ))}
          </div>
        </div>

        {/* External Emails */}
        <div style={card}>
          <label style={label}>External Email Recipients</label>
          <p style={{ fontSize: 11, color: "var(--faint)", marginBottom: 8 }}>Add emails for external recipients who receive full org data</p>
          <ExternalEmailInput
            emails={form.external_emails}
            onChange={(emails: string[]) => setForm(f => ({ ...f, external_emails: emails }))}
          />
        </div>
        {/* Actions */}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
          <button onClick={onClose} style={{ padding: "8px 20px", borderRadius: 8, border: "1px solid var(--border)", background: "transparent", color: "var(--faint)", fontSize: 13, cursor: "pointer" }}>Cancel</button>
          <button onClick={() => save.mutate()} disabled={!form.name || save.isPending}
            style={{ padding: "8px 24px", borderRadius: 8, border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
            {save.isPending ? "Saving..." : isEdit ? "Update" : "Create Report"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Reports() {
  const qc = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [logsFor, setLogsFor] = useState<number | null>(null);
  const [previewFor, setPreviewFor] = useState<number | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string>("");
  const [previewLoading, setPreviewLoading] = useState(false);

  async function loadPreview(id: number) {
    setPreviewLoading(true);
    setPreviewFor(id);
    try {
      const res = await fetch(`${API}/reports/${id}/preview`, { headers: authHeaders() });
      const data = await res.json();
      setPreviewHtml(data.html || "<p>No preview available</p>");
    } catch {
      setPreviewHtml("<p>Failed to load preview</p>");
    }
    setPreviewLoading(false);
  }

  const { data: reports = [], isLoading } = useQuery({ queryKey: ["reports"], queryFn: () => get("/reports") });
  const { data: users = [] } = useQuery({ queryKey: ["users"], queryFn: () => get("/users") });
  const { data: logs = [] } = useQuery({ queryKey: ["report-logs", logsFor], queryFn: () => logsFor ? get(`/reports/${logsFor}/logs`) : [], enabled: !!logsFor });

  const toggle = useMutation({ mutationFn: (id: number) => patch(`/reports/${id}/toggle`), onSuccess: () => qc.invalidateQueries({ queryKey: ["reports"] }) });
  const remove = useMutation({ mutationFn: (id: number) => del(`/reports/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["reports"] }) });
  const sendNow = useMutation({ mutationFn: (id: number) => post(`/reports/${id}/send-now`, {}), onSuccess: () => qc.invalidateQueries({ queryKey: ["reports"] }) });

  return (
    <Layout>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0 }}>📧 Scheduled Reports</h1>
          <p style={{ fontSize: 13, color: "var(--faint)", marginTop: 4 }}>Configure and schedule automated performance email reports</p>
        </div>
        <button onClick={() => { setEditing(null); setShowModal(true); }}
          style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 18px", borderRadius: 8, border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
          <Plus size={14} /> New Report
        </button>
      </div>

      {isLoading ? <Spinner /> : reports.length === 0 ? (
        <div style={{ background: "var(--card)", borderRadius: 12, border: "1px solid var(--border)", padding: 60, textAlign: "center" }}>
          <Mail size={40} color="var(--faint)" style={{ marginBottom: 12 }} />
          <p style={{ color: "var(--faint)", fontSize: 14 }}>No scheduled reports yet. Create your first report!</p>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {(reports as any[]).map((r: any) => (
            <div key={r.id} style={{ background: "var(--card)", borderRadius: 12, border: "1px solid var(--border)", padding: 20,
              borderLeft: `4px solid ${r.is_active ? "#10B981" : "#94A3B8"}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>{r.name}</h3>
                    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 10, fontWeight: 600,
                      background: r.is_active ? "#F0FDF4" : "#F8FAFC",
                      color: r.is_active ? "#10B981" : "#94A3B8" }}>
                      {r.is_active ? "Active" : "Paused"}
                    </span>
                    <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 10, background: "var(--subtle)", color: "var(--faint)", fontWeight: 600 }}>
                      {r.frequency}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 20, fontSize: 12, color: "var(--faint)" }}>
                    <span><Clock size={11} style={{ marginRight: 4 }} />{r.schedule_time} IST {r.frequency === "weekly" ? `· Every ${r.schedule_day}` : ""}</span>
                    <span><Mail size={11} style={{ marginRight: 4 }} />
                      {[...(r.recipient_roles || []), ...(r.recipient_user_ids?.length ? [`${r.recipient_user_ids.length} users`] : [])].join(", ") || "No recipients"}
                    </span>
                    {r.last_sent && <span>Last sent: {new Date(r.last_sent).toLocaleString("en-IN")}</span>}
                    {r.send_count > 0 && <span>{r.send_count} sends</span>}
                  </div>
                  <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                    {(r.kpi_columns || []).map((k: string) => (
                      <span key={k} style={{ fontSize: 10, padding: "2px 6px", borderRadius: 6, background: "var(--subtle)", color: "var(--faint)" }}>
                        {KPI_OPTIONS.find(o => o.key === k)?.label ?? k}
                      </span>
                    ))}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <button onClick={() => loadPreview(r.id)} title="Preview"
                    style={{ padding: "6px 10px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--subtle)", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#3B82F6" }}>
                    👁 Preview
                  </button>
                  <button onClick={() => sendNow.mutate(r.id)} title="Send Now"
                    style={{ padding: "6px 10px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--subtle)", cursor: "pointer", display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#10B981" }}>
                    <Play size={12} /> Send Now
                  </button>
                  <button onClick={() => setLogsFor(logsFor === r.id ? null : r.id)} title="View Logs"
                    style={{ padding: "6px 10px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--subtle)", cursor: "pointer", fontSize: 12, color: "var(--faint)" }}>
                    Logs
                  </button>
                  <button onClick={() => toggle.mutate(r.id)} title={r.is_active ? "Pause" : "Resume"}
                    style={{ padding: "6px 8px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--subtle)", cursor: "pointer", color: r.is_active ? "#F59E0B" : "#10B981" }}>
                    {r.is_active ? <ToggleRight size={16} /> : <ToggleLeft size={16} />}
                  </button>
                  <button onClick={() => { setEditing(r); setShowModal(true); }} title="Edit"
                    style={{ padding: "6px 8px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--subtle)", cursor: "pointer", color: "#3B82F6" }}>
                    <Pencil size={14} />
                  </button>
                  <button onClick={() => { if(confirm(`Delete "${r.name}"?`)) remove.mutate(r.id); }} title="Delete"
                    style={{ padding: "6px 8px", borderRadius: 7, border: "1px solid var(--border)", background: "var(--subtle)", cursor: "pointer", color: "#EF4444" }}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>

              {/* Logs */}
              {logsFor === r.id && (
                <div style={{ marginTop: 16, borderTop: "1px solid var(--border)", paddingTop: 12 }}>
                  <p style={{ fontSize: 12, fontWeight: 700, marginBottom: 8 }}>Send History</p>
                  {logs.length === 0 ? <p style={{ fontSize: 12, color: "var(--faint)" }}>No logs yet</p> : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      {(logs as any[]).map((l: any) => (
                        <div key={l.id} style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 12 }}>
                          {l.status === "sent" ? <CheckCircle size={13} color="#10B981" /> : <XCircle size={13} color="#EF4444" />}
                          <span>{new Date(l.sent_at).toLocaleString("en-IN")}</span>
                          <span style={{ color: "var(--faint)" }}>{l.recipients_count} recipients</span>
                          {l.error && <span style={{ color: "#EF4444" }}>{l.error}</span>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showModal && <ReportModal report={editing} users={users as any[]} onClose={() => { setShowModal(false); setEditing(null); }} />}

      {/* Preview Modal */}
      {previewFor && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
          <div style={{ background: "white", borderRadius: 16, width: "100%", maxWidth: 860, maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
            <div style={{ padding: "16px 24px", borderBottom: "1px solid #E2E8F0", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>📧 Email Preview</h3>
              <div style={{ display: "flex", gap: 10 }}>
                <button onClick={() => { sendNow.mutate(previewFor!); setPreviewFor(null); }}
                  style={{ padding: "7px 18px", borderRadius: 8, border: "none", background: "#10B981", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
                  <Play size={13} /> Send Now
                </button>
                <button onClick={() => setPreviewFor(null)}
                  style={{ padding: "7px 18px", borderRadius: 8, border: "1px solid #E2E8F0", background: "transparent", fontSize: 13, cursor: "pointer" }}>
                  Close
                </button>
              </div>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: 0 }}>
              {previewLoading ? (
                <div style={{ padding: 40, textAlign: "center" }}><Spinner /></div>
              ) : (
                <iframe srcDoc={previewHtml} style={{ width: "100%", height: "100%", minHeight: "600px", border: "none" }} title="Email Preview" />
              )}
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
