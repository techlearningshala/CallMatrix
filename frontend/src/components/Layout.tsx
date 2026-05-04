import Sidebar from "./Sidebar";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-canvas">
      <Sidebar />
      <main className="ml-56 flex-1 min-w-0 p-8">{children}</main>
    </div>
  );
}
