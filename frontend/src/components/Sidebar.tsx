import { NavLink } from "react-router-dom";
import { Star, LayoutDashboard, Users, PhoneCall, BookUser, UsersRound, Settings, LogOut, X, Sun, Moon, Radio, Mail, PhoneMissed } from "lucide-react";
import { useAuth } from "../lib/auth";
import { usePermissions } from "../api/hooks";
import { useTheme } from "../lib/useTheme";

const ALL_LINKS = [
  { to: "/",            icon: LayoutDashboard, label: "Dashboard",    permKey: "dashboard"    },
  { to: "/employees",   icon: Users,           label: "Employees",    permKey: "employees"    },
  { to: "/missed-calls",icon: PhoneMissed,     label: "Missed Calls", permKey: "missed_calls" },
  { to: "/quality-audit",icon: Star,            label: "Quality Audit", permKey: "quality_audit" },
  { to: "/cross-audit",  icon: Star,            label: "Cross Audit",   permKey: "cross_audit"   },
  { to: "/calls",       icon: PhoneCall,       label: "Call Log",     permKey: "calls"        },
  { to: "/leads",       icon: BookUser,        label: "Leads",        permKey: "leads"        },
  { to: "/teams",       icon: UsersRound,      label: "Teams",        permKey: "teams"        },
  { to: "/reports",     icon: Mail,            label: "Reports",      permKey: "reports"      },
  { to: "/settings",    icon: Settings,        label: "Settings",     permKey: "settings"     },
  { to: "/live",        icon: Radio,           label: "Live",         permKey: null           },
];

export default function Sidebar({ onClose }: { onClose?: () => void }) {
  const { user, logout } = useAuth();
  const { data: perms } = usePermissions();
  const { dark, toggle } = useTheme();

  const links = ALL_LINKS.filter(l => {
    if (!l.permKey) return true;  // Always show (e.g. Live page)
    if (perms && l.permKey) return perms[l.permKey]?.view === true;
    return (user?.role_level ?? 4) <= 5;
  });

  const initials = user?.name?.split(" ").map((w: string) => w[0]).join("").toUpperCase().slice(0, 2) ?? "?";

  return (
    <aside style={{
      width: 220, height: "100%",
      background: "#12152B",
      borderRight: "1px solid #1E2240",
      display: "flex", flexDirection: "column",
    }}>
      {/* Logo */}
      <div style={{ padding: "20px 20px 16px", borderBottom: "1px solid #1E2240", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{
            width: 32, height: 32, borderRadius: 9,
            background: "linear-gradient(135deg, #FF1493, #C2106E)",
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 4px 12px rgba(255,20,147,0.40)",
          }}>
            <PhoneCall size={14} color="white" strokeWidth={2.5} />
          </div>
          <span style={{ fontSize: 14, fontWeight: 800, color: "#ECEEF5", letterSpacing: "-0.3px" }}>CallMatrix</span>
        </div>
        {onClose && (
          <button onClick={onClose} className="lg:hidden"
            style={{ background: "none", border: "none", cursor: "pointer", color: "#6B7190", padding: 2 }}>
            <X size={16} />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: "12px 10px", display: "flex", flexDirection: "column", gap: 2, overflowY: "auto" }}>
        <p style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.10em", textTransform: "uppercase", color: "#3A3F60", padding: "4px 12px 8px", margin: 0 }}>Navigation</p>
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink key={to} to={to} end={to === "/"} onClick={onClose}
            style={({ isActive }) => ({
              display: "flex", alignItems: "center", gap: 10,
              padding: "9px 12px", borderRadius: 10,
              fontSize: 13, fontWeight: isActive ? 700 : 500,
              textDecoration: "none",
              color: isActive ? "#FF1493" : "#6B7190",
              background: isActive ? "rgba(255,20,147,0.12)" : "transparent",
              transition: "all 130ms ease",
            })}
            onMouseEnter={e => {
              const el = e.currentTarget as HTMLElement;
              if (el.getAttribute("aria-current") !== "page") {
                el.style.background = "#1A1F3A";
                el.style.color = "#C2C6D8";
              }
            }}
            onMouseLeave={e => {
              const el = e.currentTarget as HTMLElement;
              if (el.getAttribute("aria-current") !== "page") {
                el.style.background = "";
                el.style.color = "#94A3B8";
              }
            }}>
            <Icon size={15} strokeWidth={2} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Footer */}
      <div style={{ padding: "10px 10px 14px", borderTop: "1px solid #1E2240", display: "flex", flexDirection: "column", gap: 2 }}>
        {/* User chip */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 12px", marginBottom: 4 }}>
          <div style={{
            width: 30, height: 30, borderRadius: 9, flexShrink: 0,
            background: "linear-gradient(135deg, #FF1493, #C2106E)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 11, fontWeight: 800, color: "white",
            boxShadow: "0 3px 8px rgba(255,20,147,0.30)",
          }}>{initials}</div>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: 12, fontWeight: 700, color: "#C2C6D8", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user?.name ?? "—"}</p>
            <p style={{ fontSize: 10.5, color: "#4A5075", margin: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{user?.email}</p>
          </div>
        </div>

        {/* Dark mode */}
        <button onClick={toggle} style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          width: "100%", padding: "8px 12px", borderRadius: 10,
          background: "none", border: "none", cursor: "pointer",
          color: "#6B7190", fontSize: 12.5, fontFamily: "inherit", fontWeight: 500,
          transition: "all 130ms",
        }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "#1A1F3A"; (e.currentTarget as HTMLElement).style.color = "#C2C6D8"; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = ""; (e.currentTarget as HTMLElement).style.color = ""; }}>
          <span style={{ display: "flex", alignItems: "center", gap: 9 }}>
            {dark ? <Sun size={14} /> : <Moon size={14} />}
            {dark ? "Light Mode" : "Dark Mode"}
          </span>
          <span style={{
            width: 34, height: 18, borderRadius: 9, position: "relative",
            background: dark ? "#FF1493" : "#2A2F50",
            transition: "background 0.2s", flexShrink: 0, display: "inline-block",
          }}>
            <span style={{
              position: "absolute", top: 2, left: dark ? 17 : 2,
              width: 14, height: 14, borderRadius: 7, background: "white",
              transition: "left 0.2s", boxShadow: "0 1px 3px rgba(0,0,0,0.40)",
            }} />
          </span>
        </button>

        {/* Logout */}
        <button onClick={logout} style={{
          display: "flex", alignItems: "center", gap: 9,
          width: "100%", padding: "8px 12px", borderRadius: 10,
          background: "none", border: "none", cursor: "pointer",
          color: "#6B7190", fontSize: 12.5, fontFamily: "inherit", fontWeight: 500,
          transition: "all 130ms",
        }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "rgba(240,68,56,0.10)"; (e.currentTarget as HTMLElement).style.color = "#F04438"; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = ""; (e.currentTarget as HTMLElement).style.color = ""; }}>
          <LogOut size={14} /> Logout
        </button>
      </div>
    </aside>
  );
}
