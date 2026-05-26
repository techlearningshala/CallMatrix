import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const nav = useNavigate();
  const [step, setStep] = useState<"verify"|"form"|"done"|"error">("verify");
  const [userName, setUserName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!token) { setStep("error"); return; }
    fetch(`${API}/auth/verify-token?token=${token}`)
      .then(r => r.json())
      .then(d => { if (d.valid) { setUserName(d.name); setStep("form"); } else setStep("error"); })
      .catch(() => setStep("error"));
  }, [token]);

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) { setError("Passwords don't match"); return; }
    if (password.length < 6) { setError("Minimum 6 characters"); return; }
    setLoading(true);
    try {
      const r = await fetch(`${API}/auth/reset-password`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, new_password: password })
      });
      const d = await r.json();
      if (r.ok) setStep("done");
      else setError(d.detail || "Failed to reset password");
    } catch { setError("Network error"); }
    setLoading(false);
  }

  const box: any = { minHeight: "100vh", background: "#F1F5F9", display: "flex", alignItems: "center", justifyContent: "center", padding: 16 };
  const card: any = { background: "white", borderRadius: 16, padding: 36, width: "100%", maxWidth: 400, boxShadow: "0 4px 24px rgba(0,0,0,0.08)" };
  const input: any = { width: "100%", padding: "10px 14px", borderRadius: 8, border: "1.5px solid #E2E8F0", fontSize: 14, outline: "none", boxSizing: "border-box", marginTop: 6 };
  const btn: any = { width: "100%", padding: "11px", borderRadius: 8, border: "none", background: "#FF1493", color: "white", fontSize: 14, fontWeight: 700, cursor: "pointer", marginTop: 16 };

  if (step === "verify") return <div style={box}><div style={card}><p style={{ textAlign: "center", color: "#64748B" }}>Verifying reset link...</p></div></div>;

  if (step === "error") return (
    <div style={box}>
      <div style={card}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>❌</div>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: "#0F172A" }}>Invalid or Expired Link</h2>
          <p style={{ color: "#64748B", fontSize: 13 }}>This password reset link is invalid or has expired.</p>
          <button onClick={() => nav("/login")} style={{ ...btn, marginTop: 20 }}>Back to Login</button>
        </div>
      </div>
    </div>
  );

  if (step === "done") return (
    <div style={box}>
      <div style={card}>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>✅</div>
          <h2 style={{ fontSize: 18, fontWeight: 800, color: "#0F172A" }}>Password Reset!</h2>
          <p style={{ color: "#64748B", fontSize: 13 }}>Your password has been reset successfully.</p>
          <button onClick={() => nav("/login")} style={{ ...btn, marginTop: 20 }}>Login Now</button>
        </div>
      </div>
    </div>
  );

  return (
    <div style={box}>
      <div style={card}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>🔐</div>
          <h2 style={{ fontSize: 20, fontWeight: 800, margin: 0 }}>Reset Password</h2>
          <p style={{ color: "#64748B", fontSize: 13, marginTop: 4 }}>Hi {userName}, set your new password</p>
        </div>
        <form onSubmit={handleReset}>
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#64748B" }}>New Password</label>
            <input style={input} type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Min 6 characters" required />
          </div>
          <div style={{ marginTop: 14 }}>
            <label style={{ fontSize: 12, fontWeight: 600, color: "#64748B" }}>Confirm Password</label>
            <input style={input} type="password" value={confirm} onChange={e => setConfirm(e.target.value)} placeholder="Repeat password" required />
          </div>
          {error && <p style={{ color: "#EF4444", fontSize: 12, marginTop: 8 }}>{error}</p>}
          <button type="submit" style={btn} disabled={loading}>{loading ? "Resetting..." : "Reset Password"}</button>
        </form>
        <p style={{ textAlign: "center", marginTop: 16, fontSize: 12 }}>
          <span onClick={() => nav("/login")} style={{ color: "#FF1493", cursor: "pointer", fontWeight: 600 }}>← Back to Login</span>
        </p>
      </div>
    </div>
  );
}
