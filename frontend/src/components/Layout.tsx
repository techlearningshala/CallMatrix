import { useState } from "react";
import Sidebar from "./Sidebar";
import { Menu } from "lucide-react";
import { useTheme } from "../lib/useTheme";

export default function Layout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { dark } = useTheme();
  return (
    <div className="min-h-screen bg-canvas">
      {/* Mobile overlay */}
      {open && (
        <div
          className="fixed inset-0 bg-black/40 z-20 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Sidebar - hidden on mobile, fixed on desktop */}
      <div className={`fixed inset-y-0 left-0 z-30 transform transition-transform duration-200
        ${open ? "translate-x-0" : "-translate-x-full"} lg:translate-x-0`}>
        <Sidebar onClose={() => setOpen(false)} />
      </div>

      {/* Main content */}
      <div className="lg:ml-56 flex flex-col min-h-screen">
        {/* Mobile top bar */}
        <div className="lg:hidden flex items-center gap-3 px-4 py-3 border-b border-line sticky top-0 z-10" style={{ background: dark ? "#1A1D27" : "white" }}>
          <button onClick={() => setOpen(true)} className="text-muted p-1">
            <Menu size={22} />
          </button>
          <img src="/logo.jpeg" alt="CallMatrix" className="h-10 w-auto object-contain" />
        </div>

        {/* Page content */}
        <main className="flex-1 p-4 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
