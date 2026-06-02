import { useState } from "react";
import { ChevronLeft, ChevronRight, Search, Download } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useLeads, useTeams, usePermissions } from "../api/hooks";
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

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  async function exportCSV() {
    const token = localStorage.getItem("cm_token");
    const API = import.meta.env.VITE_API_URL ?? "http://72.61.251.36:8001";
    const baseParams: any = { ...dates, limit: "200", source };
    if (search) baseParams.search = search;
    if (teamId) baseParams.team_id = String(teamId);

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
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<Source>("all");
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const { data: teamsData } = useTeams();
  const params = { ...dates, page, limit: PAGE_SIZE, source, ...(search && { search }), ...(teamId ? { team_id: teamId } : {}) };
  const { data, isLoading } = useLeads(params);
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
        <DateFilter preset={preset} fromDate={fromDate} toDate={toDate} onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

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
        <select value={teamId ?? ""} onChange={e => { setTeamId(e.target.value ? Number(e.target.value) : undefined); setPage(1); }}
          style={{ ...selSt, color: teamId ? "var(--accent)" : "var(--muted)" }}>
          <option value="">All Teams</option>
          {(teamsData ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </div>

      {/* Accent stat cards */}
      {isLoading && !data ? <Spinner /> : sum && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 14, marginBottom: 24 }}>
          {[
            { label: "Total Leads",     value: formatNumber(sum.total_leads),               cls: "accent-card-pink"   },
            { label: "Avg Talk Time",   value: formatDuration(sum.avg_talk_time),            cls: "accent-card-green"  },
            { label: "Avg Calls/Lead",  value: (sum.avg_calls_per_lead ?? 0).toFixed(1),     cls: "accent-card-amber"  },
            { label: "Multi-Rep Leads", value: formatNumber(sum.multi_rep_leads),            cls: "accent-card-purple" },
          ].map(s => (
            <div key={s.label} className={`accent-card ${s.cls} cm-lift`}>
              <p style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em", color: "rgba(255,255,255,0.65)", margin: "0 0 12px" }}>{s.label}</p>
              <p style={{ fontSize: 30, fontWeight: 800, color: "white", letterSpacing: "-0.7px", margin: 0 }}>{s.value}</p>
            </div>
          ))}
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
    </Layout>
  );
}
