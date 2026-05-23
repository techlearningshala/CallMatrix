import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";

const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";

function get(path: string, params: Record<string, string> = {}) {
  const token = localStorage.getItem("cm_token");
  const url = new URL(API + path);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  return fetch(url.toString(), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  }).then(r => r.json());
}

function today() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function formatDur(s: number) {
  if (!s) return "0s";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function kpiColor(pct: number) {
  return pct >= 90 ? "#10B981" : pct >= 70 ? "#F59E0B" : "#EF4444";
}

function ProgressBar({ pct, color }: { pct: number; color: string }) {
  return (
    <div style={{ height: 4, background: "rgba(255,255,255,0.15)", borderRadius: 2, marginTop: 4 }}>
      <div style={{ width: `${Math.min(pct, 100)}%`, height: "100%", background: color, borderRadius: 2, transition: "width 0.8s ease" }} />
    </div>
  );
}

function getNetPts(e: any) {
  return Math.max(e.calls + Math.round((e.talk_time ?? 0) / 60) - (e.fake_dials ?? 0), 0);
}

const PAGE_SIZE = 10;

export default function Live() {
  const td = today();
  const [isPaused, setIsPaused] = useState(false);
  const [speed, setSpeed] = useState(25);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [lastUpdate, setLastUpdate] = useState(new Date());
  const navigate = useNavigate();

  const { data: rawEmployees = [], dataUpdatedAt } = useQuery({
    queryKey: ["live-employees", td],
    queryFn: () => get("/employees", { from_date: td, to_date: td, limit: "500" }),
    refetchInterval: 60000,
    select: (d: any) => Array.isArray(d) ? d.filter((e: any) => e.agent_name) : [],
  });

  useEffect(() => { if (dataUpdatedAt) setLastUpdate(new Date(dataUpdatedAt)); }, [dataUpdatedAt]);

  const agents = [...rawEmployees].sort((a: any, b: any) => getNetPts(b) - getNetPts(a));

  const teamLeaderMap: Record<string, any[]> = {};
  agents.forEach((e: any) => {
    const tl = e.team_leader ?? "Unassigned";
    if (!teamLeaderMap[tl]) teamLeaderMap[tl] = [];
    teamLeaderMap[tl].push(e);
  });
  const teamLeaders = Object.entries(teamLeaderMap).sort((a, b) => b[1].length - a[1].length);

  const agentPages = Math.ceil(agents.length / PAGE_SIZE);
  const tlPages = teamLeaders.length;
  const totalSections = agentPages + tlPages + 1;

  const totalCalls = agents.reduce((s: number, e: any) => s + (e.calls ?? 0), 0);
  const totalConnected = agents.reduce((s: number, e: any) => s + (e.connected ?? 0), 0);
  const totalTalk = agents.reduce((s: number, e: any) => s + (e.talk_time ?? 0), 0);
  const avgConnect = totalCalls > 0 ? Math.round(totalConnected / totalCalls * 100) : 0;

  const advance = useCallback(() => setSectionIndex(p => (p + 1) % totalSections), [totalSections]);

  useEffect(() => {
    if (isPaused || totalSections === 0) return;
    const t = setInterval(advance, speed * 1000);
    return () => clearInterval(t);
  }, [isPaused, speed, advance, totalSections]);

  let section: "agents" | "teamleader" | "topbottom" = "agents";
  let agentPage = 0;
  let tlIndex = 0;

  if (sectionIndex < agentPages) {
    section = "agents"; agentPage = sectionIndex;
  } else if (sectionIndex < agentPages + tlPages) {
    section = "teamleader"; tlIndex = sectionIndex - agentPages;
  } else {
    section = "topbottom";
  }

  const visibleAgents = agents.slice(agentPage * PAGE_SIZE, (agentPage + 1) * PAGE_SIZE);
  const currentTL = teamLeaders[tlIndex];
  const top3 = agents.slice(0, 3);
  const bottom3 = [...agents].reverse().slice(0, 3);

  function AgentRow({ e, rank }: { e: any; rank: number }) {
    const pts = getNetPts(e);
    const ptsPct = Math.min(pts / 320 * 100, 100);
    const crPct = Math.min((e.connect_rate ?? 0) / 60 * 100, 100);
    const talkMins = Math.round((e.talk_time ?? 0) / 60);
    const talkPct = Math.min(talkMins / 120 * 100, 100);
    return (
      <tr style={{ borderBottom: "1px solid #1E293B", background: rank % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent" }}>
        <td style={{ padding: "10px 12px", fontSize: 16, fontWeight: 800, color: rank <= 3 ? ["#FFD700","#C0C0C0","#CD7F32"][rank-1] : "#475569", width: 36, textAlign: "center" }}>{rank}</td>
        <td style={{ padding: "10px 12px" }}>
          <div style={{ fontWeight: 700, fontSize: 13 }}>{e.agent_name}</div>
          <div style={{ fontSize: 10, color: "#64748B" }}>{e.team_leader ?? "—"} · {e.manager ?? "—"}</div>
        </td>
        <td style={{ padding: "10px 12px", textAlign: "right", minWidth: 80 }}>
          <div style={{ color: kpiColor(crPct), fontWeight: 700 }}>{e.connect_rate ?? 0}%</div>
          <ProgressBar pct={crPct} color={kpiColor(crPct)} />
        </td>
        <td style={{ padding: "10px 12px", textAlign: "right", minWidth: 80 }}>
          <div style={{ color: kpiColor(talkPct), fontWeight: 700 }}>{talkMins}m</div>
          <ProgressBar pct={talkPct} color={kpiColor(talkPct)} />
        </td>
        <td style={{ padding: "10px 12px", textAlign: "right", minWidth: 100 }}>
          <div style={{ color: kpiColor(ptsPct), fontWeight: 800, fontSize: 16 }}>{pts}pts</div>
          {(e.fake_dials ?? 0) > 0 && <div style={{ fontSize: 9, color: "#EF4444" }}>⚠️ {e.fake_dials} fake</div>}
          <ProgressBar pct={ptsPct} color={kpiColor(ptsPct)} />
        </td>
      </tr>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0F172A", color: "white", fontFamily: "'Plus Jakarta Sans', Inter, system-ui, sans-serif", display: "flex", flexDirection: "column" }}>
      <style>{`
        @media (max-width: 768px) {
          .live-kpi-bar { flex-wrap: wrap; padding: 8px 12px !important; gap: 8px !important; }
          .live-kpi-values { gap: 12px !important; flex-wrap: wrap; }
          .live-kpi-item { font-size: 13px !important; }
          .live-kpi-label { font-size: 8px !important; }
          .live-controls { gap: 6px !important; }
          .live-content { padding: 8px 10px !important; overflow-x: auto; }
          .live-table { font-size: 11px !important; }
          .live-table td, .live-table th { padding: 6px 6px !important; }
          .live-topbottom { grid-template-columns: 1fr !important; }
          .live-team-kpis { flex-wrap: wrap !important; }
        }
      `}</style>

      {/* TOP KPI BAR */}
      <div className="live-kpi-bar" style={{ background: "#1E293B", borderBottom: "1px solid #334155", padding: "10px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div className="live-controls" style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <img src="/logo.png" alt="CallMatrix" style={{ width: 32, height: 32, objectFit: "contain" }}
            onError={e => { (e.target as HTMLImageElement).style.display = "none"; }} />
          <div>
            <p style={{ fontSize: 13, fontWeight: 800, color: "#ECEEF5", margin: 0 }}>CallMatrix</p>
            <p style={{ fontSize: 9, color: "#475569", margin: 0, letterSpacing: "0.1em", textTransform: "uppercase" }}>Live Dashboard</p>
          </div>
        </div>
        <div className="live-kpi-values" style={{ display: "flex", gap: 28 }}>
          {[
            { label: "Active Agents",  value: agents.length,                color: "#F97316" },
            { label: "Total Calls",    value: totalCalls.toLocaleString(),   color: "#8B5CF6" },
            { label: "Connected",      value: totalConnected.toLocaleString(), color: "#10B981" },
            { label: "Connect Rate",   value: `${avgConnect}%`,              color: avgConnect >= 60 ? "#10B981" : avgConnect >= 40 ? "#F59E0B" : "#EF4444" },
            { label: "Talk Time",      value: formatDur(totalTalk),           color: "#3B82F6" },
          ].map(k => (
            <div key={k.label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: 17, fontWeight: 800, color: k.color }}>{k.value}</div>
              <div style={{ fontSize: 9, color: "#475569", textTransform: "uppercase", letterSpacing: "0.06em" }}>{k.label}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 10, color: "#475569" }}>↻ {lastUpdate.toLocaleTimeString()}</span>
          <select value={speed} onChange={e => setSpeed(Number(e.target.value))}
            style={{ background: "#334155", border: "none", color: "white", padding: "4px 8px", borderRadius: 6, fontSize: 11 }}>
            <option value={15}>15s</option>
            <option value={25}>25s</option>
            <option value={45}>45s</option>
          </select>
          <button onClick={() => setIsPaused(p => !p)}
            style={{ background: isPaused ? "#10B981" : "#EF4444", border: "none", color: "white", padding: "4px 12px", borderRadius: 6, fontSize: 11, cursor: "pointer", fontWeight: 700 }}>
            {isPaused ? "▶ Resume" : "⏸ Pause"}
          </button>
          <button onClick={() => document.documentElement.requestFullscreen?.()}
            style={{ background: "#334155", border: "none", color: "white", padding: "4px 8px", borderRadius: 6, fontSize: 11, cursor: "pointer" }}>⛶</button>
          <button onClick={() => navigate("/")}
            style={{ background: "#334155", border: "none", color: "white", padding: "4px 10px", borderRadius: 6, fontSize: 11, cursor: "pointer" }}>🏠 Home</button>
        </div>
      </div>

      {/* SECTION PROGRESS BAR */}
      <div style={{ background: "#1E293B", padding: "6px 24px", display: "flex", gap: 3, alignItems: "center" }}>
        {Array.from({ length: totalSections }).map((_, i) => (
          <div key={i} onClick={() => setSectionIndex(i)}
            style={{ height: 3, flex: 1, borderRadius: 2, cursor: "pointer",
              background: i < sectionIndex ? "#334155" : i === sectionIndex ? "#FF1493" : "#1E293B",
              transition: "background 0.3s" }} />
        ))}
        <span style={{ fontSize: 9, color: "#475569", marginLeft: 8, whiteSpace: "nowrap" }}>{sectionIndex + 1}/{totalSections}</span>
      </div>

      {/* MAIN CONTENT */}
      <div className="live-content" style={{ flex: 1, padding: "16px 24px", overflow: "auto" }}>

        {/* AGENT LEADERBOARD */}
        {section === "agents" && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>🏆 Agent Leaderboard — Today</h2>
              <span style={{ fontSize: 12, color: "#64748B" }}>
                {agentPage * PAGE_SIZE + 1}–{Math.min((agentPage + 1) * PAGE_SIZE, agents.length)} of {agents.length} agents · Page {agentPage + 1}/{agentPages}
              </span>
            </div>
            <table className="live-table" style={{ width: "100%", borderCollapse: "collapse", minWidth: 320 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #334155" }}>
                  {["#", "Agent · Team Lead · Manager", "Connect%", "Talk Time", "Points"].map(h => (
                    <th key={h} style={{ padding: "8px 12px", fontSize: 10, fontWeight: 600, color: "#475569", textTransform: "uppercase", letterSpacing: "0.06em", textAlign: h === "#" || h.includes("Agent") ? "left" : "right" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleAgents.map((e: any, i: number) => (
                  <AgentRow key={e.agent_name} e={e} rank={agentPage * PAGE_SIZE + i + 1} />
                ))}
              </tbody>
            </table>
          </>
        )}

        {/* TEAM LEADER WISE */}
        {section === "teamleader" && currentTL && (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
              <div>
                <h2 style={{ fontSize: 18, fontWeight: 800, margin: 0 }}>👥 Team: {currentTL[0]}</h2>
                <div style={{ fontSize: 11, color: "#64748B", marginTop: 2 }}>
                  {currentTL[1][0]?.manager ? `Manager: ${currentTL[1][0].manager}` : ""} · {currentTL[1].length} agents
                </div>
              </div>
              <span style={{ fontSize: 12, color: "#64748B" }}>Team {tlIndex + 1} of {tlPages}</span>
            </div>
            <div className="live-team-kpis" style={{ display: "flex", gap: 16, marginBottom: 16 }}>
              {(() => {
                const tlAgents = currentTL[1];
                const tlCalls = tlAgents.reduce((s: number, e: any) => s + (e.calls ?? 0), 0);
                const tlConn = tlAgents.reduce((s: number, e: any) => s + (e.connected ?? 0), 0);
                const tlTalk = tlAgents.reduce((s: number, e: any) => s + (e.talk_time ?? 0), 0);
                const tlCR = tlCalls > 0 ? Math.round(tlConn / tlCalls * 100) : 0;
                const tlPts = tlAgents.reduce((s: number, e: any) => s + getNetPts(e), 0);
                return [
                  { label: "Total Calls",  value: tlCalls,           color: "#8B5CF6" },
                  { label: "Connected",    value: tlConn,            color: "#10B981" },
                  { label: "Connect Rate", value: `${tlCR}%`,        color: kpiColor(tlCR / 60 * 100) },
                  { label: "Talk Time",    value: formatDur(tlTalk),  color: "#3B82F6" },
                  { label: "Total Points", value: tlPts,              color: "#F97316" },
                ].map(k => (
                  <div key={k.label} style={{ background: "#1E293B", borderRadius: 8, padding: "10px 16px", flex: 1, textAlign: "center" }}>
                    <div style={{ fontSize: 20, fontWeight: 800, color: k.color }}>{k.value}</div>
                    <div style={{ fontSize: 9, color: "#475569", textTransform: "uppercase" }}>{k.label}</div>
                  </div>
                ));
              })()}
            </div>
            <table className="live-table" style={{ width: "100%", borderCollapse: "collapse", minWidth: 320 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #334155" }}>
                  {["#", "Agent", "Calls", "Connect%", "Talk Time", "Points"].map(h => (
                    <th key={h} style={{ padding: "7px 12px", fontSize: 10, fontWeight: 600, color: "#475569", textTransform: "uppercase", letterSpacing: "0.06em", textAlign: h==="#"||h==="Agent" ? "left" : "right" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {currentTL[1].map((e: any, i: number) => {
                  const pts = getNetPts(e);
                  const ptsPct = Math.min(pts / 320 * 100, 100);
                  const crPct = Math.min((e.connect_rate ?? 0) / 60 * 100, 100);
                  const talkMins = Math.round((e.talk_time ?? 0) / 60);
                  const talkPct = Math.min(talkMins / 120 * 100, 100);
                  const rank = i + 1;
                  const isBottom = rank > currentTL[1].length - 3;
                  return (
                    <tr key={e.agent_name} style={{ borderBottom: "1px solid #1E293B",
                      background: rank <= 3 ? "rgba(16,185,129,0.05)" : isBottom ? "rgba(239,68,68,0.05)" : "transparent" }}>
                      <td style={{ padding: "9px 12px", fontWeight: 800, fontSize: 14, width: 36, textAlign: "center",
                        color: rank===1?"#FFD700":rank===2?"#C0C0C0":rank===3?"#CD7F32":isBottom?"#EF4444":"#475569" }}>
                        {rank===1?"🥇":rank===2?"🥈":rank===3?"🥉":rank}
                      </td>
                      <td style={{ padding: "9px 12px", fontWeight: 700, fontSize: 13 }}>{e.agent_name}</td>
                      <td style={{ padding: "9px 12px", textAlign: "right", fontWeight: 700 }}>{e.calls}</td>
                      <td style={{ padding: "9px 12px", textAlign: "right", minWidth: 80 }}>
                        <div style={{ color: kpiColor(crPct), fontWeight: 700 }}>{e.connect_rate ?? 0}%</div>
                        <ProgressBar pct={crPct} color={kpiColor(crPct)} />
                      </td>
                      <td style={{ padding: "9px 12px", textAlign: "right", minWidth: 80 }}>
                        <div style={{ color: kpiColor(talkPct), fontWeight: 700 }}>{talkMins}m</div>
                        <ProgressBar pct={talkPct} color={kpiColor(talkPct)} />
                      </td>
                      <td style={{ padding: "9px 12px", textAlign: "right", minWidth: 100 }}>
                        <div style={{ color: kpiColor(ptsPct), fontWeight: 800, fontSize: 15 }}>{pts}pts</div>
                        {(e.fake_dials??0)>0 && <div style={{ fontSize: 9, color: "#EF4444" }}>⚠️{e.fake_dials} fake</div>}
                        <ProgressBar pct={ptsPct} color={kpiColor(ptsPct)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </>
        )}

        {/* TOP 3 & BOTTOM 3 */}
        {section === "topbottom" && (
          <>
            <h2 style={{ fontSize: 18, fontWeight: 800, marginBottom: 16, textAlign: "center" }}>🌟 Overall Top & Bottom Performers — Today</h2>
            <div className="live-topbottom" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#10B981", marginBottom: 12 }}>🏆 Top 3 Performers</div>
                {top3.map((e: any, i: number) => {
                  const pts = getNetPts(e);
                  const ptsPct = Math.min(pts / 320 * 100, 100);
                  return (
                    <div key={e.agent_name} style={{ background: "#1E293B", borderRadius: 12, padding: "16px 20px", marginBottom: 12, border: `1px solid ${["#FFD700","#C0C0C0","#CD7F32"][i]}40` }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <span style={{ fontSize: 36 }}>{["🥇","🥈","🥉"][i]}</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 16, fontWeight: 800 }}>{e.agent_name}</div>
                          <div style={{ fontSize: 11, color: "#64748B" }}>{e.team_leader ?? "—"} · {e.manager ?? "—"}</div>
                          <div style={{ display: "flex", gap: 16, marginTop: 6 }}>
                            <span style={{ fontSize: 12, color: "#94A3B8" }}>{e.calls} calls</span>
                            <span style={{ fontSize: 12, color: "#10B981" }}>{e.connect_rate ?? 0}% CR</span>
                            <span style={{ fontSize: 12, color: "#3B82F6" }}>{Math.round((e.talk_time ?? 0) / 60)}m</span>
                          </div>
                          <ProgressBar pct={ptsPct} color={kpiColor(ptsPct)} />
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: 28, fontWeight: 900, color: kpiColor(ptsPct) }}>{pts}</div>
                          <div style={{ fontSize: 10, color: "#64748B" }}>pts</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "#EF4444", marginBottom: 12 }}>💪 Needs Boost</div>
                {bottom3.map((e: any) => {
                  const pts = getNetPts(e);
                  const ptsPct = Math.min(pts / 320 * 100, 100);
                  return (
                    <div key={e.agent_name} style={{ background: "#1E293B", borderRadius: 12, padding: "16px 20px", marginBottom: 12, border: "1px solid #EF444420" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                        <span style={{ fontSize: 36 }}>⚡</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 16, fontWeight: 800 }}>{e.agent_name}</div>
                          <div style={{ fontSize: 11, color: "#64748B" }}>{e.team_leader ?? "—"} · {e.manager ?? "—"}</div>
                          <div style={{ display: "flex", gap: 16, marginTop: 6 }}>
                            <span style={{ fontSize: 12, color: "#94A3B8" }}>{e.calls} calls</span>
                            <span style={{ fontSize: 12, color: "#F59E0B" }}>{e.connect_rate ?? 0}% CR</span>
                            <span style={{ fontSize: 12, color: "#3B82F6" }}>{Math.round((e.talk_time ?? 0) / 60)}m</span>
                          </div>
                          <ProgressBar pct={ptsPct} color={kpiColor(ptsPct)} />
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: 28, fontWeight: 900, color: "#EF4444" }}>{pts}</div>
                          <div style={{ fontSize: 10, color: "#64748B" }}>pts</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>

      {/* BOTTOM BAR */}
      <div style={{ background: "#1E293B", borderTop: "1px solid #334155", padding: "6px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 10, color: "#475569" }}>
          {new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </span>
        <span style={{ fontSize: 10, color: "#475569" }}>Auto-refreshes every 60s · Powered by LearningShala</span>
        <span style={{ fontSize: 10, color: isPaused ? "#F59E0B" : "#10B981", fontWeight: 700 }}>
          {isPaused ? "⏸ PAUSED" : "● LIVE"}
        </span>
      </div>
    </div>
  );
}
