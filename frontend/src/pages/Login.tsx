import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { ArrowRight } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showForgot, setShowForgot] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotMsg, setForgotMsg] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setForgotLoading(true);
    try {
      const r = await fetch(API + "/auth/forgot-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail })
      });
      const d = await r.json();
    } catch { setForgotMsg("Network error. Try again."); }
    setForgotLoading(false);
  }
  const [loading, setLoading] = useState(false);

  async function handle(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError("");
    try { await login(email, password); nav("/"); }
    catch { setError("Invalid email or password. Please try again."); }
    finally { setLoading(false); }
  }


  if (showForgot) return (
    <div style={{ minHeight: "100vh", background: "var(--bg)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div style={{ background: "var(--card)", borderRadius: 16, padding: 36, width: "100%", maxWidth: 400, boxShadow: "0 4px 24px rgba(0,0,0,0.08)" }}>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div style={{ fontSize: 36 }}>📧</div>
          <h2 style={{ fontSize: 18, fontWeight: 800, margin: "8px 0 4px" }}>Forgot Password</h2>
          <p style={{ color: "var(--faint)", fontSize: 13 }}>Enter your email to receive a reset link</p>
        </div>
        {forgotMsg ? (
          <div style={{ textAlign: "center" }}>
            <p style={{ color: "#10B981", fontWeight: 600 }}>{forgotMsg}</p>
            <button onClick={() => { setShowForgot(false); setForgotMsg(""); }}
              style={{ marginTop: 16, padding: "10px 24px", borderRadius: 8, border: "none", background: "var(--accent)", color: "white", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
              Back to Login
            </button>
          </div>
        ) : (
          <form onSubmit={handleForgot}>
            <input type="email" value={forgotEmail} onChange={e => setForgotEmail(e.target.value)}
              placeholder="your@email.com" required
              style={{ width: "100%", padding: "10px 14px", borderRadius: 8, border: "1.5px solid var(--border)", fontSize: 14, background: "var(--bg)", color: "var(--text)", boxSizing: "border-box" }} />
            <button type="submit" disabled={forgotLoading}
              style={{ width: "100%", padding: "11px", borderRadius: 8, border: "none", background: "var(--accent)", color: "white", fontSize: 14, fontWeight: 700, cursor: "pointer", marginTop: 12 }}>
              {forgotLoading ? "Sending..." : "Send Reset Link"}
            </button>
            <p style={{ textAlign: "center", marginTop: 12, fontSize: 12 }}>
              <span onClick={() => setShowForgot(false)} style={{ color: "var(--accent)", cursor: "pointer", fontWeight: 600 }}>← Back to Login</span>
            </p>
          </form>
        )}
      </div>
    </div>
  );

  const inp: React.CSSProperties = {
    width: "100%", fontSize: 14, fontFamily: "inherit",
    padding: "11px 15px", borderRadius: 10,
    border: "1px solid #1E2338", background: "#0D0F18",
    color: "#ECEEF5", outline: "none",
    transition: "border-color 130ms, box-shadow 130ms",
    boxSizing: "border-box" as const,
  };

  return (
    <div style={{
      minHeight: "100vh", background: "#080A12",
      display: "flex", position: "relative", overflow: "hidden",
      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
    }}>
      {/* Glow orbs */}
      <div style={{ position: "absolute", top: "-10%", left: "-5%", width: 700, height: 700, borderRadius: "50%", background: "radial-gradient(circle, rgba(220,38,38,0.07) 0%, transparent 65%)", pointerEvents: "none" }} />
      <div style={{ position: "absolute", bottom: "-20%", left: "30%", width: 500, height: 500, borderRadius: "50%", background: "radial-gradient(circle, rgba(220,38,38,0.04) 0%, transparent 65%)", pointerEvents: "none" }} />

      <style>{`
        @media (max-width: 768px) {
          .login-left { display: none !important; }
          .login-right {
            width: 100% !important;
            border-left: none !important;
            padding: 32px 24px !important;
            min-height: 100vh;
            justify-content: center;
          }
        }
      `}</style>

      {/* ── LEFT PANEL ── */}
      <div className="login-left" style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "48px 64px", position: "relative", minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <img src="/logo.png" alt="LearningShala"
            style={{ width: 44, height: 44, objectFit: "contain", flexShrink: 0 }}
            onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
            <p style={{ fontSize: 16, fontWeight: 800, color: "#ECEEF5", margin: 0, letterSpacing: "-0.3px", lineHeight: 1.2 }}>CallMatrix</p>
            <p style={{ fontSize: 10.5, color: "#3E4460", margin: 0, letterSpacing: "0.02em", lineHeight: 1.2 }}>Powered by LearningShala</p>
          </div>
        </div>
        <div style={{ maxWidth: 500 }}>
          <h1 style={{ fontSize: 52, fontWeight: 800, color: "#ECEEF5", letterSpacing: "-1.5px", lineHeight: 1.08, margin: "0 0 22px" }}>
            Call &amp; performance<br />
            <span style={{ background: "linear-gradient(90deg, #DC2626, #EF4444, #FF6B6B)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent" }}>
              intelligence.
            </span>
          </h1>
          <p style={{ fontSize: 16, color: "#4A5075", lineHeight: 1.75, margin: "0 0 48px", maxWidth: 400 }}>
            Call intelligence meets business performance. One platform to track, measure, and grow your entire sales operation.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {[
              { label: "Real-time call monitoring & CDR analytics",       color: "#DC2626" },
              { label: "Agent performance scoring & leaderboards",         color: "#F79009" },
              { label: "Multi-source data — Smartflo & Callyzer",          color: "#12B76A" },
            ].map(f => (
              <div key={f.label} style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div style={{ width: 7, height: 7, borderRadius: "50%", background: f.color, flexShrink: 0, boxShadow: `0 0 8px ${f.color}70` }} />
                <span style={{ fontSize: 14, color: "#5A6080" }}>{f.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div>
          <p style={{ fontSize: 11, color: "#1A1E30", margin: 0, fontWeight: 600, letterSpacing: "0.05em" }}>
            CALLMATRIX · LEARNINGSHALA · {new Date().getFullYear()}
          </p>
        </div>
      </div>

      {/* ── RIGHT PANEL — Form ── */}
      <div className="login-right" style={{
        width: 440, flexShrink: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        padding: 40,
        background: "rgba(14,16,26,0.85)",
        backdropFilter: "blur(28px)",
        borderLeft: "1px solid #12152B",
      }}>
        <div style={{ width: "100%", maxWidth: 400 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 36 }}>
            <img src="/logo.png" alt="LearningShala"
              style={{ width: 36, height: 36, objectFit: "contain", flexShrink: 0 }}
              onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
              <p style={{ fontSize: 14, fontWeight: 800, color: "#ECEEF5", margin: 0, lineHeight: 1.2 }}>CallMatrix</p>
              <p style={{ fontSize: 10, color: "#3E4460", margin: 0, lineHeight: 1.2 }}>Powered by LearningShala</p>
            </div>
          </div>

          <h2 style={{ fontSize: 26, fontWeight: 800, color: "#ECEEF5", margin: "0 0 6px", letterSpacing: "-0.5px" }}>
            Welcome back
          </h2>
          <p style={{ fontSize: 14, color: "#4A5075", margin: "0 0 32px" }}>
            Sign in to your account to continue
          </p>

          <form onSubmit={handle} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, letterSpacing: "0.09em", textTransform: "uppercase", color: "#4A5075", marginBottom: 8 }}>Email Address</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
                placeholder="you@learningshala.in" style={inp}
                onFocus={e => { e.target.style.borderColor = "#DC2626"; e.target.style.boxShadow = "0 0 0 3px rgba(220,38,38,0.10)"; }}
                onBlur={e => { e.target.style.borderColor = "#1E2338"; e.target.style.boxShadow = "none"; }} />
            </div>
            <div>
              <label style={{ display: "block", fontSize: 11, fontWeight: 700, letterSpacing: "0.09em", textTransform: "uppercase", color: "#4A5075", marginBottom: 8 }}>Password</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)} required
                placeholder="••••••••" style={inp}
                onFocus={e => { e.target.style.borderColor = "#DC2626"; e.target.style.boxShadow = "0 0 0 3px rgba(220,38,38,0.10)"; }}
                onBlur={e => { e.target.style.borderColor = "#1E2338"; e.target.style.boxShadow = "none"; }} />
            </div>

            {error && (
              <div style={{ fontSize: 13, color: "#F04438", padding: "10px 14px", background: "rgba(240,68,56,0.08)", borderRadius: 10, border: "1px solid rgba(240,68,56,0.18)" }}>
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} style={{
              marginTop: 4, display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
              padding: "13px 20px", borderRadius: 11, border: "none",
              cursor: loading ? "not-allowed" : "pointer",
              background: loading ? "rgba(220,38,38,0.35)" : "linear-gradient(135deg, #DC2626, #991B1B)",
              color: "white", fontSize: 15, fontWeight: 700, fontFamily: "inherit",
              boxShadow: loading ? "none" : "0 6px 22px rgba(220,38,38,0.35)",
              transition: "all 140ms",
            }}>
              {loading ? "Signing in…" : <><span>Sign in</span><ArrowRight size={16} /></>}
            </button>
          </form>
              <p style={{ textAlign: "center", marginTop: 12, fontSize: 12 }}><span onClick={() => setShowForgot(true)} style={{ color: "var(--accent)", cursor: "pointer", fontWeight: 600 }}>Forgot Password?</span></p>

          <p style={{ textAlign: "center", fontSize: 11, color: "#1E2338", marginTop: 32 }}>
            CallMatrix · Powered by LearningShala
          </p>
        </div>
      </div>
    </div>
  );
}
