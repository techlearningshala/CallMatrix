import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Layout from "../components/Layout";
import Badge from "../components/Badge";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useCalls, useTeams, usePermissions } from "../api/hooks";
import { maskPhone } from "../lib/utils";
import type { Source } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatDate, formatNumber } from "../lib/utils";

const PAGE_SIZE = 50;
const SOURCE_OPTIONS: { value: Source; label: string; color: string }[] = [
  { value: "all",      label: "All",      color: "#6B7280" },
  { value: "smartflo", label: "Smartflo", color: "#FF1493" },
  { value: "callyzer", label: "Callyzer", color: "#0EA5E9" },
];

function missedLabel(direction: string) { return direction === "outbound" ? "Not Answered" : "Missed"; }

export default function CallLog() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [direction, setDirection] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState<Source>("all");
  const [teamId, setTeamId] = useState<number | undefined>(undefined);
  const [callType, setCallType] = useState<string>("all");
  const { data: perms } = usePermissions();
  const canViewPhone = perms?.calls?.view_phone ?? true;

  const params = {
    ...dates, page, limit: PAGE_SIZE, source,
    ...(callType !== "all" ? { call_type: callType } : {}),
    ...(search && { search }),
    ...(direction && { direction }),
    ...(status && { status }),
  };

  const { data: teamsData } = useTeams();
  const { data, isLoading } = useCalls({ ...params, ...(teamId ? { team_id: teamId } : {}) });
  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 1;

  function handleSearch(v: string) { setSearch(v); setPage(1); }
  function handleDirection(v: string) { setDirection(v); setPage(1); }
  function handleStatus(v: string) { setStatus(v); setPage(1); }

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Call Log</h1>
          <p className="text-slate-500 text-sm mt-0.5">Browse all CDR records</p>
        </div>
        <DateFilter preset={preset} fromDate={fromDate} toDate={toDate}
          onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate} />
      </div>

      {/* Source Toggle */}
      <div style={{ display:"flex", gap:4, background:"#F3F4F6", borderRadius:8, padding:4, marginBottom:16, width:"fit-content" }}>
        {SOURCE_OPTIONS.map(opt => (
          <button key={opt.value} onClick={() => { setSource(opt.value); setPage(1); if (opt.value === 'callyzer') setCallType('all'); }}
            style={{ padding:"5px 14px", borderRadius:6, border:"none", fontSize:12, fontWeight:600, cursor:"pointer",
              background: source === opt.value ? "white" : "transparent",
              color: source === opt.value ? opt.color : "#9CA3AF",
              boxShadow: source === opt.value ? "0 1px 3px rgba(0,0,0,0.1)" : "none" }}>
            {opt.label}
          </button>
        ))}
      </div>

      {data && (
        <div className="grid grid-cols-3 gap-4 mb-4">
          {[
            { label: "Total",       value: formatNumber(data.stats.total) },
            { label: "Connected",   value: formatNumber(data.stats.connected) },
            { label: "Avg Duration",value: formatDuration(data.stats.avg_duration) },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-xl border border-slate-100 shadow-sm px-4 py-3">
              <p className="text-xs text-slate-400 uppercase tracking-wide">{s.label}</p>
              <p className="text-lg font-semibold text-slate-900 mt-0.5">{s.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap gap-2">
          <select value={teamId ?? ""} onChange={e => setTeamId(e.target.value ? Number(e.target.value) : undefined)}
            style={{ fontSize: 12, border: "1px solid #E2E8F0", borderRadius: 8, padding: "7px 12px", color: teamId ? "#FF1493" : "#64748B", background: "white", cursor: "pointer" }}>
            <option value="">All Teams</option>
            {(teamsData ?? []).map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input type="text" placeholder="Search employee or number…" value={search}
            onChange={e => handleSearch(e.target.value)}
            className="flex-1 min-w-48 text-sm border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent" />
          {source !== "callyzer" && (
            <div style={{ display: "flex", gap: 4 }}>
              {[{v:"Dialer",l:"Dialer"},{v:"ClickToCall",l:"Click to Call"}].map(ct => (
                <button key={ct.v} onClick={() => setCallType(callType === ct.v ? "all" : ct.v)}
                  style={{ padding: "5px 12px", borderRadius: 20, fontSize: 12, fontWeight: 500, cursor: "pointer",
                    border: `1px solid ${callType === ct.v ? "#1E293B" : "#E2E8F0"}`,
                    background: callType === ct.v ? "#1E293B" : "white",
                    color: callType === ct.v ? "white" : "#64748B" }}>
                  {ct.l}
                </button>
              ))}
            </div>
          )}
          <select value={direction} onChange={e => handleDirection(e.target.value)}
            className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent">
            <option value="">All Directions</option>
            <option value="outbound">Outbound</option>
            <option value="inbound">Inbound</option>
          </select>
          <select value={status} onChange={e => handleStatus(e.target.value)}
            className="text-sm border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent">
            <option value="">All Statuses</option>
            <option value="connected">Connected</option>
            <option value="missed">Missed</option>
          </select>
        </div>

        {isLoading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  {["Employee","Client","Direction","Status","Date","Duration","Talk Time","Disposition"].map(h => (
                    <th key={h} className="py-2.5 px-3 text-xs font-medium text-slate-500 text-left whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(data?.results ?? []).map(c => (
                  <tr key={c.call_id} className="border-b border-slate-50 hover:bg-slate-50/50">
                    <td className="py-2.5 px-3 font-medium text-slate-800 whitespace-nowrap">{c.agent_name ?? "—"}</td>
                    <td className="py-2.5 px-3 text-slate-600 font-mono text-xs">{canViewPhone ? (c.client_number ?? "—") : maskPhone(c.client_number)}</td>
                    <td className="py-2.5 px-3"><Badge text={c.direction} /></td>
                    <td className="py-2.5 px-3"><Badge text={c.status} /></td>
                    <td className="py-2.5 px-3 text-slate-500 text-xs whitespace-nowrap">{formatDate(c.start_time)}</td>
                    <td className="py-2.5 px-3 text-slate-600">{formatDuration(c.call_duration)}</td>
                    <td className="py-2.5 px-3 text-slate-600">{formatDuration(c.talk_time)}</td>
                    <td className="py-2.5 px-3 text-slate-500 text-xs">{c.disposition ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs text-slate-400">Page {page} of {totalPages} · {formatNumber(data?.total ?? 0)} total</span>
          <div className="flex gap-1">
            <button onClick={() => setPage(p => Math.max(1, p-1))} disabled={page===1}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
              <ChevronLeft size={14} />
            </button>
            <button onClick={() => setPage(p => Math.min(totalPages, p+1))} disabled={page===totalPages}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
