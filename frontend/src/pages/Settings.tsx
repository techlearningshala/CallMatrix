import { useState } from "react";
import { Trash2, Plus, Target, ShieldOff, Users, Key, Pencil, Eye, EyeOff } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import { useTargets, useSetTarget, useBlacklist, useAddBlacklist, useRemoveBlacklist, useTeams } from "../api/hooks";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { get, post, del } from "../api/client";
import { formatDate } from "../lib/utils";
import { useAuth } from "../lib/auth";

const TARGET_TYPES = ["Daily Calls", "Connected Calls", "Talk Time (min)", "Productive Calls"];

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
  const create = useCreateUser();
  const update = useUpdateUser();
  const isEdit = !!user;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body: any = {
      ...form,
      role_id: Number(form.role_id),
      team_id: form.team_id ? Number(form.team_id) : null,
      reporting_to: form.reporting_to ? Number(form.reporting_to) : null,
    };
    if (!body.password) delete body.password;
    if (isEdit) await update.mutateAsync({ id: user.id, body });
    else await create.mutateAsync(body);
    onClose();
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
  const { data: users, isLoading: usersLoading } = useUsers();
  const { data: teams } = useTeams();
  const deleteUser = useDeleteUser();

  const [activeTab, setActiveTab] = useState<"users" | "targets" | "blacklist" | "permissions">("users");
  const [targetType, setTargetType] = useState(TARGET_TYPES[0]);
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
            <p style={{ fontSize: 13, fontWeight: 600, color: "#0F172A", marginBottom: 16 }}>Set Performance Target</p>
            <form onSubmit={async e => {
              e.preventDefault();
              await setTarget.mutateAsync({ target_type: targetType, value: Number(targetValue) });
              setTargetValue("");
            }} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select value={targetType} onChange={e => setTargetType(e.target.value)}
                style={{ ...inputStyle, width: "auto", flex: 1, minWidth: 180 }}>
                {TARGET_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
              <input type="number" placeholder="Value" value={targetValue} onChange={e => setTargetValue(e.target.value)} required
                style={{ ...inputStyle, width: 100 }} />
              <button type="submit" style={{ padding: "8px 16px", borderRadius: 8, border: "none", background: "#FF1493", color: "white", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                Set
              </button>
            </form>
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
        <div style={{ maxWidth: 700 }}>
          <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", overflow: "hidden", boxShadow: "0 2px 8px rgba(0,0,0,0.05)" }}>
            <div style={{ padding: "14px 20px", borderBottom: "1.5px solid #E2E8F0", background: "#FAFAFA" }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: "#0F172A", margin: 0 }}>Role Permissions Matrix</p>
              <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 2 }}>What each role can see and do</p>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1.5px solid #E2E8F0", background: "#F8FAFC" }}>
                  {["Feature", "Super Admin", "Manager", "Team Lead", "Agent"].map(h => (
                    <th key={h} style={{ padding: "10px 16px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "#94A3B8", textAlign: "left" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  { feature: "Dashboard", sa: "All teams", mg: "Own team only", tl: "Own team only", ag: "Own calls" },
                  { feature: "Employees", sa: "All agents", mg: "Own team", tl: "Own team", ag: "Self only" },
                  { feature: "Call Log",  sa: "All calls",  mg: "Own team", tl: "Own team", ag: "Own calls" },
                  { feature: "Leads",     sa: "All leads",  mg: "Own team", tl: "Own team", ag: "Own leads" },
                  { feature: "Teams",     sa: "Full CRUD",  mg: "View only", tl: "View only", ag: "No access" },
                  { feature: "Settings",  sa: "Full access", mg: "Targets only", tl: "No access", ag: "No access" },
                  { feature: "User Mgmt", sa: "Full CRUD",  mg: "No access", tl: "No access", ag: "No access" },
                ].map((row, i) => (
                  <tr key={row.feature} style={{ borderBottom: "1px solid #F8FAFC", background: i % 2 === 0 ? "white" : "#FAFAFA" }}>
                    <td style={{ padding: "10px 16px", fontWeight: 600, color: "#0F172A" }}>{row.feature}</td>
                    <td style={{ padding: "10px 16px", color: "#7C3AED", fontSize: 12 }}>{row.sa}</td>
                    <td style={{ padding: "10px 16px", color: "#0EA5E9", fontSize: 12 }}>{row.mg}</td>
                    <td style={{ padding: "10px 16px", color: "#F59E0B", fontSize: 12 }}>{row.tl}</td>
                    <td style={{ padding: "10px 16px", color: "#64748B", fontSize: 12 }}>{row.ag}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ background: "#FFF0F7", borderRadius: 12, border: "1px solid #FFB3DE", padding: 16, marginTop: 16 }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: "#FF1493", margin: "0 0 8px" }}>Default Password Policy</p>
            <p style={{ fontSize: 12, color: "#64748B", margin: 0 }}>New users are created with default password: <code style={{ background: "#F1F5F9", padding: "1px 6px", borderRadius: 4, fontFamily: "monospace" }}>LearningShala@123</code></p>
            <p style={{ fontSize: 12, color: "#64748B", margin: "4px 0 0" }}>Admins can change any user password from the User Management tab.</p>
          </div>
        </div>
      )}
    </Layout>
  );
}
