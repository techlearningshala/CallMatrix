import { NavLink } from "react-router-dom";
import {
  LayoutDashboard, Users, PhoneCall, BookUser,
  UsersRound, Settings, LogOut, X, Moon, Sun,
} from "lucide-react";
import { useAuth } from "../lib/auth";
import { usePermissions } from "../api/hooks";
import { useTheme } from "../lib/useTheme";

const ALL_LINKS = [
  { to: "/",          icon: LayoutDashboard, label: "Dashboard",  minRole: 5, permKey: "dashboard" },
  { to: "/employees", icon: Users,           label: "Employees",  minRole: 5, permKey: "employees" },
  { to: "/calls",     icon: PhoneCall,       label: "Call Log",   minRole: 5, permKey: "calls" },
  { to: "/leads",     icon: BookUser,        label: "Leads",      minRole: 5, permKey: "leads" },
  { to: "/teams",     icon: UsersRound,      label: "Teams",      minRole: 6, permKey: "teams" },
  { to: "/settings",  icon: Settings,        label: "Settings",   minRole: 6, permKey: "settings" },
];

export default function Sidebar({ onClose }: { onClose?: () => void }) {
  const { user, logout } = useAuth();
  const { data: perms } = usePermissions();
  const links = ALL_LINKS.filter(l => {
    // If permissions loaded, use them as primary gate
    if (perms && l.permKey) return perms[l.permKey]?.view === true;
    // Fallback to role level
    return (user?.role_level ?? 4) <= l.minRole;
  });
  const { dark, toggle } = useTheme();
  const sidebarBg = dark ? "#1A1D27" : "white";
  const borderColor = dark ? "#2A2D3E" : "";
  const textColor = dark ? "#94A3B8" : "";
  return (
    <aside className="w-56 h-full border-r border-line flex flex-col" style={{ background: sidebarBg, borderColor: borderColor }}>
      {/* Logo */}
      <div className="px-5 py-5 border-b border-line flex items-center justify-between">
        <img src="/logo.jpeg" alt="CallMatrix" className="h-12 w-auto object-contain" />
        {onClose && (
          <button onClick={onClose} className="lg:hidden text-muted">
            <X size={18} />
          </button>
        )}
      </div>
      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={onClose}
            style={({ isActive }) => isActive
              ? { color: "#FF6B9D", background: "rgba(255,107,157,0.10)" }
              : {}}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-all duration-150 ${
                isActive ? "font-medium" : "text-muted hover:bg-hover hover:text-ink"
              }`
            }
          >
            <Icon size={15} />
            {label}
          </NavLink>
        ))}
      </nav>
      {/* User / logout */}
      <div className="px-3 py-4 border-t border-line">
        <div className="px-3 py-2 mb-1">
          <p className="text-xs truncate" style={{ color: dark ? "#64748B" : "" }}>{user?.email}</p>
        </div>
        <button
          onClick={toggle}
          className="flex items-center gap-3 px-3 py-2 w-full rounded-lg text-sm text-muted hover:bg-hover hover:text-ink transition-all duration-150 mb-1"
          style={{ justifyContent: "space-between" }}
        >
          <span className="flex items-center gap-3">
            {dark ? <Sun size={15} /> : <Moon size={15} />}
            {dark ? "Light Mode" : "Dark Mode"}
          </span>
          <span style={{ width: 36, height: 20, borderRadius: 10, background: dark ? "#FF1493" : "#E2E8F0", position: "relative", transition: "background 0.2s", flexShrink: 0 }}>
            <span style={{ position: "absolute", top: 2, left: dark ? 18 : 2, width: 16, height: 16, borderRadius: 8, background: "white", transition: "left 0.2s", boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }} />
          </span>
        </button>
        <button
          onClick={logout}
          className="flex items-center gap-3 px-3 py-2 w-full rounded-lg text-sm text-muted hover:bg-hover hover:text-ink transition-all duration-150"
        >
          <LogOut size={15} />
          Logout
        </button>
      </div>
    </aside>
  );
}
