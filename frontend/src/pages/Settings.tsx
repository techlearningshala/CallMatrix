import { useState } from "react";
import { Trash2, Plus, Target, ShieldOff, Users, Key, Pencil, Eye, EyeOff } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import { useTargets, useSetTarget, useBlacklist, useAddBlacklist, useRemoveBlacklist, useTeams, useAllPermissions } from "../api/hooks";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { get, post, del } from "../api/client";
import { formatDate } from "../lib/utils";
import { useAuth } from "../lib/auth";

const TARGET_TYPES = [
  { label: "Daily Calls",        key: "daily_calls",       unit: "calls",  hint: "Total calls per agent per day" },
  { label: "Connected Calls",    key: "connected_calls",   unit: "calls",  hint: "Connected calls per agent per day" },
  { label: "Talk Time",          key: "talk_time",         unit: "min",    hint: "Talk time in minutes per agent per day" },
  { label: "Productive Calls",   key: "productive_calls",  unit: "calls",  hint: "Productive calls per agent per day" },
  { label: "Connect Rate",       key: "connect_rate",      unit: "%",      hint: "Target connect rate percentage" },
  { label: "Attendance Points",  key: "attendance_points", unit: "pts",    hint: "Points needed for present (calls + talk mins)" },
];

const ROLE_CONFIG: Record<number, { label: string; color: string; bg: string }> = {
  1: { label: "Super Admin", color: "#7C3AED", bg: "#F5F3FF" },
  2: { label: "Manager",     color: "#0EA5E9", bg: "#F0F9FF" },
  3: { label: "Team Lead",   color: "#F59E0B", bg: "#FFFBEB" },
  4: { label: "Agent",       color: "#64748B", bg: "#F8FAFC" },
};

function useRoles() {
  return useQuery({ queryKey: ["roles"], queryFn: () => get<any[]>("/users/roles") });
}
function useUsers() {
  return useQuery({ queryKey: ["users"], queryFn: () => get<any[]>("/users") });
}
function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: any) => post<any>("/users", body), onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }) });
}
function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: any }) =>
      fetch(`${import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001"}/users/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${localStorage.getItem("cm_token")}` },
        body: JSON.stringify(body)
      }).then(r => r.json()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] })
  });
}
function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: number) => del(`/users/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }) });
}

const inputStyle: React.CSSProperties = {
  fontSize: 13, border: "1px solid #E2E8F0", borderRadius: 8,
  padding: "8px 12px", width: "100%", outline: "none", color: "#0F172A", boxSizing: "border-box"
};

function UserModal({ user, roles, teams, onClose }: { user?: any; roles: any[]; teams: any[]; onClose: () => void }) {
  const [form, setForm] = useState({
    name: user?.name ?? "", email: user?.email ?? "",
    role_id: user?.role_id ?? 4, team_id: user?.team_id ?? "",
    agent_number: user?.agent_number ?? "", is_active: user?.is_active ?? true,
    password: "", reporting_to: user?.reporting_to ?? "",
  });
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const create = useCreateUser();
  const update = useUpdateUser();
  const isEdit = !!user;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const body: any = {
      ...form,
      role_id: Number(form.role_id),
      team_id: form.team_id ? Number(form.team_id) : null,
      reporting_to: form.reporting_to ? Number(form.reporting_to) : null,
    };
    if (!body.password) delete body.password;
    try {
      if (isEdit) await update.mutateAsync({ id: user.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (err: any) {
      const msg = err?.message ?? "";
      try {
        const parsed = JSON.parse(msg.substring(msg.indexOf("{")));
        setError(parsed.detail ?? msg);
      } catch {
        setError(msg || "Something went wrong. Please try again.");
      }
    }
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "white", borderRadius: 16, padding: 24, width: 500, boxShadow: "0 20px 60px rgba(0,0,0,0.15)", maxHeight: "90vh", overflowY: "auto" }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0F172A", marginBottom: 20 }}>{isEdit ? "Edit User" : "Add New User"}</h3>
        <form onSubmit={submit}>
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Full Name *</label>
                <input style={{ ...inputStyle, marginTop: 6 }} placeholder="Rahul Sharma" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Email *</label>
                <input style={{ ...inputStyle, marginTop: 6 }} type="email" placeholder="rahul@learningshala.in" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required />
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Role *</label>
                <select style={{ ...inputStyle, marginTop: 6 }} value={form.role_id} onChange={e => setForm(f => ({ ...f, role_id: Number(e.target.value) }))}>
                  {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Team</label>
                <select style={{ ...inputStyle, marginTop: 6 }} value={form.team_id} onChange={e => setForm(f => ({ ...f, team_id: e.target.value }))}>
                  <option value="">No Team</option>
                  {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Mobile Number</label>
                <input style={{ ...inputStyle, marginTop: 6 }} placeholder="+91XXXXXXXXXX" value={form.agent_number} onChange={e => setForm(f => ({ ...f, agent_number: e.target.value }))} />
              </div>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>{isEdit ? "New Password" : "Password *"}</label>
                <div style={{ position: "relative", marginTop: 6 }}>
                  <input style={{ ...inputStyle, paddingRight: 36 }} type={showPw ? "text" : "password"}
                    placeholder={isEdit ? "Leave blank to keep current" : "Min 8 characters"}
                    value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                    required={!isEdit} />
                  <button type="button" onClick={() => setShowPw(s => !s)}
                    style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "#94A3B8" }}>
                    {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
            </div>
            {isEdit && (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input type="checkbox" id="active" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} />
                <label htmlFor="active" style={{ fontSize: 13, color: "#334155" }}>Active user</label>
              </div>
            )}
          </div>
          {error && <p style={{ fontSize: 12, color: "#EF4444", marginTop: 8, padding: "8px 12px", background: "#FEF2F2", borderRadius: 6, border: "1px solid #FECACA" }}>{error}</p>}
          <div style={{ display: "flex", gap: 8, marginTop: 20, justifyContent: "flex-end" }}>
            <button type="button" onClick={onClose} style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #E2E8F0", background: "white", fontSize: 13, color: "#64748B", cursor: "pointer" }}>Cancel</button>
            <button type="submit" disabled={create.isPending || update.isPending}
              style={{ padding: "8px 20px", borderRadius: 8, border: "none", background: "#FF1493", color: "white", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
              {isEdit ? "Save Changes" : "Add User"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SetPasswordModal({ user, onClose }: { user: any; onClose: () => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const update = useUpdateUser();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) { setError("Passwords don't match"); return; }
    if (password.length < 6) { setError("Minimum 6 characters"); return; }
    await update.mutateAsync({ id: user.id, body: { password } });
    onClose();
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "white", borderRadius: 16, padding: 24, width: 380, boxShadow: "0 20px 60px rgba(0,0,0,0.15)" }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0F172A", marginBottom: 4 }}>Set Password</h3>
        <p style={{ fontSize: 13, color: "#64748B", marginBottom: 20 }}>for {user.name}</p>
        <form onSubmit={submit}>
          <div style={{ display: "grid", gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>New Password</label>
              <div style={{ position: "relative", marginTop: 6 }}>
                <input style={{ ...inputStyle, paddingRight: 36 }} type={showPw ? "text" : "password"}
                  placeholder="Min 6 characters" value={password} onChange={e => setPassword(e.target.value)} required />
                <button type="button" onClick={() => setShowPw(s => !s)}
                  style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "#94A3B8" }}>
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Confirm Password</label>
              <input style={{ ...inputStyle, marginTop: 6 }} type="password" placeholder="Repeat password" value={confirm} onChange={e => setConfirm(e.target.value)} required />
            </div>
            {error && <p style={{ fontSize: 12, color: "#EF4444" }}>{error}</p>}
          </div>
          {error && <p style={{ fontSize: 12, color: "#EF4444", marginTop: 8, padding: "8px 12px", background: "#FEF2F2", borderRadius: 6, border: "1px solid #FECACA" }}>{error}</p>}
          <div style={{ display: "flex", gap: 8, marginTop: 20, justifyContent: "flex-end" }}>
            <button type="button" onClick={onClose} style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #E2E8F0", background: "white", fontSize: 13, color: "#64748B", cursor: "pointer" }}>Cancel</button>
            <button type="submit" style={{ padding: "8px 20px", borderRadius: 8, border: "none", background: "#FF1493", color: "white", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Set Password</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Settings() {
  const { user: me } = useAuth();
  const targets   = useTargets();
  const blacklist = useBlacklist();
  const setTarget = useSetTarget();
  const addBl     = useAddBlacklist();
  const removeBl  = useRemoveBlacklist();
  const { data: roles } = useRoles();
  const { data: allPerms, refetch: refetchPerms } = useAllPermissions();
  const { data: users, isLoading: usersLoading } = useUsers();
  const { data: teams } = useTeams();
  const deleteUser = useDeleteUser();

  const [activeTab, setActiveTab] = useState<"users" | "targets" | "blacklist" | "permissions">("users");
  const [targetType, setTargetType] = useState(TARGET_TYPES[0].key);
  const [shiftType, setShiftType] = useState<"full_day"|"half_day">("full_day");
  const [targetValue, setTargetValue] = useState("");
  const [phone, setPhone] = useState("");
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [passwordUser, setPasswordUser] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState<any>(null);

  const isSuperAdmin = me?.role_level === 1;

  const tabs = [
    { key: "users",     label: "User Management", icon: Users,    show: isSuperAdmin },
    { key: "targets",   label: "Targets",          icon: Target,   show: true },
    { key: "blacklist", label: "Blacklist",         icon: ShieldOff, show: isSuperAdmin },
    { key: "permissions", label: "Permissions",       icon: Key,       show: isSuperAdmin },
  ].filter(t => t.show);

  return (
    <Layout>
      {showUserModal && <UserModal user={editingUser} roles={roles ?? []} teams={teams ?? []} onClose={() => { setShowUserModal(false); setEditingUser(null); }} />}
      {passwordUser && <SetPasswordModal user={passwordUser} onClose={() => setPasswordUser(null)} />}
      {confirmDelete && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "white", borderRadius: 16, padding: 28, width: 380, textAlign: "center" }}>
            <p style={{ fontSize: 15, fontWeight: 600, color: "#0F172A", margin: 0 }}>Remove "{confirmDelete.name}"?</p>
            <p style={{ fontSize: 13, color: "#64748B", marginTop: 8, marginBottom: 24 }}>This will delete their account permanently.</p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button onClick={() => setConfirmDelete(null)} style={{ padding: "8px 20px", borderRadius: 8, border: "1px solid #E2E8F0", background: "white", fontSize: 13, cursor: "pointer" }}>Cancel</button>
              <button onClick={async () => { await deleteUser.mutateAsync(confirmDelete.id); setConfirmDelete(null); }}
                style={{ padding: "8px 20px", borderRadius: 8, border: "none", background: "#EF4444", color: "white", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Delete</button>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#0F172A", margin: 0 }}>Settings</h1>
          <p style={{ fontSize: 13, color: "#94A3B8", marginTop: 2 }}>Manage users, targets and blacklist</p>
        </div>
        {activeTab === "users" && isSuperAdmin && (
          <button onClick={() => { setEditingUser(null); setShowUserModal(true); }}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 8, border: "none", background: "#FF1493", color: "white", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
            <Plus size={14} /> Add User
          </button>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 2, background: "#F8FAFC", borderRadius: 8, padding: 3, border: "1px solid #E2E8F0", width: "fit-content", marginBottom: 24 }}>
        {tabs.map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key as any)}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 16px", borderRadius: 6, border: "none", fontSize: 13, fontWeight: 500, cursor: "pointer",
              background: activeTab === t.key ? "white" : "transparent",
              color: activeTab === t.key ? "#0F172A" : "#94A3B8",
              boxShadow: activeTab === t.key ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}>
            <t.icon size={13} /> {t.label}
          </button>
        ))}
      </div>

      {/* USER MANAGEMENT TAB */}
      {activeTab === "users" && (
        <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", overflow: "hidden", boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }}>
          {usersLoading ? <Spinner /> : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1.5px solid #E2E8F0", background: "#FAFAFA" }}>
                  {["Name", "Email", "Role", "Team", "Mobile", "Status", "Actions"].map(h => (
                    <th key={h} style={{ padding: "12px 16px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#94A3B8", textAlign: "left", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(users ?? []).map((u: any) => {
                  const rc = ROLE_CONFIG[u.role_id] ?? ROLE_CONFIG[4];
                  return (
                    <tr key={u.id} style={{ borderBottom: "1px solid #F8FAFC" }}
                      onMouseEnter={el => (el.currentTarget.style.background = "#FAFAFA")}
                      onMouseLeave={el => (el.currentTarget.style.background = "")}>
                      <td style={{ padding: "11px 16px", fontWeight: 600, color: "#0F172A" }}>{u.name}</td>
                      <td style={{ padding: "11px 16px", color: "#64748B" }}>{u.email}</td>
                      <td style={{ padding: "11px 16px" }}>
                        <span style={{ fontSize: 11, fontWeight: 600, color: rc.color, background: rc.bg, padding: "2px 8px", borderRadius: 20, border: `1px solid ${rc.color}20` }}>{u.role_name}</span>
                      </td>
                      <td style={{ padding: "11px 16px", color: "#64748B" }}>{u.team_name ?? "—"}</td>
                      <td style={{ padding: "11px 16px", color: "#64748B", fontFamily: "monospace", fontSize: 12 }}>{u.agent_number ?? "—"}</td>
                      <td style={{ padding: "11px 16px" }}>
                        <span style={{ fontSize: 11, fontWeight: 600, color: u.is_active ? "#10B981" : "#94A3B8", background: u.is_active ? "#F0FDF4" : "#F8FAFC", padding: "2px 8px", borderRadius: 10 }}>
                          {u.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td style={{ padding: "11px 16px" }}>
                        <div style={{ display: "flex", gap: 4 }}>
                          <button onClick={() => { setEditingUser(u); setShowUserModal(true); }}
                            style={{ fontSize: 11, color: "#0EA5E9", background: "#F0F9FF", border: "1px solid #BAE6FD", borderRadius: 6, padding: "3px 8px", cursor: "pointer", display: "flex", alignItems: "center", gap: 3 }}>
                            <Pencil size={10} /> Edit
                          </button>
                          <button onClick={() => setPasswordUser(u)}
                            style={{ fontSize: 11, color: "#7C3AED", background: "#F5F3FF", border: "1px solid #DDD6FE", borderRadius: 6, padding: "3px 8px", cursor: "pointer", display: "flex", alignItems: "center", gap: 3 }}>
                            <Key size={10} /> Password
                          </button>
                          {String(u.id) !== String(me?.id) && (
                            <button onClick={() => setConfirmDelete(u)}
                              style={{ fontSize: 11, color: "#EF4444", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "3px 8px", cursor: "pointer" }}>
                              Remove
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* TARGETS TAB */}
      {activeTab === "targets" && (
        <div style={{ display: "grid", gap: 20, maxWidth: 600 }}>
          <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", padding: 20 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#0F172A", marginBottom: 4 }}>Set Performance Targets</p>
            <p style={{ fontSize: 12, color: "#94A3B8", marginBottom: 16 }}>Configure daily targets per agent for Full Day and Half Day shifts</p>
            
            {/* Shift Type Toggle */}
            <div style={{ display: "flex", gap: 4, background: "#F8FAFC", borderRadius: 8, padding: 3, border: "1px solid #E2E8F0", marginBottom: 16, width: "fit-content" }}>
              {(["full_day", "half_day"] as const).map(s => (
                <button key={s} onClick={() => setShiftType(s)}
                  style={{ padding: "5px 16px", borderRadius: 6, border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer",
                    background: shiftType === s ? "#1E293B" : "transparent",
                    color: shiftType === s ? "white" : "#94A3B8" }}>
                  {s === "full_day" ? "Full Day" : "Half Day"}
                </button>
              ))}
            </div>

            {/* Target Cards Grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12, marginBottom: 16 }}>
              {TARGET_TYPES.map(tt => {
                const current = (targets.data ?? []).find((t: any) => t.target_type === tt.key && t.shift_type === shiftType);
                return (
                  <div key={tt.key} style={{ background: "#F8FAFC", borderRadius: 10, border: "1.5px solid #E2E8F0", padding: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                      <div>
                        <p style={{ fontSize: 12, fontWeight: 700, color: "#0F172A", margin: 0 }}>{tt.label}</p>
                        <p style={{ fontSize: 10, color: "#94A3B8", margin: "2px 0 0" }}>{tt.hint}</p>
                      </div>
                      <span style={{ fontSize: 10, background: "#E2E8F0", color: "#64748B", padding: "2px 6px", borderRadius: 4 }}>{tt.unit}</span>
                    </div>
                    <form onSubmit={async e => {
                      e.preventDefault();
                      const val = (e.currentTarget.querySelector("input") as HTMLInputElement).value;
                      await setTarget.mutateAsync({ target_type: tt.key, value: Number(val), shift_type: shiftType });
                    }} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input type="number" defaultValue={current?.value ?? ""} placeholder={tt.key === "connect_rate" ? "60" : tt.key === "attendance_points" ? "320" : "—"}
                        style={{ ...inputStyle, flex: 1, fontSize: 14, fontWeight: 700 }} required />
                      <button type="submit" style={{ padding: "6px 12px", borderRadius: 7, border: "none", background: "#1E293B", color: "white", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
                        Save
                      </button>
                    </form>
                    {current && (
                      <p style={{ fontSize: 10, color: "#10B981", marginTop: 6 }}>✓ Current: {current.value} {tt.unit}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          {targets.isLoading ? <Spinner /> : (
            <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", overflow: "hidden" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #F1F5F9", background: "#FAFAFA" }}>
                    {["Type", "Value", "Set On", ""].map(h => (
                      <th key={h} style={{ padding: "10px 16px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "#94A3B8", textAlign: "left" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(targets.data ?? []).map((t: any) => (
                    <tr key={t.id} style={{ borderBottom: "1px solid #F8FAFC" }}>
                      <td style={{ padding: "10px 16px", color: "#0F172A", fontWeight: 500 }}>{t.target_type}</td>
                      <td style={{ padding: "10px 16px", color: "#FF1493", fontWeight: 700 }}>{t.target_value}</td>
                      <td style={{ padding: "10px 16px", color: "#94A3B8" }}>{formatDate(t.updated_at)}</td>
                      <td style={{ padding: "10px 16px" }}>
                        <button style={{ fontSize: 11, color: "#EF4444", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "2px 8px", cursor: "pointer" }}>Remove</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* BLACKLIST TAB */}
      {activeTab === "blacklist" && (
        <div style={{ display: "grid", gap: 20, maxWidth: 600 }}>
          <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", padding: 20 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#0F172A", marginBottom: 16 }}>Add to Blacklist</p>
            <form onSubmit={async e => {
              e.preventDefault();
              await addBl.mutateAsync({ phone_number: phone });
              setPhone("");
            }} style={{ display: "flex", gap: 8 }}>
              <input placeholder="Phone number" value={phone} onChange={e => setPhone(e.target.value)} required
                style={{ ...inputStyle, flex: 1 }} />
              <button type="submit" style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#FF1493", color: "white", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                Add
              </button>
            </form>
          </div>
          {blacklist.isLoading ? <Spinner /> : (
            <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", overflow: "hidden" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #F1F5F9", background: "#FAFAFA" }}>
                    {["Phone Number", "Added On", ""].map(h => (
                      <th key={h} style={{ padding: "10px 16px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "#94A3B8", textAlign: "left" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(blacklist.data ?? []).map((b: any) => (
                    <tr key={b.phone_number} style={{ borderBottom: "1px solid #F8FAFC" }}>
                      <td style={{ padding: "10px 16px", color: "#0F172A", fontFamily: "monospace" }}>{b.phone_number}</td>
                      <td style={{ padding: "10px 16px", color: "#94A3B8" }}>{formatDate(b.created_at)}</td>
                      <td style={{ padding: "10px 16px" }}>
                        <button onClick={() => removeBl.mutate(b.phone_number)}
                          style={{ fontSize: 11, color: "#EF4444", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "2px 8px", cursor: "pointer" }}>
                          <Trash2 size={11} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {/* PERMISSIONS TAB */}
      {activeTab === "permissions" && (
        <div>
          <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", overflow: "hidden", boxShadow: "0 2px 8px rgba(0,0,0,0.05)", marginBottom: 16 }}>
            <div style={{ padding: "14px 20px", borderBottom: "1.5px solid #E2E8F0", background: "#FAFAFA", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <p style={{ fontSize: 13, fontWeight: 700, color: "#0F172A", margin: 0 }}>Role Permissions Matrix</p>
                <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 2 }}>Click checkboxes to toggle permissions per role</p>
              </div>
            </div>
            {allPerms && (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1.5px solid #E2E8F0", background: "#F8FAFC" }}>
                      <th style={{ padding: "10px 16px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "#94A3B8", textAlign: "left", width: 120 }}>Page</th>
                      <th style={{ padding: "10px 16px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "#94A3B8", textAlign: "left", width: 80 }}>Action</th>
                      {Object.entries(allPerms).map(([role, data]: [string, any]) => (
                        <th key={role} style={{ padding: "10px 16px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", textAlign: "center", whiteSpace: "nowrap",
                          color: data.level === 1 ? "#7C3AED" : data.level === 2 ? "#0EA5E9" : data.level === 3 ? "#F59E0B" : "#64748B" }}>
                          {role}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {["dashboard", "employees", "calls", "leads", "teams", "settings"].map((page, pi) => {
                      const actions = (page === "calls" || page === "leads") 
                        ? ["view", "export", "edit", "view_phone"]
                        : ["view", "export", "edit"];
                      return (
                      <>
                        {actions.map((action, ai) => (
                          <tr key={`${page}-${action}`} style={{ borderBottom: ai === actions.length - 1 ? "1.5px solid #E2E8F0" : "1px solid #F8FAFC", background: pi % 2 === 0 ? "white" : "#FAFAFA" }}>
                            {ai === 0 && (
                              <td rowSpan={actions.length} style={{ padding: "8px 16px", fontWeight: 700, color: "#0F172A", textTransform: "capitalize", borderRight: "1px solid #E2E8F0", verticalAlign: "middle" }}>
                                {page === "calls" ? "Call Log" : page.charAt(0).toUpperCase() + page.slice(1)}
                              </td>
                            )}
                            <td style={{ padding: "6px 16px", color: "#64748B", fontSize: 12, textTransform: "capitalize" }}>{action === "view_phone" ? "View Phone" : action}</td>
                            {Object.entries(allPerms).map(([role, data]: [string, any]) => {
                              const perm = data.pages[page];
                              const checked = perm?.[action] ?? false;
                              const isAdmin = data.level === 1;
                              return (
                                <td key={role} style={{ padding: "6px 16px", textAlign: "center" }}>
                                  <input type="checkbox" checked={checked} disabled={isAdmin}
                                    onChange={async (e) => {
                                      const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";
                                      const token = localStorage.getItem("cm_token");
                                      const newPerm = { ...perm, [action]: e.target.checked };
                                      await fetch(`${API}/users/permissions/${data.role_id}/${page}`, {
                                        method: "PUT",
                                        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
                                        body: JSON.stringify({ view: newPerm.view, export: newPerm.export, edit: newPerm.edit, view_phone: newPerm.view_phone })
                                      });
                                      refetchPerms();
                                    }}
                                    style={{ width: 16, height: 16, cursor: isAdmin ? "default" : "pointer", accentColor: "#FF1493" }}
                                  />
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div style={{ background: "#FFF0F7", borderRadius: 12, border: "1px solid #FFB3DE", padding: 16 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#FF1493", margin: "0 0 8px" }}>Default Password Policy</p>
            <p style={{ fontSize: 12, color: "#64748B", margin: 0 }}>New users: <code style={{ background: "#F1F5F9", padding: "1px 6px", borderRadius: 4 }}>LearningShala@123</code></p>
          </div>
        </div>
      )}
    </Layout>
  );
}
