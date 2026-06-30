import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "./lib/auth";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import CallLog from "./pages/CallLog";
import Leads from "./pages/Leads";
import Teams from "./pages/Teams";
import Settings from "./pages/Settings";
import Live from "./pages/Live";
import Reports from "./pages/Reports";
import ResetPassword from "./pages/ResetPassword";
import MissedCalls from "./pages/MissedCalls";
import QualityAudit from "./pages/QualityAudit";
import CrossAudit from "./pages/CrossAudit";
import ErrorBoundary from "./components/ErrorBoundary";
import NotFound from "./pages/NotFound";
import Spinner from "./components/Spinner";

const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1 } },
});

function Guard({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div style={{ minHeight: "100vh", background: "var(--canvas)", display: "flex", alignItems: "center", justifyContent: "center" }}><Spinner /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/missed-calls" element={<ErrorBoundary><Guard><MissedCalls /></Guard></ErrorBoundary>} />
      <Route path="/quality-audit" element={<ErrorBoundary><Guard><QualityAudit /></Guard></ErrorBoundary>} />
      <Route path="/cross-audit" element={<ErrorBoundary><Guard><CrossAudit /></Guard></ErrorBoundary>} />
      <Route path="/" element={<ErrorBoundary><Guard><Dashboard /></Guard></ErrorBoundary>} />
      <Route path="/employees" element={<ErrorBoundary><Guard><Employees /></Guard></ErrorBoundary>} />
      <Route path="/calls" element={<ErrorBoundary><Guard><CallLog /></Guard></ErrorBoundary>} />
      <Route path="/leads" element={<ErrorBoundary><Guard><Leads /></Guard></ErrorBoundary>} />
      <Route path="/teams" element={<ErrorBoundary><Guard><Teams /></Guard></ErrorBoundary>} />
      <Route path="/settings" element={<ErrorBoundary><Guard><Settings /></Guard></ErrorBoundary>} />
      <Route path="/live" element={<Live />} />
      <Route path="/reports" element={<ErrorBoundary><Guard><Reports /></Guard></ErrorBoundary>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
