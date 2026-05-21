import { useState, useEffect, useCallback } from "react";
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
  return new Date().toISOString().slice(0, 10);
}

function formatDur(s: number) {
  if (!s) return "0s";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${sec}s`;
  return `${sec}s`;
}

function ProgressBar({ pct, color }: { pct: number; color: string }) {
  return (
    <div style={{ height: 4, background: "rgba(255,255,255,0.15)", borderRadius: 2, marginTop: 4 }}>
      <div style={{ width: `${Math.min(pct, 100)}%`, height: "100%", background: color, borderRadius: 2, transition: "width 0.5s ease" }} />
    </div>
  );
}

function kpiColor(pct: number) {
  return pct >= 90 ? "#10B981" : pct >= 70 ? "#F59E0B" : "#EF4444";
}

const PAGE_SIZE = 10;
const SECTION_DURATION = 25000; // 25 seconds per page

export default function Live() {
  const td = today();

  // Fetch all employees for today
  const { data: employees = [], dataUpdatedAt } = useQuery({
    queryKey: ["live-employees", td],
    queryFn: () => get("/employees", { from_date: td, to_date: td, limit: "200" }),
    refetchInterval: 60000,
    select: (d: any) => Array.isArray(d) ? d.filter((e: any) => e.agent_name) : [],
  });

  // Fetch teams
  const { data: teams = [] } = useQuery({
    queryKey: ["live-teams"],
    queryFn: () => get("/teams"),
    select: (d: any) => Array.isArray(d) ? d : [],
  });

  const [sectionIndex, setSectionIndex] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [speed, setSpeed] = useState(25);
  const [lastUpdate, setLastUpdate] = useState(new Date());

  // Sort employees by points desc
  const sorted = [...employees].sort((a: any, b: any) => {
    const aPts = a.calls + Math.round((a.talk_time ?? 0) / 60) - (a.fake_dials ?? 0);
    const bPts = b.calls + Math.round((b.talk_time ?? 0) / 60) - (b.fake_dials ?? 0);
    return bPts - aPts;
  });

  const totalAgentPages = Math.ceil(sorted.length / PAGE_SIZE);
  const top3 = sorted.slice(0, 3);
  const bottom3 = [...sorted].reverse().slice(0, 3);

  // Team summary
  const teamSummary = teams.map((t: any) => {
    const members = employees.filter((e: any) => e.team_name === t.name);
    const calls = members.reduce((s: number, e: any) => s + (e.calls ?? 0), 0);
    const connected = members.reduce((s: number, e: any) => s + (e.connected ?? 0), 0);
    const talkTime = members.reduce((s: number, e: any) => s + (e.talk_time ?? 0), 0);
    const connectRate = calls > 0 ? Math.round(connected / calls * 100) : 0;
    return { name: t.name, members: members.length, calls, connected, connectRate, talkTime };
  }).filter((t: any) => t.calls > 0).sort((a: any, b: any) => b.calls - a.calls);

  const totalTeamPages = Math.ceil(teamSummary.length / PAGE_SIZE);

  // Sections: agent pages + team pages + top/bottom
  const totalSections = totalAgentPages + totalTeamPages + 1;

  const advance = useCallback(() => {
    setSectionIndex(prev => (prev + 1) % totalSections);
  }, [totalSections]);

  useEffect(() => {
    if (isPaused || totalSections === 0) return;
    const t = setInterval(advance, speed * 1000);
    return () => clearInterval(t);
  }, [isPaused, speed, advance, totalSections]);

  useEffect(() => {
    if (dataUpdatedAt) setLastUpdate(new Date(dataUpdatedAt));
  }, [dataUpdatedAt]);

  // Determine what to show
  let section: "agents" | "teams" | "topperbottom" = "agents";
  let agentPage = 0;
  let teamPage = 0;

  if (sectionIndex < totalAgentPages) {
    section = "agents";
    agentPage = sectionIndex;
  } else if (sectionIndex < totalAgentPages + totalTeamPages) {
    section = "teams";
    teamPage = sectionIndex - totalAgentPages;
  } else {
    section = "topperbottom";
  }

  const visibleAgents = sorted.slice(agentPage * PAGE_SIZE, (agentPage + 1) * PAGE_SIZE);
  const visibleTeams = teamSummary.slice(teamPage * PAGE_SIZE, (teamPage + 1) * PAGE_SIZE);

  // KPI totals
  const totalCalls = employees.reduce((s: number, e: any) => s + (e.calls ?? 0), 0);
  const totalConnected = employees.reduce((s: number, e: any) => s + (e.connected ?? 0), 0);
  const totalTalk = employees.reduce((s: number, e: any) => s + (e.talk_time ?? 0), 0);
  const avgConnect = totalCalls > 0 ? Math.round(totalConnected / totalCalls * 100) : 0;

  return (
    <div style={{ minHeight: "100vh", background: "#0F172A", color: "white", fontFamily: "Inter, sans-serif", display: "flex", flexDirection: "column" }}>

      {/* TOP KPI BAR */}
      <div style={{ background: "#1E293B", borderBottom: "1px solid #334155", padding: "10px 24px", display: "flex", alignItems: "center", gap: 32, justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <img src="/logo.jpeg" alt="logo" style={{ height: 32, objectFit: "contain" }} />
          <span style={{ fontSize: 14, fontWeight: 700, color: "#94A3B8" }}>LIVE DASHBOARD</span>
        </div>
        <div style={{ display: "flex", gap: 32 }}>
          {[
            { label: "Total Calls", value: totalCalls.toLocaleString(), color: "#8B5CF6" },
            { label: "Connected", value: totalConnected.toLocaleString(), color: "#10B981" },
            { label: "Connect Rate", value: `${avgConnect}%`, color: avgConnect >= 60 ? "#10B981" : avgConnect >= 40 ? "#F59E0B" : "#EF4444" },
            { label: "Talk Time", value: formatDur(totalTalk), color: "#3B82F6" },
            { label: "Active Agents", value: employees.length.toString(), color: "#F97316" },
          ].map(k => (
            <div key={k.label} style={{ textAlign: "center" }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: k.color }}>{k.value}</div>
              <div style={{ fontSize: 10, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>{k.label}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 10, color: "#475569" }}>Updated {lastUpdate.toLocaleTimeString()}</span>
          <select value={speed} onChange={e => setSpeed(Number(e.target.value))}
            style={{ background: "#334155", border: "none", color: "white", padding: "4px 8px", borderRadius: 6, fontSize: 12 }}>
            <option value={15}>15s</option>
            <option value={25}>25s</option>
            <option value={45}>45s</option>
          </select>
          <button onClick={() => setIsPaused(p => !p)}
            style={{ background: isPaused ? "#10B981" : "#EF4444", border: "none", color: "white", padding: "4px 12px", borderRadius: 6, fontSize: 12, cursor: "pointer", fontWeight: 600 }}>
            {isPaused ? "▶ Resume" : "⏸ Pause"}
          </button>
          <button onClick={() => document.documentElement.requestFullscreen?.()}
            style={{ background: "#334155", border: "none", color: "white", padding: "4px 8px", borderRadius: 6, fontSize: 12, cursor: "pointer" }}>⛶</button>
        </div>
      </div>

      {/* SECTION INDICATOR */}
      <div style={{ background: "#1E293B", padding: "6px 24px", display: "flex", gap: 4, alignItems: "center" }}>
        {Array.from({ length: totalSections }).map((_, i) => (
          <div key={i} onClick={() => setSectionIndex(i)} style={{ height: 3, flex: 1, borderRadius: 2, cursor: "pointer",
            background: i === sectionIndex ? "#FF1493" : "#334155", transition: "background 0.3s" }} />
        ))}
        <span style={{ fontSize: 10, color: "#475569", marginLeft: 8, whiteSpace: "nowrap" }}>
          {sectionIndex + 1}/{totalSections}
        </span>
      </div>

      {/* MAIN CONTENT */}
      <div style={{ flex: 1, padding: "20px 24px" }}>

        {/* AGENT LEADERBOARD SECTION */}
        {section === "agents" && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h2 style={{ fontSize: 20, fontWeight: 800, color: "white", margin: 0 }}>
                🏆 Agent Leaderboard — Today
              </h2>
              <span style={{ fontSize: 13, color: "#64748B" }}>
                Page {agentPage + 1} of {totalAgentPages} · Agents {agentPage * PAGE_SIZE + 1}–{Math.min((agentPage + 1) * PAGE_SIZE, sorted.length)} of {sorted.length}
              </span>
            </div>
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #334155" }}>
                  {["#", "Agent", "Team", "Calls", "Connected", "Connect%", "Talk Time", "Points"].map(h => (
                    <th key={h} style={{ padding: "8px 12px", fontSize: 11, fontWeight: 600, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em", textAlign: h === "#" || h === "Agent" || h === "Team" ? "left" : "right" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visibleAgents.map((e: any, i: number) => {
                  const rank = agentPage * PAGE_SIZE + i + 1;
                  const pts = e.calls + Math.round((e.talk_time ?? 0) / 60) - (e.fake_dials ?? 0);
                  const ptsPct = Math.min(pts / 320 * 100, 100);
                  const crPct = Math.min((e.connect_rate ?? 0) / 60 * 100, 100);
                  return (
                    <tr key={e.agent_name} style={{ borderBottom: "1px solid #1E293B", background: i % 2 === 0 ? "rgba(255,255,255,0.02)" : "transparent" }}>
                      <td style={{ padding: "12px", fontSize: 18, fontWeight: 800, color: rank <= 3 ? ["#FFD700","#C0C0C0","#CD7F32"][rank-1] : "#475569", width: 40 }}>{rank}</td>
                      <td style={{ padding: "12px", fontWeight: 700, fontSize: 14 }}>{e.agent_name}</td>
                      <td style={{ padding: "12px", fontSize: 12, color: "#94A3B8" }}>{e.team_name ?? "—"}</td>
                      <td style={{ padding: "12px", textAlign: "right", fontWeight: 700 }}>{e.calls}</td>
                      <td style={{ padding: "12px", textAlign: "right", color: "#10B981", fontWeight: 700 }}>{e.connected}</td>
                      <td style={{ padding: "12px", textAlign: "right", minWidth: 90 }}>
                        <div style={{ color: kpiColor(crPct), fontWeight: 700 }}>{e.connect_rate ?? 0}%</div>
                        <ProgressBar pct={crPct} color={kpiColor(crPct)} />
                      </td>
                      <td style={{ padding: "12px", textAlign: "right" }}>{formatDur(e.talk_time ?? 0)}</td>
                      <td style={{ padding: "12px", textAlign: "right", minWidth: 100 }}>
                        <div style={{ color: kpiColor(ptsPct), fontWeight: 800, fontSize: 15 }}>{pts}pts</div>
                        <ProgressBar pct={ptsPct} color={kpiColor(ptsPct)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* TEAM SUMMARY SECTION */}
        {section === "teams" && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
              <h2 style={{ fontSize: 20, fontWeight: 800, color: "white", margin: 0 }}>👥 Team Performance — Today</h2>
              <span style={{ fontSize: 13, color: "#64748B" }}>Page {teamPage + 1} of {totalTeamPages}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 }}>
              {visibleTeams.map((t: any) => {
                const crPct = Math.min(t.connectRate / 60 * 100, 100);
                return (
                  <div key={t.name} style={{ background: "#1E293B", borderRadius: 12, padding: 20, border: "1px solid #334155" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
                      <div>
                        <div style={{ fontSize: 15, fontWeight: 800 }}>{t.name}</div>
                        <div style={{ fontSize: 11, color: "#64748B" }}>{t.members} agents</div>
                      </div>
                      <div style={{ fontSize: 24, fontWeight: 900, color: kpiColor(crPct) }}>{t.connectRate}%</div>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                      {[
                        { label: "Calls", value: t.calls },
                        { label: "Connected", value: t.connected },
                        { label: "Talk Time", value: formatDur(t.talkTime) },
                      ].map(m => (
                        <div key={m.label} style={{ textAlign: "center" }}>
                          <div style={{ fontSize: 16, fontWeight: 700 }}>{m.value}</div>
                          <div style={{ fontSize: 9, color: "#64748B", textTransform: "uppercase" }}>{m.label}</div>
                        </div>
                      ))}
                    </div>
                    <ProgressBar pct={crPct} color={kpiColor(crPct)} />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TOP & BOTTOM PERFORMERS */}
        {section === "topperbottom" && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24 }}>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 16 }}>🥇 Top Performers</h2>
              {top3.map((e: any, i: number) => {
                const pts = e.calls + Math.round((e.talk_time ?? 0) / 60) - (e.fake_dials ?? 0);
                const medals = ["🥇", "🥈", "🥉"];
                return (
                  <div key={e.agent_name} style={{ background: "#1E293B", borderRadius: 12, padding: 16, marginBottom: 12, border: "1px solid #334155", display: "flex", alignItems: "center", gap: 16 }}>
                    <span style={{ fontSize: 32 }}>{medals[i]}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 16, fontWeight: 800 }}>{e.agent_name}</div>
                      <div style={{ fontSize: 11, color: "#64748B" }}>{e.team_name ?? "—"}</div>
                      <div style={{ display: "flex", gap: 16, marginTop: 6 }}>
                        <span style={{ fontSize: 12, color: "#94A3B8" }}>{e.calls} calls</span>
                        <span style={{ fontSize: 12, color: "#10B981" }}>{e.connect_rate ?? 0}% CR</span>
                        <span style={{ fontSize: 12, color: "#3B82F6" }}>{formatDur(e.talk_time ?? 0)}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 24, fontWeight: 900, color: "#10B981" }}>{pts}</div>
                      <div style={{ fontSize: 10, color: "#64748B" }}>pts</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 16 }}>💪 Needs Boost</h2>
              {bottom3.map((e: any) => {
                const pts = e.calls + Math.round((e.talk_time ?? 0) / 60) - (e.fake_dials ?? 0);
                return (
                  <div key={e.agent_name} style={{ background: "#1E293B", borderRadius: 12, padding: 16, marginBottom: 12, border: "1px solid #334155", display: "flex", alignItems: "center", gap: 16 }}>
                    <span style={{ fontSize: 28, color: "#EF4444" }}>⚡</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 16, fontWeight: 800 }}>{e.agent_name}</div>
                      <div style={{ fontSize: 11, color: "#64748B" }}>{e.team_name ?? "—"}</div>
                      <div style={{ display: "flex", gap: 16, marginTop: 6 }}>
                        <span style={{ fontSize: 12, color: "#94A3B8" }}>{e.calls} calls</span>
                        <span style={{ fontSize: 12, color: "#F59E0B" }}>{e.connect_rate ?? 0}% CR</span>
                        <span style={{ fontSize: 12, color: "#3B82F6" }}>{formatDur(e.talk_time ?? 0)}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 24, fontWeight: 900, color: "#EF4444" }}>{pts}</div>
                      <div style={{ fontSize: 10, color: "#64748B" }}>pts</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM TICKER */}
      <div style={{ background: "#1E293B", borderTop: "1px solid #334155", padding: "8px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 11, color: "#475569" }}>
          {new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </span>
        <span style={{ fontSize: 11, color: "#475569" }}>Auto-refreshes every 60s · Data from Smartflo + Callyzer</span>
        <span style={{ fontSize: 11, color: isPaused ? "#F59E0B" : "#10B981" }}>
          {isPaused ? "⏸ Paused" : "▶ Live"}
        </span>
      </div>
    </div>
  );
}
