import { useState } from "react";
import { Plus, Trash2, UserPlus, UserMinus, ChevronDown, ChevronRight, Users, Pencil, Crown, Shield, User } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import { useTeams, useCreateTeam, useDeleteTeam, useAddMember, useRemoveMember } from "../api/hooks";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { get, post, put, del } from "../api/client";
import { GroupPicker, useCustomGroups } from "../components/GroupPicker";
import { useAuth } from "../lib/auth";

const ROLE_CONFIG: Record<number, { label: string; color: string; bg: string; icon: any }> = {
  1: { label: "Super Admin", color: "#7C3AED", bg: "rgba(124,58,237,0.10)", icon: Crown  },
  6: { label: "Admin",       color: "#DC2626", bg: "rgba(220,38,38,0.10)",  icon: Crown  },
  7: { label: "Director",    color: "#0891B2", bg: "rgba(8,145,178,0.10)",  icon: Crown  },
  2: { label: "Manager",     color: "#2563EB", bg: "rgba(37,99,235,0.10)",  icon: Shield },
  3: { label: "Team Lead",   color: "#F79009", bg: "rgba(247,144,9,0.10)",  icon: Shield },
  4: { label: "Agent",       color: "var(--muted)", bg: "var(--subtle)",    icon: User   },
  5: { label: "Operations",  color: "#10B981", bg: "rgba(16,185,129,0.10)", icon: Shield },
  8: { label: "Cross Auditor", color: "#9333EA", bg: "rgba(147,51,234,0.10)", icon: Shield },
};

function RoleBadge({ roleId, roleName }: { roleId: number; roleName: string }) {
  const cfg = ROLE_CONFIG[roleId] ?? Object.values(ROLE_CONFIG).find(c => c.label === roleName) ?? { ...ROLE_CONFIG[4], label: roleName ?? ROLE_CONFIG[4].label };
  return <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 20, background: cfg.bg, color: cfg.color }}>{cfg.label || roleName}</span>;
}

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

const inputStyle: React.CSSProperties = {
  fontSize: 13, border: "1px solid var(--border)", borderRadius: "var(--r-md)",
  padding: "8px 12px", width: "100%", outline: "none",
  color: "var(--ink)", background: "var(--card)", boxSizing: "border-box" as const, fontFamily: "inherit",
};

function ConfirmModal({ message, onConfirm, onCancel }: { message: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-xl)", padding: 28, width: 380, boxShadow: "var(--shadow-lg)", textAlign: "center" }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: "var(--red-soft)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}><Trash2 size={20} color="var(--red)" /></div>
        <p style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", margin: 0 }}>Are you sure?</p>
        <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 8, marginBottom: 24 }}>{message}</p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
          <button onClick={onCancel} style={{ padding: "8px 22px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--subtle)", fontSize: 13, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>Cancel</button>
          <button onClick={onConfirm} style={{ padding: "8px 22px", borderRadius: "var(--r-md)", border: "none", background: "var(--red)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>Remove</button>
        </div>
      </div>
    </div>
  );
}

function UserModal({ teams, roles, user, allUsers, onClose }: { teams: any[]; roles: any[]; user?: any; allUsers: any[]; onClose: () => void }) {
  const { user: currentUser } = useAuth();
  const canManageGroups = currentUser?.role_level === 1 || currentUser?.role_level === 2;
  const groups = useCustomGroups(canManageGroups);
  const [groupIds, setGroupIds] = useState<number[]>(user?.group_ids ?? []);
  const [form, setForm] = useState({
    name: user?.name ?? "", email: user?.email ?? "",
    role_id: user?.role_id ?? 4, team_id: user?.team_id ?? "",
    agent_number: user?.agent_number ?? "", is_active: user?.is_active ?? true,
    reporting_to: user?.reporting_to ?? "",
  });
  const create = useCreateUser();
  const update = useUpdateUser();
  const [error, setError] = useState("");
  const isEdit = !!user;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError("");
    const body: Record<string, unknown> = { ...form, role_id: Number(form.role_id), team_id: form.team_id ? Number(form.team_id) : null, reporting_to: form.reporting_to ? Number(form.reporting_to) : null,
      ...(canManageGroups && groups.isSuccess ? { group_ids: groupIds } : {}) };
    if (isEdit) {
      if (body.team_id === (user.team_id ?? null)) delete body.team_id;
      if (body.reporting_to === (user.reporting_to ?? null)) delete body.reporting_to;
    }
    try {
      if (isEdit) await update.mutateAsync({ id: user.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch { setError("Failed to save. Please try again."); }
  }

  const lbl: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-xl)", padding: 28, width: 500, boxShadow: "var(--shadow-lg)", maxHeight: "90vh", overflowY: "auto" }}>
        <h3 style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", marginBottom: 22 }}>{isEdit ? "Edit User" : "Add New User"}</h3>
        <form onSubmit={submit}>
          <div style={{ display: "grid", gap: 14 }}>
            <div><label style={lbl}>Full Name *</label><input style={{ ...inputStyle, marginTop: 6 }} placeholder="e.g. Rahul Sharma" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required /></div>
            <div><label style={lbl}>Email *</label><input type="email" style={{ ...inputStyle, marginTop: 6 }} placeholder="rahul@company.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required /></div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              <div><label style={lbl}>Role *</label><select style={{ ...inputStyle, marginTop: 6 }} value={form.role_id} onChange={e => setForm(f => ({ ...f, role_id: Number(e.target.value) }))}>{roles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></div>
              <div><label style={lbl}>Team</label><select style={{ ...inputStyle, marginTop: 6 }} value={form.team_id} onChange={e => setForm(f => ({ ...f, team_id: e.target.value }))}><option value="">No Team</option>{teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
            </div>
            {canManageGroups && <GroupPicker groups={groups.data ?? []} selected={groupIds} setSelected={setGroupIds} loading={groups.isPending} error={groups.isError} />}
            <div><label style={lbl}>Agent Phone</label><input style={{ ...inputStyle, marginTop: 6 }} placeholder="+91XXXXXXXXXX" value={form.agent_number} onChange={e => setForm(f => ({ ...f, agent_number: e.target.value }))} /></div>
            <div>
              <label style={lbl}>Reporting To</label>
              <select style={{ ...inputStyle, marginTop: 6 }} value={form.reporting_to} onChange={e => setForm(f => ({ ...f, reporting_to: e.target.value }))}>
                <option value="">No Manager</option>
                {allUsers.filter((u: any) => (u.role_level <= 4 || u.role_level === 25) && u.id !== user?.id).map((u: any) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role_name})</option>
                ))}
              </select>
              <p style={{ fontSize: 11, color: "var(--faint)", marginTop: 4 }}>Select the manager this user reports to</p>
            </div>
            {isEdit && (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input type="checkbox" id="active" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} style={{ width: 16, height: 16, accentColor: "var(--accent)" }} />
                <label htmlFor="active" style={{ fontSize: 13, color: "var(--ink)" }}>Active user</label>
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 22, justifyContent: "flex-end", alignItems: "center" }}>
            {error && <p style={{ fontSize: 12, color: "var(--red)", flex: 1 }}>{error}</p>}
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

function TeamModal({ teams, team, onClose }: { teams: any[]; team?: any; onClose: () => void }) {
  const [form, setForm] = useState({ name: team?.name ?? "", parent_id: team?.parent_id ?? "", description: team?.description ?? "" });
  const create = useCreateTeam();
  const qc = useQueryClient();
  const update = useMutation({
    mutationFn: (body: any) => fetch(`${import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001"}/teams/${team?.id}`, {
      method: "PUT", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${localStorage.getItem("cm_token")}` }, body: JSON.stringify(body),
    }).then(r => r.json()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teams"] }),
  });
  const isEdit = !!team;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { name: form.name, parent_id: form.parent_id ? Number(form.parent_id) : null, description: form.description || null };
    if (isEdit) await update.mutateAsync(body); else await create.mutateAsync(body);
    onClose();
  }

  const lbl: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.07em" };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-xl)", padding: 28, width: 440, boxShadow: "var(--shadow-lg)" }}>
        <h3 style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", marginBottom: 22 }}>{isEdit ? "Edit Team" : "Create New Team"}</h3>
        <form onSubmit={submit}>
          <div style={{ display: "grid", gap: 14 }}>
            <div><label style={lbl}>Team Name *</label><input style={{ ...inputStyle, marginTop: 6 }} placeholder="e.g. Team Alpha" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required /></div>
            <div><label style={lbl}>Parent Team (optional)</label>
              <select style={{ ...inputStyle, marginTop: 6 }} value={form.parent_id} onChange={e => setForm(f => ({ ...f, parent_id: e.target.value }))}>
                <option value="">None (Top Level)</option>
                {teams.filter(t => t.id !== team?.id).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div><label style={lbl}>Description</label><input style={{ ...inputStyle, marginTop: 6 }} placeholder="Optional description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 22, justifyContent: "flex-end" }}>
            <button type="button" onClick={onClose} style={{ padding: "8px 18px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--subtle)", fontSize: 13, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>Cancel</button>
            <button type="submit" style={{ padding: "8px 20px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>{isEdit ? "Save Changes" : "Create Team"}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TeamCard({ team, allTeams, users, onEdit, onConfirm }: { team: any; allTeams: any[]; users: any[]; onEdit: (t: any) => void; onConfirm: (msg: string, fn: () => void) => void }) {
  const [expanded, setExpanded] = useState(true);
  const [addingMember, setAddingMember] = useState(false);
  const [editingMember, setEditingMember] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [memberNum, setMemberNum] = useState("");
  const [memberName, setMemberName] = useState("");
  const deleteTeam = useDeleteTeam();
  const addMember = useAddMember(team.id);
  const removeMember = useRemoveMember(team.id);
  const subTeams = allTeams.filter(t => t.parent_id === team.id);
  const teamUsers = users.filter(u => u.team_id === team.id);
  const isTopLevel = !team.parent_id;

  async function submitMember(e: React.FormEvent) {
    e.preventDefault();
    await addMember.mutateAsync({ agent_name: memberName, agent_number: memberNum });
    setMemberNum(""); setMemberName(""); setAddingMember(false);
  }

  return (
    <div style={{ background: "var(--card)", border: `1px solid ${isTopLevel ? "var(--border)" : "var(--border)"}`, borderRadius: "var(--r-lg)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 18px", background: "var(--subtle)", borderBottom: expanded ? "1px solid var(--border)" : "none", cursor: "pointer" }}
        onClick={() => setExpanded(e => !e)}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {expanded ? <ChevronDown size={15} color="var(--faint)" /> : <ChevronRight size={15} color="var(--faint)" />}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", margin: 0 }}>{team.name}</p>
              {team.parent_name && <span style={{ fontSize: 11, color: "var(--faint)" }}>↳ {team.parent_name}</span>}
            </div>
            {team.description && <p style={{ fontSize: 12, color: "var(--muted)", margin: 0 }}>{team.description}</p>}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }} onClick={e => e.stopPropagation()}>
          <span style={{ fontSize: 11.5, color: "var(--muted)", background: "var(--card)", padding: "3px 10px", borderRadius: 20, border: "1px solid var(--border)" }}>
            {team.members.length} agents · {teamUsers.length} users
          </span>
          <button onClick={() => onEdit(team)} style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--card)", color: "var(--ink)", cursor: "pointer", fontSize: 12, fontFamily: "inherit", fontWeight: 600 }}>
            <Pencil size={11} /> Edit
          </button>
          <button onClick={() => onConfirm(`Delete team "${team.name}"?`, () => deleteTeam.mutate(team.id))}
            style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: "var(--r-md)", border: "1px solid rgba(240,68,56,0.20)", background: "var(--red-soft)", color: "var(--red)", cursor: "pointer", fontSize: 12, fontFamily: "inherit", fontWeight: 600 }}>
            <Trash2 size={11} /> Delete
          </button>
        </div>
      </div>

      {expanded && (
        <div style={{ padding: "16px 18px" }}>
          {/* Users */}
          {teamUsers.length > 0 && (
            <div style={{ marginBottom: 18 }}>
              <p style={{ fontSize: 10.5, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 10 }}>Users</p>
              <div style={{ display: "grid", gap: 6 }}>
                {teamUsers.map(u => (
                  <div key={u.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 14px", background: "var(--subtle)", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <p style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", margin: 0 }}>{u.name}</p>
                        <RoleBadge roleId={u.role_id} roleName={u.role_name} />
                      </div>
                      <p style={{ fontSize: 11.5, color: "var(--muted)", margin: 0 }}>{u.email}{u.agent_number ? ` · ${u.agent_number}` : ""}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Members */}
          <div style={{ marginBottom: 14 }}>
            <p style={{ fontSize: 10.5, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 10 }}>Team Members</p>
            {team.members.length === 0 && <p style={{ fontSize: 12.5, color: "var(--faint)" }}>No agents linked yet</p>}
            <div style={{ display: "grid", gap: 4 }}>
              {team.members.map((m: any) => (
                <div key={m.agent_name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", background: "var(--subtle)", borderRadius: "var(--r-md)", border: "1px solid var(--border)" }}>
                  {editingMember === m.agent_name ? (
                    <div style={{ display: "flex", gap: 6, flex: 1, alignItems: "center" }}>
                      <input value={editName} onChange={e => setEditName(e.target.value)}
                        style={{ fontSize: 12, border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: "3px 8px", flex: 1, outline: "none", background: "var(--card)", color: "var(--ink)", fontFamily: "inherit" }} />
                      <button onClick={async () => {
                        await removeMember.mutateAsync(m.agent_name);
                        await addMember.mutateAsync({ agent_name: editName, agent_number: m.agent_number });
                        setEditingMember(null);
                      }} style={{ padding: "3px 10px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>Save</button>
                      <button onClick={() => setEditingMember(null)} style={{ padding: "3px 8px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--subtle)", fontSize: 11, cursor: "pointer", fontFamily: "inherit", color: "var(--muted)" }}>Cancel</button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <span style={{ fontSize: 13, color: "var(--ink)", fontWeight: 500 }}>{m.agent_name ?? "—"}</span>
                        {m.agent_number && <span style={{ fontSize: 11.5, color: "var(--muted)", marginLeft: 10, fontFamily: "'JetBrains Mono',monospace" }}>{m.agent_number}</span>}
                      </div>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button onClick={() => { setEditingMember(m.agent_name); setEditName(m.agent_name); }} style={{ padding: "3px 6px", borderRadius: 4, border: "none", background: "transparent", color: "var(--faint)", cursor: "pointer" }}><Pencil size={12} /></button>
                        <button onClick={() => removeMember.mutate(m.agent_name)} style={{ padding: "3px 6px", borderRadius: 4, border: "none", background: "transparent", color: "var(--faint)", cursor: "pointer" }}><UserMinus size={13} /></button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
            {addingMember ? (
              <form onSubmit={submitMember} style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
                <input placeholder="Agent name * (must match exactly)" value={memberName} onChange={e => setMemberName(e.target.value)} required
                  style={{ fontSize: 12, border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: "6px 10px", flex: 1, minWidth: 140, background: "var(--card)", color: "var(--ink)", outline: "none", fontFamily: "inherit" }} />
                <input placeholder="Phone (optional)" value={memberNum} onChange={e => setMemberNum(e.target.value)}
                  style={{ fontSize: 12, border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: "6px 10px", flex: 1, minWidth: 120, background: "var(--card)", color: "var(--ink)", outline: "none", fontFamily: "inherit" }} />
                <button type="submit" style={{ padding: "6px 14px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 12, cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>Add</button>
                <button type="button" onClick={() => setAddingMember(false)} style={{ padding: "6px 12px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--subtle)", fontSize: 12, color: "var(--muted)", cursor: "pointer", fontFamily: "inherit" }}>Cancel</button>
              </form>
            ) : (
              <button onClick={() => setAddingMember(true)} style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 10, fontSize: 12.5, color: "var(--accent)", background: "transparent", border: "none", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
                <UserPlus size={13} /> Add member
              </button>
            )}
          </div>

          {subTeams.length > 0 && (
            <div>
              <p style={{ fontSize: 10.5, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 10 }}>Sub-teams</p>
              <div style={{ display: "grid", gap: 8, paddingLeft: 16, borderLeft: "2px solid var(--border)" }}>
                {subTeams.map(sub => <TeamCard key={sub.id} team={sub} allTeams={allTeams} users={users} onEdit={onEdit} onConfirm={onConfirm} />)}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function Teams() {
  const { user: currentUser } = useAuth();
  const canManageUsers = currentUser?.role_level === 1 || currentUser?.role_level === 2;
  const { data: teams, isLoading } = useTeams();
  const { data: roles } = useRoles();
  const { data: users } = useUsers();
  const deleteUser = useDeleteUser();
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState<any>(null);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"teams"|"users">("teams");
  const [confirmModal, setConfirmModal] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const showConfirm = (message: string, onConfirm: () => void) => setConfirmModal({ message, onConfirm });

  const allTeams = teams ?? [];
  const allUsers = users ?? [];
  const topLevelTeams = allTeams.filter((t: any) => !t.parent_id);

  const thStyle: React.CSSProperties = { padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", background: "var(--subtle)", textAlign: "left", borderBottom: "1px solid var(--border)", whiteSpace: "nowrap" };
  const tdStyle: React.CSSProperties = { padding: "11px 16px", color: "var(--ink)", verticalAlign: "middle", borderBottom: "1px solid var(--border)" };

  return (
    <Layout>
      {confirmModal && <ConfirmModal message={confirmModal.message} onConfirm={() => { confirmModal.onConfirm(); setConfirmModal(null); }} onCancel={() => setConfirmModal(null)} />}
      {showTeamModal && <TeamModal teams={allTeams} team={editingTeam} onClose={() => { setShowTeamModal(false); setEditingTeam(null); }} />}
      {showUserModal && <UserModal teams={allTeams} roles={roles ?? []} user={editingUser} allUsers={allUsers} onClose={() => { setShowUserModal(false); setEditingUser(null); }} />}

      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.5px" }}>Teams & Users</h1>
          <p style={{ fontSize: 13, color: "var(--muted)", margin: "3px 0 0" }}>Manage org structure, roles and permissions</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {canManageUsers && <button onClick={() => { setEditingUser(null); setShowUserModal(true); }}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--card)", fontSize: 13, fontWeight: 700, color: "var(--ink)", cursor: "pointer", fontFamily: "inherit" }}>
            <UserPlus size={14} /> Add User
          </button>}
          <button onClick={() => { setEditingTeam(null); setShowTeamModal(true); }}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 18px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", boxShadow: "0 4px 14px rgba(255,20,147,0.30)" }}>
            <Plus size={14} /> Create Team
          </button>
        </div>
      </div>

      {/* Role legend */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        {Object.entries(ROLE_CONFIG).map(([id, cfg]) => {
          const Icon = cfg.icon;
          return (
            <span key={id} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 700, color: cfg.color, background: cfg.bg, padding: "4px 12px", borderRadius: 20 }}>
              <Icon size={11} /> {cfg.label}
            </span>
          );
        })}
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3, width: "fit-content", marginBottom: 22 }}>
        {(["teams","users"] as const).map(t => (
          <button key={t} onClick={() => setActiveTab(t)} style={{
            padding: "6px 20px", borderRadius: 9, border: "none", fontSize: 13,
            fontWeight: activeTab === t ? 700 : 500, fontFamily: "inherit", cursor: "pointer", textTransform: "capitalize",
            background: activeTab === t ? "var(--card)" : "transparent",
            color: activeTab === t ? "var(--ink)" : "var(--muted)",
            boxShadow: activeTab === t ? "var(--shadow-xs)" : "none", transition: "all 110ms",
          }}>{t}</button>
        ))}
      </div>

      {isLoading ? <Spinner /> : activeTab === "teams" ? (
        <div style={{ display: "grid", gap: 14 }}>
          {topLevelTeams.length === 0 ? (
            <div style={{ textAlign: "center", padding: "60px 20px", color: "var(--faint)" }}>
              <Users size={40} style={{ margin: "0 auto 14px", opacity: 0.3, display: "block" }} />
              <p style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>No teams yet</p>
              <p style={{ fontSize: 13, marginTop: 6 }}>Click "Create Team" to get started</p>
            </div>
          ) : topLevelTeams.map((team: any) => (
            <TeamCard key={team.id} team={team} allTeams={allTeams} users={allUsers} onEdit={t => { setEditingTeam(t); setShowTeamModal(true); }} onConfirm={showConfirm} />
          ))}
        </div>
      ) : (
        <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>{["Name","Email","Role","Reporting To","Team","Agent Number","Status","Actions"].map(h => <th key={h} style={thStyle}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {allUsers.map((u: any) => (
                  <tr key={u.id} style={{ transition: "background 100ms" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--card-hover)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "")}>
                    <td style={{ ...tdStyle, fontWeight: 700 }}>{u.name}</td>
                    <td style={{ ...tdStyle, color: "var(--muted)" }}>{u.email}</td>
                    <td style={tdStyle}><RoleBadge roleId={u.role_id} roleName={u.role_name} /></td>
                    <td style={{ ...tdStyle, color: "var(--muted)", fontSize: 12 }}>{u.reporting_to_name ?? "—"}</td>
                    <td style={{ ...tdStyle, color: "var(--muted)" }}>{u.team_name ?? "—"}</td>
                    <td style={{ ...tdStyle, color: "var(--muted)", fontFamily: "'JetBrains Mono',monospace", fontSize: 12 }}>{u.agent_number ?? "—"}</td>
                    <td style={tdStyle}>
                      <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 20,
                        background: u.is_active ? "var(--green-soft)" : "var(--subtle)",
                        color: u.is_active ? "var(--green)" : "var(--faint)" }}>
                        {u.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td style={tdStyle}>
                      {canManageUsers && <div style={{ display: "flex", gap: 6 }}>
                        <button onClick={() => { setEditingUser(u); setShowUserModal(true); }}
                          style={{ fontSize: 12, fontWeight: 600, padding: "4px 12px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", background: "var(--subtle)", color: "var(--ink)", cursor: "pointer", fontFamily: "inherit", display: "flex", alignItems: "center", gap: 4 }}>
                          <Pencil size={10} /> Edit
                        </button>
                        <button onClick={() => showConfirm(`Remove "${u.name}"?`, () => deleteUser.mutate(u.id))}
                          style={{ fontSize: 12, fontWeight: 600, padding: "4px 12px", borderRadius: "var(--r-sm)", border: "1px solid rgba(240,68,56,0.20)", background: "var(--red-soft)", color: "var(--red)", cursor: "pointer", fontFamily: "inherit" }}>Remove</button>
                      </div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Layout>
  );
}
