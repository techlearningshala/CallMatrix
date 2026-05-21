function ConfirmModal({ message, onConfirm, onCancel }: { message: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 100, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "white", borderRadius: 16, padding: 28, width: 380, boxShadow: "0 20px 60px rgba(0,0,0,0.15)", textAlign: "center" }}>
        <div style={{ width: 48, height: 48, borderRadius: 12, background: "#FEF2F2", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px" }}>
          <svg width="22" height="22" fill="none" viewBox="0 0 24 24"><path stroke="#EF4444" strokeWidth="2" strokeLinecap="round" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>
        </div>
        <p style={{ fontSize: 15, fontWeight: 600, color: "#0F172A", margin: 0 }}>Are you sure?</p>
        <p style={{ fontSize: 13, color: "#64748B", marginTop: 8, marginBottom: 24 }}>{message}</p>
        <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
          <button onClick={onCancel} style={{ padding: "8px 24px", borderRadius: 8, border: "1px solid #E2E8F0", background: "white", fontSize: 13, color: "#64748B", cursor: "pointer", fontWeight: 500 }}>Cancel</button>
          <button onClick={onConfirm} style={{ padding: "8px 24px", borderRadius: 8, border: "none", background: "#EF4444", color: "white", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Remove</button>
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import { Plus, Trash2, UserPlus, UserMinus, ChevronDown, ChevronRight, Users, Shield, Crown, User, Pencil } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import { useTeams, useCreateTeam, useDeleteTeam, useAddMember, useRemoveMember } from "../api/hooks";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { get, post, del } from "../api/client";


const ROLE_CONFIG: Record<number, { label: string; color: string; bg: string; icon: any }> = {
  1: { label: "Super Admin", color: "#7C3AED", bg: "#F5F3FF", icon: Crown },
  2: { label: "Manager",     color: "#0EA5E9", bg: "#F0F9FF", icon: Shield },
  3: { label: "Team Lead",   color: "#F59E0B", bg: "#FFFBEB", icon: Users },
  4: { label: "Agent",       color: "#64748B", bg: "#F8FAFC", icon: User },
};

function RoleBadge({ roleId, roleName }: { roleId: number; roleName: string }) {
  const cfg = ROLE_CONFIG[roleId] ?? { label: roleName, color: "#64748B", bg: "#F8FAFC", icon: User };
  const Icon = cfg.icon;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 600,
      color: cfg.color, background: cfg.bg, padding: "2px 8px", borderRadius: 20, border: `1px solid ${cfg.color}20` }}>
      <Icon size={10} /> {cfg.label}
    </span>
  );
}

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
    mutationFn: ({ id, body }: { id: number; body: any }) => fetch(`${import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001"}/users/${id}`, {
      method: "PUT", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${localStorage.getItem("cm_token")}` }, body: JSON.stringify(body)
    }).then(r => r.json()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] })
  });
}
function useDeleteUser() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: number) => del(`/users/${id}`), onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }) });
}

const inputStyle: React.CSSProperties = { fontSize: 13, border: "1px solid #E2E8F0", borderRadius: 8, padding: "8px 12px", width: "100%", outline: "none", color: "#0F172A", boxSizing: "border-box" };

function UserModal({ teams, roles, user, allUsers, onClose }: { teams: any[]; roles: any[]; user?: any; allUsers: any[]; onClose: () => void }) {
  const [form, setForm] = useState({
    name: user?.name ?? "", email: user?.email ?? "",
    role_id: user?.role_id ?? 4, team_id: user?.team_id ?? "",
    agent_number: user?.agent_number ?? "", is_active: user?.is_active ?? true,
    reporting_to: user?.reporting_to ?? "",
  });
  const create = useCreateUser();
  const [error, setError] = useState("");
  const update = useUpdateUser();
  const isEdit = !!user;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const body = { ...form, role_id: Number(form.role_id), team_id: form.team_id ? Number(form.team_id) : null, reporting_to: form.reporting_to ? Number(form.reporting_to) : null };
    try {
      if (isEdit) await update.mutateAsync({ id: user.id, body });
      else await create.mutateAsync(body);
      onClose();
    } catch (err: any) {
      try { setError(JSON.parse(err.message.substring(err.message.indexOf("{"))).detail); }
      catch { setError("Failed to save. Please try again."); }
    }
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "white", borderRadius: 16, padding: 24, width: 480, boxShadow: "0 20px 60px rgba(0,0,0,0.15)" }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0F172A", marginBottom: 20 }}>{isEdit ? "Edit User" : "Add New User"}</h3>
        <form onSubmit={submit}>
          <div style={{ display: "grid", gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Full Name *</label>
              <input style={{ ...inputStyle, marginTop: 6 }} placeholder="e.g. Rahul Sharma" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Email *</label>
              <input style={{ ...inputStyle, marginTop: 6 }} type="email" placeholder="rahul@learningshala.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} required />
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
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Agent Phone Number</label>
              <input style={{ ...inputStyle, marginTop: 6 }} placeholder="+91XXXXXXXXXX" value={form.agent_number} onChange={e => setForm(f => ({ ...f, agent_number: e.target.value }))} />
              
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Reporting To</label>
              <select style={{ ...inputStyle, marginTop: 6 }} value={form.reporting_to} onChange={e => setForm(f => ({ ...f, reporting_to: e.target.value }))}>
                <option value="">No Manager</option>
                {allUsers.filter((u: any) => u.role_level <= 4 && u.id !== user?.id).map((u: any) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.role_name})</option>
                ))}
              </select>
              <p style={{ fontSize: 11, color: "#94A3B8", marginTop: 4 }}>Select the manager this user reports to</p>
            </div>
            {isEdit && (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <input type="checkbox" id="active" checked={form.is_active} onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))} />
                <label htmlFor="active" style={{ fontSize: 13, color: "#334155" }}>Active user</label>
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 20, justifyContent: "flex-end" }}>
            {error && <p style={{ fontSize: 12, color: "#EF4444", padding: "6px 10px", background: "#FEF2F2", borderRadius: 6, border: "1px solid #FECACA", flex: 1 }}>{error}</p>}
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

function TeamModal({ teams, team, onClose }: { teams: any[]; team?: any; onClose: () => void }) {
  const [form, setForm] = useState({ name: team?.name ?? "", parent_id: team?.parent_id ?? "", description: team?.description ?? "" });
  const create = useCreateTeam();
  const qc = useQueryClient();
  const update = useMutation({
    mutationFn: (body: any) => fetch(`${import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001"}/teams/${team?.id}`, {
      method: "PUT", headers: { "Content-Type": "application/json", "Authorization": `Bearer ${localStorage.getItem("cm_token")}` }, body: JSON.stringify(body)
    }).then(r => r.json()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teams"] })
  });
  const isEdit = !!team;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { name: form.name, parent_id: form.parent_id ? Number(form.parent_id) : null, description: form.description || null };
    if (isEdit) await update.mutateAsync(body);
    else await create.mutateAsync(body);
    onClose();
  }

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.4)", zIndex: 50, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ background: "white", borderRadius: 16, padding: 24, width: 420, boxShadow: "0 20px 60px rgba(0,0,0,0.15)" }}>
        <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0F172A", marginBottom: 20 }}>{isEdit ? "Edit Team" : "Create New Team"}</h3>
        <form onSubmit={submit}>
          <div style={{ display: "grid", gap: 12 }}>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Team Name *</label>
              <input style={{ ...inputStyle, marginTop: 6 }} placeholder="e.g. Team Utkarsh" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Parent Team (optional)</label>
              <select style={{ ...inputStyle, marginTop: 6 }} value={form.parent_id} onChange={e => setForm(f => ({ ...f, parent_id: e.target.value }))}>
                <option value="">None (Top Level)</option>
                {teams.filter(t => t.id !== team?.id).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Description</label>
              <input style={{ ...inputStyle, marginTop: 6 }} placeholder="Optional description" value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 20, justifyContent: "flex-end" }}>
            <button type="button" onClick={onClose} style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #E2E8F0", background: "white", fontSize: 13, color: "#64748B", cursor: "pointer" }}>Cancel</button>
            <button type="submit" style={{ padding: "8px 20px", borderRadius: 8, border: "none", background: "#FF1493", color: "white", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
              {isEdit ? "Save Changes" : "Create"}
            </button>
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
    <div style={{ border: `1.5px solid ${isTopLevel ? "#E2E8F0" : "#F1F5F9"}`, borderRadius: 12, background: "white", overflow: "hidden",
      boxShadow: isTopLevel ? "0 2px 8px rgba(0,0,0,0.06)" : "0 1px 3px rgba(0,0,0,0.04)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px",
        background: isTopLevel ? "#FAFAFA" : "white", borderBottom: expanded ? "1px solid #F1F5F9" : "none", cursor: "pointer" }}
        onClick={() => setExpanded(e => !e)}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {expanded ? <ChevronDown size={16} color="#94A3B8" /> : <ChevronRight size={16} color="#94A3B8" />}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <p style={{ fontSize: 14, fontWeight: 700, color: "#0F172A", margin: 0 }}>{team.name}</p>
              {team.parent_name && <span style={{ fontSize: 11, color: "#94A3B8" }}>↳ {team.parent_name}</span>}
            </div>
            {team.description && <p style={{ fontSize: 12, color: "#94A3B8", margin: 0 }}>{team.description}</p>}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }} onClick={e => e.stopPropagation()}>
          <span style={{ fontSize: 11, color: "#94A3B8", background: "#F8FAFC", padding: "2px 8px", borderRadius: 6, border: "1px solid #E2E8F0" }}>
            {team.members.length} agents · {teamUsers.length} users
          </span>
          <button onClick={() => onEdit(team)}
            style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid #E2E8F0", background: "white", color: "#64748B", cursor: "pointer", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
            <Pencil size={11} /> Edit
          </button>
          <button onClick={() => { onConfirm(`Delete team "${team.name}"?`, () => deleteTeam.mutate(team.id)); }}
            style={{ padding: "4px 10px", borderRadius: 6, border: "1px solid #FEE2E2", background: "#FEF2F2", color: "#EF4444", cursor: "pointer", fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}>
            <Trash2 size={11} /> Delete
          </button>
        </div>
      </div>

      {expanded && (
        <div style={{ padding: "12px 16px" }}>
          {teamUsers.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <p style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Users</p>
              <div style={{ display: "grid", gap: 6 }}>
                {teamUsers.map(u => (
                  <div key={u.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "8px 12px", background: "#F8FAFC", borderRadius: 8, border: "1px solid #F1F5F9" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <p style={{ fontSize: 13, fontWeight: 600, color: "#0F172A", margin: 0 }}>{u.name}</p>
                        <RoleBadge roleId={u.role_id} roleName={u.role_name} />
                      </div>
                      <p style={{ fontSize: 11, color: "#94A3B8", margin: 0 }}>{u.email}{u.agent_number ? ` · ${u.agent_number}` : ""}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginBottom: 12 }}>
            <p style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Team Members</p>
            {team.members.length === 0 && <p style={{ fontSize: 12, color: "#CBD5E1", margin: 0 }}>No agents linked yet</p>}
            <div style={{ display: "grid", gap: 4 }}>
              {team.members.map((m: any) => (
                <div key={m.agent_name} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "6px 10px", background: "#F8FAFC", borderRadius: 6 }}>
                  {editingMember === m.agent_name ? (
                    <div style={{ display: "flex", gap: 6, flex: 1, alignItems: "center" }}>
                      <input value={editName} onChange={e => setEditName(e.target.value)}
                        style={{ fontSize: 12, border: "1px solid #E2E8F0", borderRadius: 6, padding: "3px 8px", flex: 1, outline: "none" }} />
                      <button onClick={async () => {
                        await removeMember.mutateAsync(m.agent_name);
                        await addMember.mutateAsync({ agent_name: editName, agent_number: m.agent_number });
                        setEditingMember(null);
                      }} style={{ padding: "3px 8px", borderRadius: 6, border: "none", background: "#FF1493", color: "white", fontSize: 11, cursor: "pointer" }}>Save</button>
                      <button onClick={() => setEditingMember(null)} style={{ padding: "3px 8px", borderRadius: 6, border: "1px solid #E2E8F0", background: "white", fontSize: 11, cursor: "pointer" }}>Cancel</button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <span style={{ fontSize: 13, color: "#334155", fontWeight: 500 }}>{m.agent_name ?? "—"}</span>
                        {m.agent_number && <span style={{ fontSize: 11, color: "#94A3B8", marginLeft: 8, fontFamily: "monospace" }}>{m.agent_number}</span>}
                      </div>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button onClick={() => { setEditingMember(m.agent_name); setEditName(m.agent_name); }}
                          style={{ padding: "2px 6px", borderRadius: 4, border: "none", background: "transparent", color: "#94A3B8", cursor: "pointer" }}>
                          <Pencil size={12} />
                        </button>
                        <button onClick={() => removeMember.mutate(m.agent_name)}
                          style={{ padding: "2px 6px", borderRadius: 4, border: "none", background: "transparent", color: "#94A3B8", cursor: "pointer" }}>
                          <UserMinus size={13} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
            {addingMember ? (
              <form onSubmit={submitMember} style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                <input placeholder="Agent name * (must match exactly)" value={memberName} onChange={e => setMemberName(e.target.value)} required
                  style={{ fontSize: 12, border: "1px solid #E2E8F0", borderRadius: 6, padding: "5px 10px", flex: 1, minWidth: 140, outline: "none" }} />
                <input placeholder="Phone (optional)" value={memberNum} onChange={e => setMemberNum(e.target.value)}
                  style={{ fontSize: 12, border: "1px solid #E2E8F0", borderRadius: 6, padding: "5px 10px", flex: 1, minWidth: 120, outline: "none" }} />
                <button type="submit" style={{ padding: "5px 12px", borderRadius: 6, border: "none", background: "#FF1493", color: "white", fontSize: 12, cursor: "pointer" }}>Add</button>
                <button type="button" onClick={() => setAddingMember(false)} style={{ padding: "5px 10px", borderRadius: 6, border: "1px solid #E2E8F0", background: "white", fontSize: 12, color: "#64748B", cursor: "pointer" }}>Cancel</button>
              </form>
            ) : (
              <button onClick={() => setAddingMember(true)}
                style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 8, fontSize: 12, color: "#FF1493", background: "transparent", border: "none", cursor: "pointer", fontWeight: 500 }}>
                <UserPlus size={13} /> Add member
              </button>
            )}
          </div>

          {subTeams.length > 0 && (
            <div>
              <p style={{ fontSize: 11, fontWeight: 600, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>Sub-teams</p>
              <div style={{ display: "grid", gap: 8, paddingLeft: 16, borderLeft: "2px solid #F1F5F9" }}>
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
  const { data: teams, isLoading } = useTeams();
  const { data: roles } = useRoles();
  const { data: users } = useUsers();
  const deleteUser = useDeleteUser();
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingTeam, setEditingTeam] = useState<any>(null);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<"teams" | "users">("teams");
  const [confirmModal, setConfirmModal] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const showConfirm = (message: string, onConfirm: () => void) => setConfirmModal({ message, onConfirm });

  const allTeams = teams ?? [];
  const allUsers = users ?? [];
  const topLevelTeams = allTeams.filter((t: any) => !t.parent_id);

  function openEditTeam(team: any) { setEditingTeam(team); setShowTeamModal(true); }
  function openEditUser(user: any) { setEditingUser(user); setShowUserModal(true); }
  function closeTeamModal() { setShowTeamModal(false); setEditingTeam(null); }
  function closeUserModal() { setShowUserModal(false); setEditingUser(null); }

  return (
    <Layout>
      {confirmModal && <ConfirmModal message={confirmModal.message} onConfirm={() => { confirmModal.onConfirm(); setConfirmModal(null); }} onCancel={() => setConfirmModal(null)} />}
      {showTeamModal && <TeamModal teams={allTeams} team={editingTeam} onClose={closeTeamModal} />}
      {showUserModal && <UserModal teams={allTeams} roles={roles ?? []} user={editingUser} allUsers={allUsers} onClose={closeUserModal} />}

      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#0F172A", margin: 0 }}>Teams & Users</h1>
          <p style={{ fontSize: 13, color: "#94A3B8", marginTop: 2 }}>Manage org structure, roles and permissions</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => { setEditingUser(null); setShowUserModal(true); }}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 8, border: "1px solid #E2E8F0", background: "white", fontSize: 13, fontWeight: 600, color: "#334155", cursor: "pointer" }}>
            <UserPlus size={14} /> Add User
          </button>
          <button onClick={() => { setEditingTeam(null); setShowTeamModal(true); }}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 8, border: "none", background: "#FF1493", color: "white", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
            <Plus size={14} /> Create Team
          </button>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
        {Object.entries(ROLE_CONFIG).map(([id, cfg]) => {
          const Icon = cfg.icon;
          return (
            <span key={id} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 600,
              color: cfg.color, background: cfg.bg, padding: "4px 12px", borderRadius: 20, border: `1px solid ${cfg.color}20` }}>
              <Icon size={11} /> {cfg.label}
            </span>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: 2, background: "#F8FAFC", borderRadius: 8, padding: 3, border: "1px solid #E2E8F0", width: "fit-content", marginBottom: 20 }}>
        {(["teams", "users"] as const).map(t => (
          <button key={t} onClick={() => setActiveTab(t)} style={{ padding: "5px 20px", borderRadius: 6, border: "none", fontSize: 13, fontWeight: 500, cursor: "pointer", textTransform: "capitalize",
            background: activeTab === t ? "white" : "transparent", color: activeTab === t ? "#0F172A" : "#94A3B8",
            boxShadow: activeTab === t ? "0 1px 3px rgba(0,0,0,0.08)" : "none" }}>{t}</button>
        ))}
      </div>

      {isLoading ? <Spinner /> : activeTab === "teams" ? (
        <div style={{ display: "grid", gap: 16 }}>
          {topLevelTeams.length === 0 ? (
            <div style={{ textAlign: "center", padding: "60px 20px", color: "#94A3B8" }}>
              <Users size={40} style={{ margin: "0 auto 12px", opacity: 0.3 }} />
              <p style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>No teams yet</p>
              <p style={{ fontSize: 13, marginTop: 4 }}>Click "Create Team" to get started</p>
            </div>
          ) : topLevelTeams.map((team: any) => (
            <TeamCard key={team.id} team={team} allTeams={allTeams} users={allUsers} onEdit={openEditTeam} onConfirm={showConfirm} />
          ))}
        </div>
      ) : (
        <div style={{ background: "white", borderRadius: 12, border: "1.5px solid #E2E8F0", overflow: "hidden", boxShadow: "0 2px 8px rgba(0,0,0,0.06)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: "1.5px solid #E2E8F0", background: "#FAFAFA" }}>
                {["Name","Email","Role","Reporting To","Team","Agent Number","Status","Actions"].map(h => (
                  <th key={h} style={{ padding: "11px 16px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", color: "#94A3B8", textAlign: "left", whiteSpace: "nowrap" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {allUsers.map((u: any) => (
                <tr key={u.id} style={{ borderBottom: "1px solid #F8FAFC" }}
                  onMouseEnter={el => (el.currentTarget.style.background = "#FAFAFA")}
                  onMouseLeave={el => (el.currentTarget.style.background = "")}>
                  <td style={{ padding: "11px 16px", fontWeight: 600, color: "#0F172A" }}>{u.name}</td>
                  <td style={{ padding: "11px 16px", color: "#64748B" }}>{u.email}</td>
                  <td style={{ padding: "11px 16px" }}><RoleBadge roleId={u.role_id} roleName={u.role_name} /></td>
                  <td style={{ padding: "11px 16px", color: "#64748B", fontSize: 12 }}>{u.reporting_to_name ?? "—"}</td>
                  <td style={{ padding: "11px 16px", color: "#64748B" }}>{u.team_name ?? "—"}</td>
                  <td style={{ padding: "11px 16px", color: "#64748B", fontFamily: "monospace", fontSize: 12 }}>{u.agent_number ?? "—"}</td>
                  <td style={{ padding: "11px 16px" }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: u.is_active ? "#10B981" : "#94A3B8",
                      background: u.is_active ? "#F0FDF4" : "#F8FAFC", padding: "2px 8px", borderRadius: 10 }}>
                      {u.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td style={{ padding: "11px 16px" }}>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button onClick={() => openEditUser(u)}
                        style={{ fontSize: 11, color: "#0EA5E9", background: "#F0F9FF", border: "1px solid #BAE6FD", borderRadius: 6, padding: "3px 10px", cursor: "pointer", display: "flex", alignItems: "center", gap: 4 }}>
                        <Pencil size={10} /> Edit
                      </button>
                      <button onClick={() => { showConfirm(`Remove user "${u.name}" permanently?`, () => deleteUser.mutate(u.id)); }}
                        style={{ fontSize: 11, color: "#EF4444", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "3px 10px", cursor: "pointer" }}>
                        Remove
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}
