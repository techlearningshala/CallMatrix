import { NavLink } from "react-router-dom";
import {
  LayoutDashboard, Users, PhoneCall, BookUser,
  UsersRound, Settings, LogOut,
} from "lucide-react";
import { useAuth } from "../lib/auth";

const links = [
  { to: "/",          icon: LayoutDashboard, label: "Dashboard" },
  { to: "/employees", icon: Users,           label: "Employees" },
  { to: "/calls",     icon: PhoneCall,       label: "Call Log" },
  { to: "/leads",     icon: BookUser,        label: "Leads" },
  { to: "/teams",     icon: UsersRound,      label: "Teams" },
  { to: "/settings",  icon: Settings,        label: "Settings" },
];

export default function Sidebar() {
  const { user, logout } = useAuth();

  return (
    <aside className="fixed inset-y-0 left-0 w-56 bg-white border-r border-line flex flex-col z-30">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-line">
        <img src="/logo.jpeg" alt="CallMatrix" className="h-8 w-auto object-contain" />
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {links.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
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
          <p className="text-faint text-xs truncate">{user?.email}</p>
        </div>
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
