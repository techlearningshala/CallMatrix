import { useState } from "react";
import { Trash2, Plus, Target, ShieldOff, Users, Key, Pencil, Eye, EyeOff } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import { useTargets, useSetTarget, useBlacklist, useAddBlacklist, useRemoveBlacklist, useTeams, useAllPermissions } from "../api/hooks";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { get, post, put, del } from "../api/client";
import { formatDate } from "../lib/utils";
import { useAuth } from "../lib/auth";
import { GroupPicker, useCustomGroups } from "../components/GroupPicker";

const TARGET_TYPES = [
  { label: "Daily Calls",        key: "daily_calls",       unit: "calls", hint: "Total calls per agent per day" },
  { label: "Connected Calls",    key: "connected_calls",   unit: "calls", hint: "Connected calls per agent per day" },
  { label: "Talk Time",          key: "talk_time",         unit: "min",   hint: "Talk time in minutes per agent per day" },
  { label: "Productive Calls",   key: "productive_calls",  unit: "calls", hint: "Productive calls per agent per day" },
  { label: "Connect Rate",       key: "connect_rate",      unit: "%",     hint: "Target connect rate percentage" },
  { label: "Attendance Points",  key: "attendance_points", unit: "pts",   hint: "Points needed for present (calls + talk mins)" },
];

const ROLE_CONFIG: Record<number, { label: string; color: string; bg: string }> = {
  1: { label: "Super Admin", color: "#7C3AED", bg: "rgba(124,58,237,0.10)" },
  2: { label: "Manager",     color: "#2563EB", bg: "rgba(37,99,235,0.10)"  },
  3: { label: "Team Lead",   color: "#F79009", bg: "rgba(247,144,9,0.10)"  },
  4: { label: "Agent",       color: "var(--muted)", bg: "var(--subtle)"    },
};

function useRoles() { return useQuery({ queryKey: ["roles"], queryFn: () => get<any[]>("/users/roles") }); }
function useUsers() { return useQuery({ queryKey: ["users"], queryFn: () => get<any[]>("/users") }); }
function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: any) => post<any>("/users", body), onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }) });
}
function useUpdateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: number; body: any }) => put(`/users/${id}`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] })
  });
}
function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: number) => del(`/users/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }) });
}

const inp: React.CSSProperties = {
  fontSize: 13, border: "1px solid var(--border)", borderRadius: "var(--r-md)",
  padding: "8px 12px", width: "100%", outline: "none",
  color: "var(--ink)", background: "var(--card)", boxSizing: "border-box" as const,
  fontFamily: "inherit",
};

function UserModal({ user, roles, teams, allUsers, onClose }: { user?: any; roles: any[]; teams: any[]; allUsers: any[]; onClose: () => void }) {
  const { user: currentUser } = useAuth();
  const canManageGroups = currentUser?.role_level === 1 || currentUser?.role_level === 2;
  const groups = useCustomGroups(canManageGroups);
  const [groupIds, setGroupIds] = useState<number[]>(user?.group_ids ?? []);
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
    e.preventDefault(); setError("");
    const body: any = { ...form, role_id: Number(form.role_id), team_id: form.team_id ? Number(form.team_id) : null, reporting_to: form.reporting_to ? Number(form.reporting_to) : null,
      ...(canManageGroups && groups.isSuccess ? { group_ids: groupIds } : {}) };
    if (isEdit) {
      if (body.team_id === (user.team_id ?? null)) delete body.team_id;
      if (body.reporting_to === (user.reporting_to ?? null)) delete body.reporting_to;
    }
    if (!body.password) delete body.password;
    try {
      if (isEdit) await update.mutateAsync({ id: user.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (err: any) {
      const msg = err?.message ?? "";
      try { const parsed = JSON.parse(msg.substring(msg.indexOf("{"))); setError(parsed.detail ?? msg); } catch { setError(msg || "Something went wrong."); }
    }
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-xl)", padding: 28, width: 500, boxShadow: "var(--shadow-lg)", maxHeight: "90vh", overflowY: "auto" }}>
        <h3 style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", marginBottom: 22 }}>{isEdit ? "Edit User" : "Add New User"}</h3>
        <form onSubmit={submit}>
          <div style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Full Name *</label><input style={{ ...inp, marginTop: 6 }} placeholder="Rahul Sharma" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required /></div>
              <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Email *</label><input style={{ ...inp, marginTop: 6 }} type="email" placeholder="rahul@learningshala.in" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required /></div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Role *</label>
                <select style={{ ...inp, marginTop: 6 }} value={form.role_id} onChange={e => setForm(f => ({ ...f, role_id: Number(e.target.value) }))}>
                  {roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </div>
              <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Team</label>
                <select style={{ ...inp, marginTop: 6 }} value={form.team_id} onChange={e => setForm(f => ({ ...f, team_id: e.target.value }))}>
                  <option value="">No Team</option>
                  {teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
            </div>
            {canManageGroups && <GroupPicker groups={groups.data ?? []} selected={groupIds} setSelected={setGroupIds} loading={groups.isPending} error={groups.isError} />}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Mobile Number</label><input style={{ ...inp, marginTop: 6 }} placeholder="+91XXXXXXXXXX" value={form.agent_number} onChange={e => setForm(f => ({ ...f, agent_number: e.target.value }))} /></div>
              <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>{isEdit ? "New Password" : "Password *"}</label>
                <div style={{ position: "relative", marginTop: 6 }}>
                  <input style={{ ...inp, paddingRight: 36 }} type={showPw ? "text" : "password"} placeholder={isEdit ? "Leave blank to keep" : "Min 8 characters"} value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} required={!isEdit} />
                  <button type="button" onClick={() => setShowPw(s => !s)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "var(--faint)" }}>
                    {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
              </div>
            </div>
            <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Reporting To</label>
              <select style={{ ...inp, marginTop: 6 }} value={form.reporting_to} onChange={e => setForm(f => ({ ...f, reporting_to: e.target.value }))}>
                <option value="">No Manager</option>
                {allUsers.filter((u: any) => u.role_level <= 4 && u.id !== user?.id).map((u: any) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role_name})</option>
                ))}
              </select>
            </div>
            {isEdit && (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input type="checkbox" id="active" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} style={{ width: 16, height: 16, accentColor: "var(--accent)" }} />
                <label htmlFor="active" style={{ fontSize: 13, color: "var(--ink)" }}>Active user</label>
              </div>
            )}
          </div>
          {error && <p style={{ fontSize: 12, color: "var(--red)", marginTop: 10, padding: "8px 12px", background: "var(--red-soft)", borderRadius: "var(--r-md)", border: "1px solid rgba(240,68,56,0.20)" }}>{error}</p>}
          <div style={{ display: "flex", gap: 8, marginTop: 22, justifyContent: "flex-end" }}>
            <button type="button" onClick={onClose} style={{ padding: "8px 18px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--subtle)", fontSize: 13, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>Cancel</button>
            <button type="submit" disabled={create.isPending || update.isPending || (canManageGroups && !groups.isSuccess)} style={{ padding: "8px 20px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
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
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-xl)", padding: 28, width: 380, boxShadow: "var(--shadow-lg)" }}>
        <h3 style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", marginBottom: 4 }}>Set Password</h3>
        <p style={{ fontSize: 13, color: "var(--muted)", marginBottom: 20 }}>for {user.name}</p>
        <form onSubmit={submit}>
          <div style={{ display: "grid", gap: 12 }}>
            <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>New Password</label>
              <div style={{ position: "relative", marginTop: 6 }}>
                <input style={{ ...inp, paddingRight: 36 }} type={showPw ? "text" : "password"} placeholder="Min 6 characters" value={password} onChange={e => setPassword(e.target.value)} required />
                <button type="button" onClick={() => setShowPw(s => !s)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", border: "none", background: "transparent", cursor: "pointer", color: "var(--faint)" }}>
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
            <div><label style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Confirm Password</label><input style={{ ...inp, marginTop: 6 }} type="password" placeholder="Repeat password" value={confirm} onChange={e => setConfirm(e.target.value)} required /></div>
            {error && <p style={{ fontSize: 12, color: "var(--red)" }}>{error}</p>}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 22, justifyContent: "flex-end" }}>
            <button type="button" onClick={onClose} style={{ padding: "8px 18px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--subtle)", fontSize: 13, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>Cancel</button>
            <button type="submit" style={{ padding: "8px 20px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Set Password</button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function Settings() {
  const qc = useQueryClient();
  const { user: me } = useAuth();
  const targets   = useTargets();
  const blacklist = useBlacklist();
  const setTarget = useSetTarget();
  const addBl     = useAddBlacklist();
  const removeBl  = useRemoveBlacklist();
  const { data: roles } = useRoles();
  const { data: allPerms, refetch: refetchPerms } = useAllPermissions();
  const [localPerms, setLocalPerms] = useState<any>(null);
  const effectivePerms = localPerms ?? allPerms;
  const { data: users, isLoading: usersLoading } = useUsers();
  const { data: teams } = useTeams();
  const deleteUser = useDeleteUser();

  const [activeTab, setActiveTab] = useState<"users"|"targets"|"blacklist"|"permissions">("users");
  const [shiftType, setShiftType] = useState<"full_day"|"half_day">("full_day");
  const [phone, setPhone] = useState("");
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [passwordUser, setPasswordUser] = useState<any>(null);
  const [confirmDelete, setConfirmDelete] = useState<any>(null);

  const isSuperAdmin = me?.role_level === 1;
  const allUsers = users ?? [];

  const tabs = [
    { key: "users",       label: "User Management", icon: Users,    show: isSuperAdmin },
    { key: "targets",     label: "Targets",          icon: Target,   show: true         },
    { key: "blacklist",   label: "Blacklist",         icon: ShieldOff, show: isSuperAdmin },
    { key: "permissions", label: "Permissions",       icon: Key,       show: isSuperAdmin },
  ].filter(t => t.show);

  const card: React.CSSProperties = { background: "var(--card)", borderRadius: "var(--r-lg)", border: "1px solid var(--border)", overflow: "hidden", boxShadow: "var(--shadow-sm)" };
  const thStyle: React.CSSProperties = { padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", background: "var(--subtle)", textAlign: "left", borderBottom: "1px solid var(--border)", whiteSpace: "nowrap" };
  const tdStyle: React.CSSProperties = { padding: "11px 16px", color: "var(--ink)", verticalAlign: "middle", borderBottom: "1px solid var(--border)" };

  return (
    <Layout>
      {showUserModal && <UserModal user={editingUser} roles={roles ?? []} teams={teams ?? []} allUsers={allUsers} onClose={() => { setShowUserModal(false); setEditingUser(null); }} />}
      {passwordUser && <SetPasswordModal user={passwordUser} onClose={() => setPasswordUser(null)} />}
      {confirmDelete && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-xl)", padding: 28, width: 380, textAlign: "center", boxShadow: "var(--shadow-lg)" }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: "var(--red-soft)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}><Trash2 size={20} color="var(--red)" /></div>
            <p style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", margin: 0 }}>Remove "{confirmDelete.name}"?</p>
            <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 8, marginBottom: 24 }}>This will delete their account permanently.</p>
            <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
              <button onClick={() => setConfirmDelete(null)} style={{ padding: "8px 20px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--subtle)", fontSize: 13, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>Cancel</button>
              <button onClick={async () => { await deleteUser.mutateAsync(confirmDelete.id); setConfirmDelete(null); }} style={{ padding: "8px 20px", borderRadius: "var(--r-md)", border: "none", background: "var(--red)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.5px" }}>Settings</h1>
          <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 2 }}>Manage users, targets and blacklist</p>
        </div>
        {activeTab === "users" && isSuperAdmin && (
          <button onClick={() => { setEditingUser(null); setShowUserModal(true); }}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 18px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", boxShadow: "0 4px 14px rgba(255,20,147,0.30)" }}>
            <Plus size={14} /> Add User
          </button>
        )}
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 2, background: "var(--subtle)", borderRadius: "var(--r-md)", padding: 3, border: "1px solid var(--border)", width: "fit-content", marginBottom: 24 }}>
        {tabs.map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key as any)} style={{
            display: "flex", alignItems: "center", gap: 6, padding: "6px 16px", borderRadius: 9, border: "none",
            fontSize: 13, fontWeight: activeTab === t.key ? 700 : 500, cursor: "pointer", fontFamily: "inherit",
            background: activeTab === t.key ? "var(--card)" : "transparent",
            color: activeTab === t.key ? "var(--ink)" : "var(--muted)",
            boxShadow: activeTab === t.key ? "var(--shadow-xs)" : "none", transition: "all 110ms",
          }}>
            <t.icon size={13} /> {t.label}
          </button>
        ))}
      </div>

      {/* ── USER MANAGEMENT ── */}
      {activeTab === "users" && (
        <div style={card}>
          {usersLoading ? <Spinner /> : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr>{["Name","Email","Role","Team","Mobile","Status","Actions"].map(h => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
                <tbody>
                  {allUsers.map((u: any) => {
                    const rc = ROLE_CONFIG[u.role_id] ?? ROLE_CONFIG[4];
                    return (
                      <tr key={u.id} style={{ transition: "background 100ms" }}
                        onMouseEnter={e => (e.currentTarget.style.background = "var(--card-hover)")}
                        onMouseLeave={e => (e.currentTarget.style.background = "")}>
                        <td style={{ ...tdStyle, fontWeight: 700 }}>{u.name}</td>
                        <td style={{ ...tdStyle, color: "var(--muted)" }}>{u.email}</td>
                        <td style={tdStyle}><span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 20, background: rc.bg, color: rc.color }}>{u.role_name}</span></td>
                        <td style={{ ...tdStyle, color: "var(--muted)" }}>{u.team_name ?? "—"}</td>
                        <td style={{ ...tdStyle, color: "var(--muted)", fontFamily: "'JetBrains Mono',monospace", fontSize: 12 }}>{u.agent_number ?? "—"}</td>
                        <td style={tdStyle}><span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 20, background: u.is_active ? "var(--green-soft)" : "var(--subtle)", color: u.is_active ? "var(--green)" : "var(--faint)" }}>{u.is_active ? "Active" : "Inactive"}</span></td>
                        <td style={tdStyle}>
                          <div style={{ display: "flex", gap: 5 }}>
                            <button onClick={() => { setEditingUser(u); setShowUserModal(true); }} style={{ fontSize: 11, color: "#0EA5E9", background: "rgba(14,165,233,0.08)", border: "1px solid rgba(14,165,233,0.25)", borderRadius: 6, padding: "3px 9px", cursor: "pointer", display: "flex", alignItems: "center", gap: 3, fontFamily: "inherit" }}><Pencil size={10} /> Edit</button>
                            <button onClick={() => setPasswordUser(u)} style={{ fontSize: 11, color: "#7C3AED", background: "rgba(124,58,237,0.08)", border: "1px solid rgba(124,58,237,0.25)", borderRadius: 6, padding: "3px 9px", cursor: "pointer", display: "flex", alignItems: "center", gap: 3, fontFamily: "inherit" }}><Key size={10} /> Password</button>
                            {String(u.id) !== String(me?.id) && (
                              <button onClick={() => setConfirmDelete(u)} style={{ fontSize: 11, color: "var(--red)", background: "var(--red-soft)", border: "1px solid rgba(240,68,56,0.20)", borderRadius: 6, padding: "3px 9px", cursor: "pointer", fontFamily: "inherit" }}>Remove</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── TARGETS ── */}
      {activeTab === "targets" && (
        <div style={{ display: "grid", gap: 20, maxWidth: 680 }}>
          <div style={{ ...card, padding: 20 }}>
            <p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>Set Performance Targets</p>
            <p style={{ fontSize: 12, color: "var(--muted)", marginBottom: 16 }}>Configure daily targets per agent for Full Day and Half Day shifts</p>
            <div style={{ display: "flex", gap: 2, background: "var(--subtle)", borderRadius: "var(--r-md)", padding: 3, border: "1px solid var(--border)", marginBottom: 16, width: "fit-content" }}>
              {(["full_day","half_day"] as const).map(s => (
                <button key={s} onClick={() => setShiftType(s)} style={{ padding: "5px 16px", borderRadius: 8, border: "none", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", background: shiftType === s ? "var(--ink)" : "transparent", color: shiftType === s ? "var(--canvas)" : "var(--muted)", transition: "all 110ms" }}>
                  {s === "full_day" ? "Full Day" : "Half Day"}
                </button>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
              {TARGET_TYPES.map(tt => {
                const current = (targets.data ?? []).find((t: any) => t.target_type === tt.key && t.shift_type === shiftType);
                return (
                  <div key={tt.key} style={{ background: "var(--subtle)", borderRadius: "var(--r-md)", border: "1px solid var(--border)", padding: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
                      <div>
                        <p style={{ fontSize: 12, fontWeight: 700, color: "var(--ink)", margin: 0 }}>{tt.label}</p>
                        <p style={{ fontSize: 10, color: "var(--muted)", margin: "2px 0 0" }}>{tt.hint}</p>
                      </div>
                      <span style={{ fontSize: 10, background: "var(--border)", color: "var(--muted)", padding: "2px 6px", borderRadius: 4 }}>{tt.unit}</span>
                    </div>
                    <form onSubmit={async e => {
                      e.preventDefault();
                      const val = (e.currentTarget.querySelector("input") as HTMLInputElement).value;
                      await setTarget.mutateAsync({ target_type: tt.key, value: Number(val) });
                    }} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      <input type="number" defaultValue={current?.value ?? ""} placeholder="—" style={{ ...inp, flex: 1, fontSize: 14, fontWeight: 700 }} required />
                      <button type="submit" style={{ padding: "6px 14px", borderRadius: "var(--r-md)", border: "none", background: "var(--ink)", color: "var(--canvas)", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>Save</button>
                    </form>
                    {current && <p style={{ fontSize: 10, color: "var(--green)", marginTop: 6 }}>✓ Current: {current.value} {tt.unit}</p>}
                  </div>
                );
              })}
            </div>
          </div>
          {targets.isLoading ? <Spinner /> : (
            <div style={card}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr>{["Type","Shift","Value","Set On",""].map(h => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
                <tbody>
                  {(targets.data ?? []).map((t: any) => (
                    <tr key={t.id} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ ...tdStyle, fontWeight: 600 }}>{t.target_type}</td>
                      <td style={{ ...tdStyle, color: "var(--muted)", fontSize: 12 }}>{t.shift_type ?? "full_day"}</td>
                      <td style={{ ...tdStyle, color: "var(--accent)", fontWeight: 700 }}>{t.target_value}</td>
                      <td style={{ ...tdStyle, color: "var(--muted)" }}>{formatDate(t.updated_at)}</td>
                      <td style={tdStyle}><button style={{ fontSize: 11, color: "var(--red)", background: "var(--red-soft)", border: "1px solid rgba(240,68,56,0.20)", borderRadius: 6, padding: "2px 8px", cursor: "pointer", fontFamily: "inherit" }}>Remove</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── BLACKLIST ── */}
      {activeTab === "blacklist" && (
        <div style={{ display: "grid", gap: 20, maxWidth: 600 }}>
          <div style={{ ...card, padding: 20 }}>
            <p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", marginBottom: 16 }}>Add to Blacklist</p>
            <form onSubmit={async e => { e.preventDefault(); await addBl.mutateAsync({ phone_number: phone }); setPhone(""); }} style={{ display: "flex", gap: 8 }}>
              <input placeholder="Phone number" value={phone} onChange={e => setPhone(e.target.value)} required style={{ ...inp, flex: 1 }} />
              <button type="submit" style={{ padding: "8px 18px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Add</button>
            </form>
          </div>
          {blacklist.isLoading ? <Spinner /> : (
            <div style={card}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead><tr>{["Phone Number","Added On",""].map(h => <th key={h} style={thStyle}>{h}</th>)}</tr></thead>
                <tbody>
                  {(blacklist.data ?? []).map((b: any) => (
                    <tr key={b.phone_number} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ ...tdStyle, fontFamily: "'JetBrains Mono',monospace", fontSize: 12 }}>{b.phone_number}</td>
                      <td style={{ ...tdStyle, color: "var(--muted)" }}>{formatDate(b.created_at)}</td>
                      <td style={tdStyle}><button onClick={() => removeBl.mutate(b.phone_number)} style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: "var(--r-sm)", border: "1px solid rgba(240,68,56,0.20)", background: "var(--red-soft)", color: "var(--red)", cursor: "pointer" }}><Trash2 size={12} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── PERMISSIONS ── */}
      {activeTab === "permissions" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={card}>
            <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", margin: 0 }}>Role Permissions Matrix</p>
              <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 3 }}>Click checkboxes to toggle permissions per role</p>
            </div>
            {effectivePerms && (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                      <th style={{ ...thStyle, width: 120 }}>Page</th>
                      <th style={{ ...thStyle, width: 90 }}>Action</th>
                      {Object.entries(effectivePerms).map(([role, data]: [string, any]) => (
                        <th key={role} style={{ ...thStyle, textAlign: "center",
                          color: data.level === 1 ? "#7C3AED" : data.level === 2 ? "#2563EB" : data.level === 3 ? "#F79009" : "var(--muted)" }}>
                          {role}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(Object.keys((effectivePerms as any)?.[Object.keys(effectivePerms ?? {})[0]]?.pages ?? {}) as string[]).sort().map((page, pi) => {
                      const actions = (page === "calls" || page === "leads" || page === "missed_calls") ? ["view","export","edit","view_phone"] : ["view","export","edit"];
                      return actions.map((action, ai) => (
                        <tr key={`${page}-${action}`} style={{
                          borderBottom: ai === actions.length - 1 ? "2px solid var(--border)" : "1px solid var(--border)",
                          background: pi % 2 === 0 ? "var(--card)" : "var(--subtle)",
                        }}>
                          {ai === 0 && (
                            <td rowSpan={actions.length} style={{ ...tdStyle, fontWeight: 700, borderRight: "1px solid var(--border)", verticalAlign: "middle", textTransform: "capitalize" }}>
                              {page === "calls" ? "Call Log" : page.charAt(0).toUpperCase() + page.slice(1)}
                            </td>
                          )}
                          <td style={{ ...tdStyle, color: "var(--muted)", fontSize: 12, textTransform: "capitalize" }}>{action === "view_phone" ? "View Phone" : action}</td>
                          {Object.entries(effectivePerms).map(([role, data]: [string, any]) => {
                            const perm = data.pages[page];
                            const checked = perm?.[action] ?? false;
                            const isAdmin = data.level === 1;
                            return (
                              <td key={role} style={{ ...tdStyle, textAlign: "center" }}>
                                <input type="checkbox" checked={checked} disabled={isAdmin}
                                  onChange={async e => {
                                    const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";
                                    const token = localStorage.getItem("cm_token");
                                    const newPerm = { ...perm, [action]: e.target.checked };
                                    setLocalPerms((prev: any) => { const p = prev ?? allPerms; return { ...p, [role]: { ...p[role], pages: { ...p[role].pages, [page]: newPerm } } }; });
                                    await fetch(`${API}/users/permissions/${data.role_id}/${page}`, {
                                      method: "PUT",
                                      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
                                      body: JSON.stringify({ view: newPerm.view, export: newPerm.export, edit: newPerm.edit, view_phone: newPerm.view_phone }),
                                    });
                                    qc.removeQueries({ queryKey: ["permissions-all"] });
                                    refetchPerms();
                                  }}
                                  style={{ width: 16, height: 16, cursor: isAdmin ? "default" : "pointer", accentColor: "var(--accent)" }}
                                />
                              </td>
                            );
                          })}
                        </tr>
                      ));
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <div style={{ background: "var(--accent-soft)", borderRadius: "var(--r-lg)", border: "1px solid var(--accent-mid)", padding: 16 }}>
            <p style={{ fontSize: 13, fontWeight: 700, color: "var(--accent)", margin: "0 0 6px" }}>Default Password Policy</p>
            <p style={{ fontSize: 12, color: "var(--muted)", margin: 0 }}>New users: <code style={{ background: "var(--subtle)", padding: "1px 7px", borderRadius: 5, fontSize: 12 }}>LearningShala@123</code></p>
          </div>
        </div>
      )}
    </Layout>
  );
}
