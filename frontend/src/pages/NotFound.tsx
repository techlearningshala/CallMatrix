import { useNavigate } from "react-router-dom";
import { ArrowLeft, PhoneOff } from "lucide-react";

export default function NotFound() {
  const nav = useNavigate();

  return (
    <div style={{
      minHeight: "100vh", background: "#080A12",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
      padding: 32, position: "relative", overflow: "hidden",
      textAlign: "center",
    }}>
      {/* Background glow */}
      <div style={{ position: "absolute", top: "30%", left: "50%", transform: "translate(-50%,-50%)", width: 600, height: 600, borderRadius: "50%", background: "radial-gradient(circle, rgba(255,20,147,0.07) 0%, transparent 65%)", pointerEvents: "none" }} />

      {/* Icon */}
      <div style={{
        width: 80, height: 80, borderRadius: 22,
        background: "rgba(255,20,147,0.10)",
        border: "1px solid rgba(255,20,147,0.20)",
        display: "flex", alignItems: "center", justifyContent: "center",
        marginBottom: 28,
        boxShadow: "0 0 40px rgba(255,20,147,0.15)",
      }}>
        <PhoneOff size={36} color="#FF1493" strokeWidth={1.5} />
      </div>

      {/* 404 number */}
      <p style={{
        fontSize: 120, fontWeight: 800, margin: "0 0 -16px",
        background: "linear-gradient(135deg, #1E2338 0%, #2A2F50 100%)",
        WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
        letterSpacing: "-4px", lineHeight: 1,
        userSelect: "none",
      }}>404</p>

      {/* Headline */}
      <h1 style={{ fontSize: 32, fontWeight: 800, color: "#ECEEF5", margin: "24px 0 12px", letterSpacing: "-0.6px" }}>
        This call didn't connect.
      </h1>

      {/* Subline */}
      <p style={{ fontSize: 16, color: "#4A5075", maxWidth: 400, lineHeight: 1.7, margin: "0 0 40px" }}>
        The page you're looking for dropped the call. It may have been moved, deleted, or never existed in the first place.
      </p>

      {/* Status badge */}
      <div style={{
        display: "flex", alignItems: "center", gap: 8,
        padding: "6px 14px", borderRadius: 20, marginBottom: 40,
        background: "rgba(240,68,56,0.08)", border: "1px solid rgba(240,68,56,0.18)",
      }}>
        <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#F04438", animation: "pulse 1.5s infinite" }} />
        <span style={{ fontSize: 12, fontWeight: 600, color: "#F04438" }}>Connection Failed · Status 404</span>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.4; transform: scale(0.8); }
        }
      `}</style>

      {/* CTA */}
      <button onClick={() => nav("/")} style={{
        display: "flex", alignItems: "center", gap: 9,
        padding: "13px 28px", borderRadius: 12, border: "none", cursor: "pointer",
        background: "linear-gradient(135deg, #FF1493, #C2106E)",
        color: "white", fontSize: 15, fontWeight: 700, fontFamily: "inherit",
        boxShadow: "0 6px 22px rgba(255,20,147,0.35)",
        transition: "all 140ms",
      }}
        onMouseEnter={e => (e.currentTarget.style.transform = "translateY(-2px)")}
        onMouseLeave={e => (e.currentTarget.style.transform = "")}>
        <ArrowLeft size={16} />
        Back to Dashboard
      </button>

      {/* Footer credit */}
      <p style={{ position: "absolute", bottom: 24, fontSize: 11, color: "#1E2338" }}>
        CallMatrix · Powered by LearningShala
      </p>
    </div>
  );
}
