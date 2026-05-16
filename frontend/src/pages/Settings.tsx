import { useState } from "react";
import { Trash2, Shield, Target, PhoneOff, Plus } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import { useTargets, useSetTarget, useBlacklist, useAddBlacklist, useRemoveBlacklist, useAllPermissions } from "../api/hooks";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { get } from "../api/client";

const TARGET_TYPES = ["daily_calls", "connect_rate", "talk_time", "productive_calls"];

function formatDate(iso: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

const inp: React.CSSProperties = {
  fontSize: 13, fontFamily: "inherit",
  border: "1px solid var(--border)", borderRadius: "var(--r-md)",
  padding: "8px 12px", background: "var(--card)", color: "var(--ink)",
  outline: "none", width: "100%", boxSizing: "border-box" as const,
};

const tabStyle = (active: boolean): React.CSSProperties => ({
  display: "flex", alignItems: "center", gap: 7,
  padding: "8px 16px", borderRadius: "var(--r-md)", border: "none",
  fontSize: 13, fontWeight: active ? 700 : 500, fontFamily: "inherit", cursor: "pointer",
  background: active ? "var(--accent-soft)" : "transparent",
  color: active ? "var(--accent)" : "var(--muted)",
  transition: "all 120ms",
});

function useUsers() {
  return useQuery({ queryKey: ["users"], queryFn: () => get<any[]>("/users") });
}
function useRoles() {
  return useQuery({ queryKey: ["roles"], queryFn: () => get<any[]>("/users/roles") });
}

export default function Settings() {
  const [activeTab, setActiveTab] = useState<"users" | "targets" | "blacklist" | "permissions">("users");
  const [targetType, setTargetType] = useState(TARGET_TYPES[0]);
  const [targetValue, setTargetValue] = useState("");
  const [phone, setPhone] = useState("");

  const targets   = useTargets();
  const setTarget = useSetTarget();
  const blacklist = useBlacklist();
  const addBl     = useAddBlacklist();
  const removeBl  = useRemoveBlacklist();
  const { data: allPerms, refetch: refetchPerms } = useAllPermissions();
  const { data: users, isLoading: usersLoading } = useUsers();
  const { data: roles } = useRoles();

  const card: React.CSSProperties = {
    background: "var(--card)", border: "1px solid var(--border)",
    borderRadius: "var(--r-lg)", overflow: "hidden", boxShadow: "var(--shadow-sm)",
  };

  const thStyle: React.CSSProperties = {
    padding: "10px 16px", fontSize: 10.5, fontWeight: 700,
    textTransform: "uppercase", letterSpacing: "0.07em",
    color: "var(--faint)", background: "var(--subtle)",
    textAlign: "left", borderBottom: "1px solid var(--border)", whiteSpace: "nowrap",
  };

  const tdStyle: React.CSSProperties = {
    padding: "11px 16px", color: "var(--ink)", verticalAlign: "middle",
    borderBottom: "1px solid var(--border)",
  };

  const ROLE_COLORS: Record<number, { color: string; bg: string }> = {
    1: { color: "#7C3AED", bg: "rgba(124,58,237,0.10)" },
    2: { color: "#2563EB", bg: "rgba(37,99,235,0.10)"  },
    3: { color: "#F79009", bg: "rgba(247,144,9,0.10)"  },
    4: { color: "var(--muted)", bg: "var(--subtle)"    },
  };

  return (
    <Layout>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.5px" }}>Settings</h1>
          <p style={{ fontSize: 13, color: "var(--muted)", margin: "3px 0 0" }}>Manage users, targets and blacklist</p>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 4, marginBottom: 24, borderBottom: "1px solid var(--border)", paddingBottom: 12, flexWrap: "wrap" }}>
        {[
          { key: "users",       label: "Users",       icon: Shield  },
          { key: "targets",     label: "Targets",     icon: Target  },
          { key: "blacklist",   label: "Blacklist",   icon: PhoneOff},
          { key: "permissions", label: "Permissions", icon: Shield  },
        ].map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key as any)} style={tabStyle(activeTab === t.key)}>
            <t.icon size={14} />
            {t.label}
          </button>
        ))}
      </div>

      {/* ── USERS TAB ── */}
      {activeTab === "users" && (
        <div style={card}>
          {usersLoading ? <Spinner /> : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr>
                    {["Name", "Email", "Role", "Team", "Mobile", "Status", "Actions"].map(h => (
                      <th key={h} style={thStyle}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(users ?? []).map((u: any) => {
                    const rc = ROLE_COLORS[u.role_id] ?? ROLE_COLORS[4];
                    return (
                      <tr key={u.id} style={{ transition: "background 100ms" }}
                        onMouseEnter={e => (e.currentTarget.style.background = "var(--card-hover)")}
                        onMouseLeave={e => (e.currentTarget.style.background = "")}>
                        <td style={{ ...tdStyle, fontWeight: 700 }}>{u.name || "—"}</td>
                        <td style={{ ...tdStyle, color: "var(--muted)" }}>{u.email}</td>
                        <td style={tdStyle}>
                          <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 20, background: rc.bg, color: rc.color }}>
                            {u.role_name}
                          </span>
                        </td>
                        <td style={{ ...tdStyle, color: "var(--muted)" }}>{u.team_name ?? "—"}</td>
                        <td style={{ ...tdStyle, color: "var(--muted)", fontFamily: "'JetBrains Mono',monospace", fontSize: 12 }}>{u.agent_number ?? "—"}</td>
                        <td style={tdStyle}>
                          <span style={{ fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 20,
                            background: u.is_active ? "rgba(18,183,106,0.10)" : "var(--subtle)",
                            color: u.is_active ? "var(--green)" : "var(--faint)" }}>
                            {u.is_active ? "Active" : "Inactive"}
                          </span>
                        </td>
                        <td style={tdStyle}>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button style={{ fontSize: 12, fontWeight: 600, padding: "4px 12px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", background: "var(--subtle)", color: "var(--ink)", cursor: "pointer", fontFamily: "inherit" }}>
                              Edit
                            </button>
                            <button style={{ fontSize: 12, fontWeight: 600, padding: "4px 12px", borderRadius: "var(--r-sm)", border: "1px solid rgba(240,68,56,0.20)", background: "rgba(240,68,56,0.08)", color: "var(--red)", cursor: "pointer", fontFamily: "inherit" }}>
                              Remove
                            </button>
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

      {/* ── TARGETS TAB ── */}
      {activeTab === "targets" && (
        <div style={{ display: "grid", gap: 20, maxWidth: 640 }}>
          <div style={{ ...card, padding: 20 }}>
            <p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", marginBottom: 16 }}>Set Performance Target</p>
            <form onSubmit={async e => {
              e.preventDefault();
              await setTarget.mutateAsync({ target_type: targetType, value: Number(targetValue) });
              setTargetValue("");
            }} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select value={targetType} onChange={e => setTargetType(e.target.value)} style={{ ...inp, width: "auto", flex: 1, minWidth: 180 }}>
                {TARGET_TYPES.map(t => <option key={t}>{t}</option>)}
              </select>
              <input type="number" placeholder="Value" value={targetValue} onChange={e => setTargetValue(e.target.value)} required style={{ ...inp, width: 100 }} />
              <button type="submit" style={{ padding: "8px 18px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                Set
              </button>
            </form>
          </div>

          {targets.isLoading ? <Spinner /> : (
            <div style={card}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr>
                    {["Type", "Value", "Updated", ""].map(h => <th key={h} style={thStyle}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {(targets.data ?? []).map((t: any) => (
                    <tr key={t.id} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ ...tdStyle, fontWeight: 600 }}>{t.target_type}</td>
                      <td style={{ ...tdStyle, color: "var(--accent)", fontWeight: 700 }}>{t.target_value}</td>
                      <td style={{ ...tdStyle, color: "var(--muted)" }}>{formatDate(t.updated_at)}</td>
                      <td style={tdStyle}>
                        <button style={{ fontSize: 12, padding: "3px 10px", borderRadius: "var(--r-sm)", border: "1px solid rgba(240,68,56,0.20)", background: "rgba(240,68,56,0.08)", color: "var(--red)", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
                          Remove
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

      {/* ── BLACKLIST TAB ── */}
      {activeTab === "blacklist" && (
        <div style={{ display: "grid", gap: 20, maxWidth: 640 }}>
          <div style={{ ...card, padding: 20 }}>
            <p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", marginBottom: 16 }}>Add to Blacklist</p>
            <form onSubmit={async e => {
              e.preventDefault();
              await addBl.mutateAsync({ phone_number: phone });
              setPhone("");
            }} style={{ display: "flex", gap: 8 }}>
              <input placeholder="+91XXXXXXXXXX" value={phone} onChange={e => setPhone(e.target.value)} required style={{ ...inp, flex: 1 }} />
              <button type="submit" style={{ padding: "8px 18px", borderRadius: "var(--r-md)", border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
                Add
              </button>
            </form>
          </div>
          {blacklist.isLoading ? <Spinner /> : (
            <div style={card}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr>
                    {["Phone Number", "Added On", ""].map(h => <th key={h} style={thStyle}>{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {(blacklist.data ?? []).map((b: any) => (
                    <tr key={b.phone_number} style={{ borderBottom: "1px solid var(--border)" }}>
                      <td style={{ ...tdStyle, fontFamily: "'JetBrains Mono',monospace", fontSize: 12 }}>{b.phone_number}</td>
                      <td style={{ ...tdStyle, color: "var(--muted)" }}>{formatDate(b.created_at)}</td>
                      <td style={tdStyle}>
                        <button onClick={() => removeBl.mutate(b.phone_number)} style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 28, height: 28, borderRadius: "var(--r-sm)", border: "1px solid rgba(240,68,56,0.20)", background: "rgba(240,68,56,0.08)", color: "var(--red)", cursor: "pointer" }}>
                          <Trash2 size={12} />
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

      {/* ── PERMISSIONS TAB ── */}
      {activeTab === "permissions" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div style={card}>
            <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", margin: 0 }}>Role Permissions Matrix</p>
              <p style={{ fontSize: 12, color: "var(--muted)", marginTop: 3 }}>Click checkboxes to toggle permissions per role</p>
            </div>
            {allPerms && (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                      <th style={{ ...thStyle, width: 120 }}>Page</th>
                      <th style={{ ...thStyle, width: 90 }}>Action</th>
                      {Object.entries(allPerms).map(([role, data]: [string, any]) => (
                        <th key={role} style={{ ...thStyle, textAlign: "center",
                          color: data.level === 1 ? "#7C3AED" : data.level === 2 ? "#2563EB" : data.level === 3 ? "#F79009" : "var(--muted)" }}>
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
                      return actions.map((action, ai) => (
                        <tr key={`${page}-${action}`} style={{
                          borderBottom: ai === actions.length - 1 ? "2px solid var(--border)" : "1px solid var(--border)",
                          background: pi % 2 === 0 ? "var(--card)" : "var(--subtle)",
                          transition: "background 100ms",
                        }}>
                          {ai === 0 && (
                            <td rowSpan={actions.length} style={{ ...tdStyle, fontWeight: 700, borderRight: "1px solid var(--border)", verticalAlign: "middle", textTransform: "capitalize" }}>
                              {page === "calls" ? "Call Log" : page.charAt(0).toUpperCase() + page.slice(1)}
                            </td>
                          )}
                          <td style={{ ...tdStyle, color: "var(--muted)", fontSize: 12, textTransform: "capitalize" }}>
                            {action === "view_phone" ? "View Phone" : action}
                          </td>
                          {Object.entries(allPerms).map(([role, data]: [string, any]) => {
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
                                    await fetch(`${API}/users/permissions/${data.role_id}/${page}`, {
                                      method: "PUT",
                                      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}` },
                                      body: JSON.stringify({ view: newPerm.view, export: newPerm.export, edit: newPerm.edit, view_phone: newPerm.view_phone }),
                                    });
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
            <p style={{ fontSize: 12, color: "var(--muted)", margin: 0 }}>
              New users: <code style={{ background: "var(--subtle)", padding: "1px 7px", borderRadius: 5, fontSize: 12 }}>LearningShala@123</code>
            </p>
          </div>
        </div>
      )}
    </Layout>
  );
}
