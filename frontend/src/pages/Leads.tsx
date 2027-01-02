import { useState } from "react";
import { ChevronLeft, ChevronRight, Search, Download } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useLeads, useTeams, usePermissions, useTeamLeaders } from "../api/hooks";
import { get as apiGet } from "../api/client";
import { useAuth } from "../lib/auth";
import { useQuery } from "@tanstack/react-query";
import { maskPhone } from "../lib/utils";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, formatDateShort } from "../lib/utils";

const PAGE_SIZE = 50;
const SOURCE_OPTS: { value: Source; label: string }[] = [
  { value: "all",      label: "All"      },
  { value: "smartflo", label: "Smartflo" },
  { value: "callyzer", label: "Callyzer" },
];

export default function Leads() {
  const { data: perms } = usePermissions();
  const canViewPhone = perms?.leads?.view_phone ?? true;
  const canExport = perms?.leads?.export ?? true;

  const [activeTab, setActiveTab] = useState<"engagement"|"stats"|"audit">("engagement");
  const [selectedLead, setSelectedLead] = useState<string>("");
  const [expandedAuditId, setExpandedAuditId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  async function exportCSV() {
    const token = localStorage.getItem("cm_token");
    const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";
    const baseParams: any = { ...dates, limit: "200", source };
    if (search) baseParams.search = search;
    if (teamId) baseParams.team_id = String(teamId);
    if (minCalls) baseParams.min_calls = minCalls;
    if (maxCalls) baseParams.max_calls = maxCalls;
    if (firstContactAfter) baseParams.first_contact_after = firstContactAfter;
    if (firstContactBefore) baseParams.first_contact_before = firstContactBefore;
    if (lastContactAfter) baseParams.last_contact_after = lastContactAfter;
    if (lastContactBefore) baseParams.last_contact_before = lastContactBefore;
    if (crmCreatedAfter) baseParams.crm_created_after = crmCreatedAfter;
    if (crmCreatedBefore) baseParams.crm_created_before = crmCreatedBefore;
    if (connectedFilter) baseParams.connected_filter = connectedFilter;
    if (crmMatch) baseParams.crm_match = crmMatch;

    setExporting(true);
    setExportProgress(0);

    try {
      const firstRes = await fetch(`${API}/leads?${new URLSearchParams({ ...baseParams, page: "1" })}`, { headers: { Authorization: `Bearer ${token}` } });
      const firstData = await firstRes.json();
      const total = firstData?.total ?? 0;
      if (!total) { alert("No data to export"); return; }

      const totalPages = Math.ceil(total / 200);
      let results: any[] = firstData?.results ?? [];
      setExportProgress(Math.round(1 / totalPages * 100));

      for (let p = 2; p <= totalPages; p++) {
        const res = await fetch(`${API}/leads?${new URLSearchParams({ ...baseParams, page: String(p) })}`, { headers: { Authorization: `Bearer ${token}` } });
        const d = await res.json();
        results = results.concat(d?.results ?? []);
        setExportProgress(Math.round(p / totalPages * 100));
      }

      const headers = ["Date Range", "Client Number", "Name", "Email", "Owner", "CRM Created", "Calls", "Connected", "Talk Time (min)", "Avg Duration (sec)", "Reps", "First Call", "Last Call"];
      const rows = results.map((l: any) => [
        `${dates.from_date} to ${dates.to_date}`,
        canViewPhone ? `="${l.client_number ?? ""}"` : maskPhone(l.client_number),
        l.crm_name ?? "",
        l.crm_email ?? "",
        l.crm_owner ?? "",
        l.crm_created_at ? new Date(l.crm_created_at).toLocaleDateString("en-IN") : "",
        l.calls, l.connected,
        Math.round((l.talk_time ?? 0) / 60),
        l.avg_duration ?? 0, l.reps,
        l.first_contact ? new Date(l.first_contact).toLocaleDateString("en-IN") : "",
        l.last_contact ? new Date(l.last_contact).toLocaleDateString("en-IN") : "",
      ]);
      const csv = [headers, ...rows].map(r => r.join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `leads_${dates.from_date}_to_${dates.to_date}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } finally {
      setExporting(false);
      setExportProgress(0);
    }
  }
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate, timeWindow, setTimeWindow } = useDateRange("today");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<Source>("all");
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const { data: teamsData } = useTeams();
  const { data: teamLeadersData } = useTeamLeaders();
  const { data: auditHistory } = useQuery({
    queryKey: ["audit-lead", selectedLead, activeTab],
    queryFn: () => apiGet<any>(`/audit/submissions`, { ...(selectedLead ? { client_number: selectedLead } : {}), limit: 100 }),
    enabled: activeTab === "audit",
  });
  const { user } = useAuth();
  const roleLevel = (user as any)?.role_level ?? 5;
  const [showFilters, setShowFilters] = useState(false);
  const [teamLeader, setTeamLeader] = useState("");
  const [minCalls, setMinCalls] = useState("");
  const [maxCalls, setMaxCalls] = useState("");
  const [firstContactAfter, setFirstContactAfter] = useState("");
  const [firstContactBefore, setFirstContactBefore] = useState("");
  const [lastContactAfter, setLastContactAfter] = useState("");
  const [lastContactBefore, setLastContactBefore] = useState("");
  const [crmCreatedAfter, setCrmCreatedAfter] = useState("");
  const [crmCreatedBefore, setCrmCreatedBefore] = useState("");
  const [connectedFilter, setConnectedFilter] = useState("");
  const [crmMatch, setCrmMatch] = useState("");
  const hasAdvancedFilters = !!(minCalls || maxCalls || firstContactAfter || firstContactBefore || lastContactAfter || lastContactBefore || crmCreatedAfter || crmCreatedBefore || connectedFilter || crmMatch);
  const params = { 
    ...dates, page, limit: PAGE_SIZE, source, 
    ...(search && { search }), 
    ...(teamId ? { team_id: teamId } : {}),
    ...(minCalls && { min_calls: minCalls }),
    ...(maxCalls && { max_calls: maxCalls }),
    ...(firstContactAfter && { first_contact_after: firstContactAfter }),
    ...(firstContactBefore && { first_contact_before: firstContactBefore }),
    ...(lastContactAfter && { last_contact_after: lastContactAfter }),
    ...(lastContactBefore && { last_contact_before: lastContactBefore }),
    ...(crmCreatedAfter && { crm_created_after: crmCreatedAfter }),
    ...(crmCreatedBefore && { crm_created_before: crmCreatedBefore }),
    ...(connectedFilter && { connected_filter: connectedFilter }),
    ...(crmMatch && { crm_match: crmMatch }),
    ...(teamLeader && { team_leader: teamLeader }),
  };
  const { data, isLoading } = useLeads(params);
  const { data: statsData, isLoading: statsLoading } = useQuery({
    queryKey: ["leads-stats", dates, source, teamId, crmMatch, crmCreatedAfter, crmCreatedBefore],
    queryFn: async () => {
      const token = localStorage.getItem("cm_token");
      const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";
      const p = new URLSearchParams({ ...dates, source, ...(teamId ? { team_id: String(teamId) } : {}), ...(crmMatch ? { crm_match: crmMatch } : {}), ...(crmCreatedAfter ? { crm_created_after: crmCreatedAfter } : {}), ...(crmCreatedBefore ? { crm_created_before: crmCreatedBefore } : {}) } as any);
      const r = await fetch(`${API}/leads/engagement-stats?${p}`, { headers: { Authorization: `Bearer ${token}` } });
      return r.json();
    },
    staleTime: 60000,
    enabled: activeTab === "stats",
  });
  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 1;
  const sum = data?.summary;

  const selSt: React.CSSProperties = {
    fontSize: 12.5, fontFamily: "inherit", border: "1px solid var(--border)",
    borderRadius: "var(--r-md)", padding: "7px 12px", background: "var(--card)",
    color: "var(--muted)", cursor: "pointer", outline: "none", fontWeight: 500,
  };

  return (
    <Layout>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 22, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: "var(--ink)", margin: 0, letterSpacing: "-0.5px" }}>Lead Engagement</h1>
          <p style={{ fontSize: 13, color: "var(--muted)", margin: "3px 0 0" }}>Track how leads are being contacted</p>
        </div>
        <DateFilter timeWindow={timeWindow} onTimeWindow={(window => { setTimeWindow(window); setPage(1); })} preset={preset} fromDate={fromDate} toDate={toDate} onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* Tabs */}
      <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3, marginBottom: 20, width: "fit-content" }}>
        {[{ v: "engagement", l: "Lead Engagement" }, { v: "stats", l: "Engagement Statistics" }, { v: "audit", l: "🎯 Audit History" }].map(t => (
          <button key={t.v} onClick={() => setActiveTab(t.v as any)}
            style={{ padding: "6px 16px", borderRadius: "var(--r-sm)", border: "none", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
              background: activeTab === t.v ? "var(--card)" : "transparent",
              color: activeTab === t.v ? "var(--accent)" : "var(--muted)",
              boxShadow: activeTab === t.v ? "var(--shadow-sm)" : "none" }}>
            {t.l}
          </button>
        ))}
      </div>
      {activeTab === "engagement" && <>
      {/* Source + Team */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 22, flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 2, background: "var(--subtle)", border: "1px solid var(--border)", borderRadius: "var(--r-md)", padding: 3 }}>
          {SOURCE_OPTS.map(opt => (
            <button key={opt.value} onClick={() => { setSource(opt.value); setPage(1); }}
              style={{
                padding: "5px 18px", borderRadius: 9, border: "none",
                fontSize: 12.5, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
                background: source === opt.value ? "var(--accent)" : "transparent",
                color: source === opt.value ? "white" : "var(--muted)",
                boxShadow: source === opt.value ? "0 4px 12px rgba(255,20,147,0.28)" : "none",
                transition: "all 120ms",
              }}>{opt.label}</button>
          ))}
        </div>
        {roleLevel <= 2 && (
          <select value={teamId ?? ""} onChange={e => { setTeamId(e.target.value ? Number(e.target.value) : undefined); setPage(1); }}
            style={{ ...selSt, color: teamId ? "var(--accent)" : "var(--muted)" }}>
            <option value="">All Teams</option>
            {(teamsData ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        )}
        {roleLevel <= 3 && (teamLeadersData ?? []).length > 0 && (
          <select value={teamLeader} onChange={e => { setTeamLeader(e.target.value); setPage(1); }}
            style={{ ...selSt, color: teamLeader ? "var(--accent)" : "var(--muted)" }}>
            <option value="">All Team Leaders</option>
            {(teamLeadersData ?? []).map((tl: any) => (
              <option key={tl.id} value={tl.name}>{tl.name}</option>
            ))}
          </select>
        )}
      </div>

      {/* Accent stat cards */}
      {isLoading && !data ? <Spinner /> : sum && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 24 }}>
          {[
            { label: "Total Leads",     value: formatNumber(sum.total_leads),               cls: "accent-card-pink",   icon: "📋" },
            { label: "Avg Talk Time",   value: formatDuration(sum.avg_talk_time),            cls: "accent-card-green",  icon: "🕐" },
            { label: "Avg Calls/Lead",  value: (sum.avg_calls_per_lead ?? 0).toFixed(1),     cls: "accent-card-amber",  icon: "📞" },
            { label: "Multi-Rep Leads", value: formatNumber(sum.multi_rep_leads),            cls: "accent-card-purple", icon: "👥" },
          ].map(s => (
            <div key={s.label} className={`accent-card ${s.cls} cm-lift`}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.65)", margin: "0 0 12px" }}>{(s as any).icon} {s.label}</p>
              <p style={{ fontSize: 30, fontWeight: 800, color: "white", letterSpacing: "-0.7px", margin: 0 }}>{s.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Advanced Filters */}
      {showFilters && (
        <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", padding: "18px 20px", marginBottom: 16, boxShadow: "var(--shadow-sm)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)" }}>Advanced Filters</span>
            <button onClick={() => { setMinCalls(""); setMaxCalls(""); setFirstContactAfter(""); setFirstContactBefore(""); setLastContactAfter(""); setLastContactBefore(""); setCrmCreatedAfter(""); setCrmCreatedBefore(""); setConnectedFilter(""); setCrmMatch(""); setTeamLeader(""); setPage(1); }}
              style={{ fontSize: 12, color: "#EF4444", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: "var(--r-sm)", padding: "5px 12px", cursor: "pointer", fontFamily: "inherit", fontWeight: 600 }}>
              ✕ Reset All
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 20 }}>
            {/* Calls Range */}
            <div style={{ background: "var(--subtle)", borderRadius: "var(--r-md)", padding: "12px 14px", overflow: "hidden" }}>
              <label style={{ fontSize: 10.5, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 10 }}>📞 Calls (Attempts)</label>
              <div style={{ display: "flex", gap: 8, alignItems: "center", width: "100%", boxSizing: "border-box" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10, color: "var(--faint)", marginBottom: 3 }}>Min</div>
                  <input type="number" placeholder="0" value={minCalls} onChange={e => { setMinCalls(e.target.value); setPage(1); }}
                    style={{ width: "100%", padding: "7px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", boxSizing: "border-box" }} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 10, color: "var(--faint)", marginBottom: 3 }}>Max</div>
                  <input type="number" placeholder="∞" value={maxCalls} onChange={e => { setMaxCalls(e.target.value); setPage(1); }}
                    style={{ width: "100%", padding: "7px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", boxSizing: "border-box" }} />
                </div>
              </div>
            </div>
            {/* First Contact */}
            <div style={{ background: "var(--subtle)", borderRadius: "var(--r-md)", padding: "12px 14px" }}>
              <label style={{ fontSize: 10.5, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 10 }}>📅 First Contact</label>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10, color: "var(--faint)", marginBottom: 3 }}>After</div>
                  <input type="date" value={firstContactAfter} onChange={e => { setFirstContactAfter(e.target.value); setPage(1); }}
                    style={{ width: "100%", padding: "7px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 11.5, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", boxSizing: "border-box" }} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10, color: "var(--faint)", marginBottom: 3 }}>Before</div>
                  <input type="date" value={firstContactBefore} onChange={e => { setFirstContactBefore(e.target.value); setPage(1); }}
                    style={{ width: "100%", padding: "7px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 11.5, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", boxSizing: "border-box" }} />
                </div>
              </div>
            </div>
            {/* Last Contact */}
            <div style={{ background: "var(--subtle)", borderRadius: "var(--r-md)", padding: "12px 14px" }}>
              <label style={{ fontSize: 10.5, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 10 }}>📅 Last Contact</label>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10, color: "var(--faint)", marginBottom: 3 }}>After</div>
                  <input type="date" value={lastContactAfter} onChange={e => { setLastContactAfter(e.target.value); setPage(1); }}
                    style={{ width: "100%", padding: "7px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 11.5, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", boxSizing: "border-box" }} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10, color: "var(--faint)", marginBottom: 3 }}>Before</div>
                  <input type="date" value={lastContactBefore} onChange={e => { setLastContactBefore(e.target.value); setPage(1); }}
                    style={{ width: "100%", padding: "7px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 11.5, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", boxSizing: "border-box" }} />
                </div>
              </div>
            </div>
            {/* CRM Created */}
            <div style={{ background: "var(--subtle)", borderRadius: "var(--r-md)", padding: "12px 14px" }}>
              <label style={{ fontSize: 10.5, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", letterSpacing: "0.07em", display: "block", marginBottom: 10 }}>🏷 CRM Created</label>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10, color: "var(--faint)", marginBottom: 3 }}>After</div>
                  <input type="date" value={crmCreatedAfter} onChange={e => { setCrmCreatedAfter(e.target.value); setPage(1); }}
                    style={{ width: "100%", padding: "7px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 11.5, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", boxSizing: "border-box" }} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10, color: "var(--faint)", marginBottom: 3 }}>Before</div>
                  <input type="date" value={crmCreatedBefore} onChange={e => { setCrmCreatedBefore(e.target.value); setPage(1); }}
                    style={{ width: "100%", padding: "7px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 11.5, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", boxSizing: "border-box" }} />
                </div>
              </div>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "var(--faint)", textTransform: "uppercase", display: "block", marginBottom: 6 }}>Connected Status</label>
              <select value={connectedFilter} onChange={e => { setConnectedFilter(e.target.value); setPage(1); }}
                style={{ width: "100%", padding: "6px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", cursor: "pointer" }}>
                <option value="">All</option>
                <option value="connected">At least 1 Connected</option>
                <option value="never_connected">Never Connected</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, fontWeight: 600, color: "var(--faint)", textTransform: "uppercase", display: "block", marginBottom: 6 }}>CRM Match</label>
              <select value={crmMatch} onChange={e => { setCrmMatch(e.target.value); setPage(1); }}
                style={{ width: "100%", padding: "6px 8px", borderRadius: "var(--r-sm)", border: "1px solid var(--border)", fontSize: 12, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", cursor: "pointer" }}>
                <option value="">All Leads</option>
                <option value="matched">In CRM</option>
                <option value="unmatched">Not in CRM</option>
              </select>
            </div>
          </div>
        </div>
      )}
      {/* Table card */}
      <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", overflow: "hidden", boxShadow: "var(--shadow-sm)" }}>
        <div style={{ padding: "13px 16px", borderBottom: "1px solid var(--border)", display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ position: "relative", flex: 1 }}>
            <Search size={13} style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--faint)", pointerEvents: "none" }} />
            <input type="text" placeholder="Search by phone number…" value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); }}
              style={{ ...selSt, paddingLeft: 34, width: "100%", boxSizing: "border-box" }} />
          </div>
          <button onClick={() => setShowFilters(f => !f)}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8, fontFamily: "inherit",
              border: `1px solid ${showFilters || hasAdvancedFilters ? "var(--accent)" : "var(--border)"}`,
              background: showFilters || hasAdvancedFilters ? "var(--accent-soft)" : "var(--card)", fontSize: 12, fontWeight: 600,
              color: showFilters || hasAdvancedFilters ? "var(--accent)" : "var(--muted)", cursor: "pointer" }}>
            ⚙ Filters {hasAdvancedFilters ? "●" : ""}
          </button>
          <span style={{ fontSize: 12.5, color: "var(--faint)", whiteSpace: "nowrap" }}>{formatNumber(data?.total ?? 0)} leads</span>
          {canExport && (
            <button onClick={exportCSV} disabled={exporting}
              style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 14px", borderRadius: 8,
                border: "1px solid var(--border)", background: exporting ? "var(--subtle)" : "var(--card)", color: "var(--muted)",
                fontSize: 12, fontWeight: 600, cursor: exporting ? "not-allowed" : "pointer" }}>
              <Download size={13} /> {exporting ? `Exporting ${exportProgress}%...` : "Export CSV"}
            </button>
          )}
        </div>

        {isLoading ? <Spinner /> : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                  {["Client Number", "Name", "Email", "Owner", "CRM Created", "Calls", "Connected", "Talk Time", "Avg Dur", "Reps", "First Call", "Last Call"].map(h => (
                    <th key={h} style={{ padding: "10px 16px", fontSize: 10.5, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "var(--faint)", textAlign: "left", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(data?.results ?? []).map(l => {
                  const phone = canViewPhone ? (l.client_number ?? "—") : maskPhone(l.client_number);
                  return (
                    <tr key={phone} style={{ borderBottom: "1px solid var(--border)", transition: "background 100ms" }}
                      onMouseEnter={e => (e.currentTarget.style.background = "var(--card-hover)")}
                      onMouseLeave={e => (e.currentTarget.style.background = "")}>
                      <td style={{ padding: "11px 16px", fontFamily: "'JetBrains Mono',monospace", fontSize: 12, color: "var(--ink-mid)", fontWeight: 500 }}>{phone}</td>
                      <td style={{ padding: "11px 16px", fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{(l as any).crm_name ?? "—"}</td>
                      <td style={{ padding: "11px 16px", fontSize: 12, color: "var(--muted)" }}>{(l as any).crm_email ?? "—"}</td>
                      <td style={{ padding: "11px 16px", fontSize: 12, color: "var(--muted)" }}>{(l as any).crm_owner ?? "—"}</td>
                      <td style={{ padding: "11px 16px", fontSize: 12, color: "var(--faint)" }}>{(l as any).crm_created_at ? new Date((l as any).crm_created_at).toLocaleDateString("en-IN") : "—"}</td>
                      <td style={{ padding: "11px 16px", fontWeight: 700, color: "var(--ink)" }}>{l.calls}</td>
                      <td style={{ padding: "11px 16px", color: "var(--green)", fontWeight: 700 }}>{l.connected}</td>
                      <td style={{ padding: "11px 16px", color: "var(--muted)" }}>{formatDuration(l.talk_time)}</td>
                      <td style={{ padding: "11px 16px", color: "var(--muted)" }}>{formatDuration(l.avg_duration)}</td>
                      <td style={{ padding: "11px 16px", color: "var(--muted)" }}>{l.reps}</td>
                      <td style={{ padding: "11px 16px", color: "var(--faint)", fontSize: 12 }}>{formatDateShort(l.first_contact)}</td>
                      <td style={{ padding: "11px 16px", color: "var(--faint)", fontSize: 12 }}>{formatDateShort(l.last_contact)}</td>
                    </tr>
                  );
                })}
                {!data?.results?.length && (
                  <tr><td colSpan={12} style={{ padding: 52, textAlign: "center", color: "var(--faint)" }}>No leads found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ padding: "12px 16px", borderTop: "1px solid var(--border)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 12.5, color: "var(--faint)" }}>Page {page} of {totalPages} · {formatNumber(data?.total ?? 0)} leads</span>
          <div style={{ display: "flex", gap: 4 }}>
            {[{ dir: -1, Icon: ChevronLeft, dis: page === 1 }, { dir: 1, Icon: ChevronRight, dis: page === totalPages }].map(btn => (
              <button key={btn.dir}
                onClick={() => setPage(p => Math.max(1, Math.min(totalPages, p + btn.dir)))}
                disabled={btn.dis}
                style={{ padding: "5px 9px", borderRadius: "var(--r-md)", border: "1px solid var(--border)", background: "var(--card)", color: "var(--muted)", cursor: btn.dis ? "not-allowed" : "pointer", opacity: btn.dis ? 0.35 : 1, display: "flex", alignItems: "center" }}>
                <btn.Icon size={14} />
              </button>
            ))}
          </div>
        </div>
      </div>
      </>}

      {/* Engagement Statistics Tab */}

      {activeTab === "audit" && (
        <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
          <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input type="text" placeholder="Enter client phone number..." value={selectedLead} onChange={e => setSelectedLead(e.target.value)}
                style={{ padding: "7px 12px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13, background: "var(--card)", color: "var(--ink)", fontFamily: "inherit", minWidth: 240 }} />
              <span style={{ fontSize: 12, color: "var(--faint)" }}>{auditHistory?.total ?? 0} audits found</span>
            </div>
          </div>
          {(auditHistory?.results ?? []).length === 0 ? (
            <div style={{ padding: 40, textAlign: "center", color: "var(--faint)" }}>No audits found for this number</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ background: "var(--subtle)", borderBottom: "1px solid var(--border)" }}>
                  {["", "Date", "Agent", "Auditor", "Priority", "Duration", "Score", "Status"].map(h => (
                    <th key={h} style={{ padding: "10px 14px", fontSize: 11, fontWeight: 600, textTransform: "uppercase", color: "var(--faint)", textAlign: "left" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(auditHistory?.results ?? []).map((a: any) => {
                  const scoreColor = a.zt_failed ? "#EF4444" : a.percentage >= 80 ? "#12B76A" : a.percentage >= 60 ? "#F79009" : "#EF4444";
                  const isExpanded = expandedAuditId === a.id;
                  return (
                    <>
                      <tr key={a.id} style={{ borderBottom: isExpanded ? "none" : "1px solid var(--border)", cursor: "pointer", background: isExpanded ? "var(--subtle)" : "" }}
                        onClick={() => setExpandedAuditId(isExpanded ? null : a.id)}>
                        <td style={{ padding: "10px 14px", color: "var(--faint)", fontSize: 16 }}>{isExpanded ? "▼" : "▶"}</td>
                        <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{a.audit_date}</td>
                        <td style={{ padding: "10px 14px", fontWeight: 600, color: "var(--ink)" }}>{a.agent_name || "—"}</td>
                        <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{a.auditor_name || "—"}</td>
                        <td style={{ padding: "10px 14px" }}>
                          {a.sales_priority && <span style={{ background: a.sales_priority === "Hot" ? "#FEF2F2" : a.sales_priority === "Warm" ? "#FFFBEB" : "#EFF6FF", color: a.sales_priority === "Hot" ? "#EF4444" : a.sales_priority === "Warm" ? "#F79009" : "#2563EB", borderRadius: 20, padding: "2px 8px", fontSize: 11, fontWeight: 700 }}>{a.sales_priority}</span>}
                        </td>
                        <td style={{ padding: "10px 14px", color: "var(--muted)" }}>{a.call_duration ? `${Math.round(a.call_duration / 60)}m` : "—"}</td>
                        <td style={{ padding: "10px 14px", fontWeight: 800, color: scoreColor }}>{a.zt_failed ? "0% (ZT)" : `${a.percentage}%`}</td>
                        <td style={{ padding: "10px 14px" }}>
                          <span style={{ background: scoreColor + "15", color: scoreColor, borderRadius: 20, padding: "2px 10px", fontSize: 11, fontWeight: 700 }}>
                            {a.zt_failed ? "ZT Fatal" : a.percentage >= 80 ? "Excellent" : a.percentage >= 60 ? "Good" : "Needs Work"}
                          </span>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={`exp-${a.id}`} style={{ borderBottom: "1px solid var(--border)", background: "var(--subtle)" }}>
                          <td colSpan={8} style={{ padding: "0 14px 16px 40px" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))", gap: 12, marginBottom: 12, marginTop: 12 }}>
                              {[
                                ["📞 Call ID", a.call_id || "—"],
                                ["🎵 Audio", a.audio_link ? "Available" : "—"],
                                ["📊 Score", `${a.total_score} / ${a.max_score} pts`],
                                ["⚠️ ZT Fatal", a.zt_failed ? "YES" : "No"],
                              ].map(([l, v]) => (
                                <div key={l as string} style={{ background: "var(--card)", borderRadius: 8, padding: "10px 12px" }}>
                                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", marginBottom: 4 }}>{l}</div>
                                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>
                                    {l === "🎵 Audio" && a.audio_link
                                      ? <a href={a.audio_link} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent)", textDecoration: "none" }}>▶ Play</a>
                                      : v as string}
                                  </div>
                                </div>
                              ))}
                            </div>
                            {a.feedback_text && (
                              <div style={{ background: "var(--card)", borderRadius: 8, padding: "12px 14px" }}>
                                <div style={{ fontSize: 10, fontWeight: 700, color: "var(--faint)", textTransform: "uppercase", marginBottom: 6 }}>📝 Feedback & Improvement Areas</div>
                                <div style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.6 }}>{a.feedback_text}</div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === "stats" && (
        <div>
          {/* Filters for Stats */}
          <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap", alignItems: "center" }}>
            <select value={source} onChange={e => setSource(e.target.value as Source)} style={selSt}>
              {SOURCE_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <select value={crmMatch} onChange={e => setCrmMatch(e.target.value)} style={selSt}>
              <option value="">All Leads</option>
              <option value="matched">In CRM</option>
              <option value="unmatched">Not in CRM</option>
            </select>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 11, color: "var(--faint)", fontWeight: 600 }}>CRM Created:</span>
              <input type="date" value={crmCreatedAfter} onChange={e => setCrmCreatedAfter(e.target.value)}
                style={{ padding: "6px 8px", borderRadius: 7, border: "1px solid var(--border)", fontSize: 12, background: "var(--bg)", color: "var(--text)" }} />
              <span style={{ fontSize: 11, color: "var(--faint)" }}>to</span>
              <input type="date" value={crmCreatedBefore} onChange={e => setCrmCreatedBefore(e.target.value)}
                style={{ padding: "6px 8px", borderRadius: 7, border: "1px solid var(--border)", fontSize: 12, background: "var(--bg)", color: "var(--text)" }} />
              {(crmCreatedAfter || crmCreatedBefore) && (
                <button onClick={() => { setCrmCreatedAfter(""); setCrmCreatedBefore(""); }}
                  style={{ fontSize: 11, color: "#EF4444", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "4px 8px", cursor: "pointer" }}>✕</button>
              )}
            </div>
            {teamId && (
              <button onClick={() => setTeamId(undefined)} style={{ fontSize: 12, color: "#EF4444", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 6, padding: "6px 10px", cursor: "pointer" }}>
                ✕ Clear Team
              </button>
            )}
          </div>

          {statsLoading ? <Spinner /> : !statsData ? null : (
            <>
              {/* Summary Cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14, marginBottom: 24 }}>
                {[
                  { label: "Total Unique Leads", value: (statsData.summary.total_unique || 0).toLocaleString(), cls: "accent-card-blue" },
                  { label: "Ever Connected", value: (statsData.summary.ever_connected || 0).toLocaleString(), cls: "accent-card-green" },
                  { label: "Never Connected", value: ((statsData.summary.total_unique || 0) - (statsData.summary.ever_connected || 0)).toLocaleString(), cls: "accent-card-amber" },
                  { label: "Avg Attempts", value: statsData.summary.avg_attempts || 0, cls: "accent-card-purple" },
                ].map(c => (
                  <div key={c.label} className={`accent-card ${c.cls} cm-lift`}>
                    <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.65)", margin: "0 0 12px" }}>{c.label}</p>
                    <p style={{ fontSize: 28, fontWeight: 800, color: "white", letterSpacing: "-0.5px", margin: 0 }}>{c.value}</p>
                  </div>
                ))}
              </div>

              {/* Chart */}
              <div style={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: "var(--r-lg)", padding: 24, boxShadow: "var(--shadow-sm)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: "var(--ink)" }}>Lead Distribution by Attempts</h3>
                  <div style={{ display: "flex", gap: 16 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--muted)" }}>
                      <div style={{ width: 12, height: 12, background: "#3B82F6", borderRadius: 2 }} /> Total Leads
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--muted)" }}>
                      <div style={{ width: 12, height: 12, background: "#10B981", borderRadius: 2 }} /> Connected
                    </div>
                  </div>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 280, minWidth: 800, paddingBottom: 4 }}>
                    {(() => {
                      const filtered = (statsData.distribution || []).filter((d: any) => d.total_leads > 0 || d.attempts <= 1);
                      const maxVal = Math.max(...filtered.map((d: any) => d.total_leads), 1);
                      return filtered.map((d: any) => {
                        const totalH = Math.max((d.total_leads / maxVal) * 220, d.total_leads > 0 ? 4 : 0);
                        const connH = Math.max((d.connected_leads / maxVal) * 220, d.connected_leads > 0 ? 4 : 0);
                        const connRate = d.total_leads > 0 ? Math.round(d.connected_leads / d.total_leads * 100) : 0;
                        return (
                          <div key={d.attempts}
                            style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, flex: 1, minWidth: 36, cursor: "pointer" }}
                            onClick={() => {
                              setConnectedFilter("");
                              setMinCalls("");
                              setMaxCalls("");
                              setPage(1);
                              setTimeout(() => {
                                if (d.attempts === 20) { setMinCalls("20"); setMaxCalls(""); }
                                else { setMinCalls(String(d.attempts)); setMaxCalls(String(d.attempts)); }
                                setShowFilters(true);
                                setActiveTab("engagement");
                              }, 0);
                            }}
                            title={`${d.label} attempts
Total: ${d.total_leads}
Connected: ${d.connected_leads} (${connRate}%)
Never connected: ${d.never_connected}`}>
                            <div style={{ fontSize: 9, color: "var(--faint)", fontWeight: 600, textAlign: "center" }}>
                              {d.total_leads > 0 ? formatNumber(d.total_leads) : ""}
                            </div>
                            <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 220, width: "100%" }}>
                              <div style={{ flex: 1, height: totalH, background: "var(--accent)", borderRadius: "3px 3px 0 0", transition: "height 0.4s ease", opacity: 0.85 }}
                                onClick={e => { e.stopPropagation(); setConnectedFilter(""); setMinCalls(""); setMaxCalls(""); setPage(1); setTimeout(() => { if (d.attempts === 20) { setMinCalls("20"); setMaxCalls(""); } else { setMinCalls(String(d.attempts)); setMaxCalls(String(d.attempts)); } setShowFilters(true); setActiveTab("engagement"); }, 0); }} />
                              <div style={{ flex: 1, height: connH, background: "#10B981", borderRadius: "3px 3px 0 0", transition: "height 0.4s ease" }}
                                onClick={e => { e.stopPropagation(); setConnectedFilter("connected"); setMinCalls(""); setMaxCalls(""); setPage(1); setTimeout(() => { if (d.attempts === 20) { setMinCalls("20"); setMaxCalls(""); } else { setMinCalls(String(d.attempts)); setMaxCalls(String(d.attempts)); } setShowFilters(true); setActiveTab("engagement"); }, 0); }} />
                            </div>
                            <div style={{ fontSize: 11, color: "var(--muted)", fontWeight: 700 }}>{d.label}</div>
                            {d.total_leads > 0 && (
                              <div style={{ fontSize: 9, color: "#10B981", fontWeight: 600 }}>{connRate}%</div>
                            )}
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>

                <div style={{ marginTop: 12, fontSize: 11, color: "var(--faint)", textAlign: "center" }}>
                  Click any bar to filter the Lead Engagement table by that attempt count
                </div>

                {/* Table below chart */}
                <div style={{ marginTop: 20, overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: "var(--subtle)", borderBottom: "1px solid var(--border)" }}>
                        {["Attempts", "Total Leads", "Connected", "Never Connected", "Connect Rate"].map(h => (
                          <th key={h} style={{ padding: "8px 12px", textAlign: h === "Attempts" ? "left" : "right", fontSize: 11, fontWeight: 700, textTransform: "uppercase", color: "var(--faint)", letterSpacing: "0.06em" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(statsData.distribution || []).filter((d: any) => d.total_leads > 0).map((d: any) => {
                        const rate = d.total_leads > 0 ? Math.round(d.connected_leads / d.total_leads * 100) : 0;
                        return (
                          <tr key={d.attempts} style={{ borderBottom: "1px solid var(--border)" }}
                            onMouseEnter={e => (e.currentTarget.style.background = "var(--subtle)")}
                            onMouseLeave={e => (e.currentTarget.style.background = "")}>
                            <td style={{ padding: "8px 12px", fontWeight: 700, color: "var(--ink)" }}>{d.label}</td>
                            <td style={{ padding: "8px 12px", textAlign: "right", fontWeight: 600 }}>{formatNumber(d.total_leads)}</td>
                            <td style={{ padding: "8px 12px", textAlign: "right", color: "#10B981", fontWeight: 600 }}>{formatNumber(d.connected_leads)}</td>
                            <td style={{ padding: "8px 12px", textAlign: "right", color: "#EF4444" }}>{formatNumber(d.never_connected)}</td>
                            <td style={{ padding: "8px 12px", textAlign: "right" }}>
                              <span style={{ color: rate >= 50 ? "#10B981" : rate >= 30 ? "#F59E0B" : "#EF4444", fontWeight: 700 }}>{rate}%</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </Layout>
  );
}