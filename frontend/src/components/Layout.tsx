import { useState } from "react";
import Sidebar from "./Sidebar";
import { Menu } from "lucide-react";
import { useTheme } from "../lib/useTheme";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { dark } = useTheme();
  return (
    <div className="min-h-screen bg-canvas">
      {open && <div className="fixed inset-0 bg-black/40 z-20 lg:hidden" onClick={() => setOpen(false)} />}
      <div className={`fixed inset-y-0 left-0 z-30 transform transition-transform duration-200 ${open ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}>
        <Sidebar onClose={() => setOpen(false)} />
      </div>
      <div className="lg:ml-[220px] flex flex-col min-h-screen">
        <div className="lg:hidden flex items-center gap-3 px-4 py-3 border-b border-line sticky top-0 z-10 bg-white">
          <button onClick={() => setOpen(true)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--muted)" }}>
            <Menu size={20} />
          </button>
          <span style={{ fontSize: 14, fontWeight: 800, color: "var(--ink)", letterSpacing: "-0.2px" }}>CallMatrix</span>
        </div>
        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
