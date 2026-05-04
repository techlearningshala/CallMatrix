import { useState } from "react";
import { ChevronLeft, ChevronRight, BookUser, Clock, Phone, Users } from "lucide-react";
import Layout from "../components/Layout";
import StatCard from "../components/StatCard";
import Spinner from "../components/Spinner";
import DateFilter from "../components/DateFilter";
import { useLeads } from "../api/hooks";
import { useDateRange } from "../lib/useDateRange";
import { formatDuration, formatNumber, formatDateShort } from "../lib/utils";

const PAGE_SIZE = 50;

export default function Leads() {
  const { preset, dates, fromDate, toDate, applyPreset, setFromDate, setToDate } = useDateRange("today");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");

  const params = { ...dates, page, limit: PAGE_SIZE, ...(search && { search }) };
  const { data, isLoading } = useLeads(params);
  const totalPages = data ? Math.ceil(data.total / PAGE_SIZE) : 1;

  function handleSearch(v: string) { setSearch(v); setPage(1); }

  const sum = data?.summary;

  return (
    <Layout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Lead Engagement</h1>
          <p className="text-slate-500 text-sm mt-0.5">Track how leads are being contacted</p>
        </div>
        <DateFilter
          preset={preset} fromDate={fromDate} toDate={toDate}
          onPreset={applyPreset} onFromDate={setFromDate} onToDate={setToDate}
        />
      </div>

      {isLoading && !data ? <Spinner /> : sum && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <StatCard label="Total Leads" value={formatNumber(sum.total_leads)} icon={BookUser} iconColor="text-accent" />
          <StatCard label="Avg Talk Time" value={formatDuration(sum.avg_talk_time)} icon={Clock} iconColor="text-green-500" />
          <StatCard label="Avg Calls / Lead" value={sum.avg_calls_per_lead.toFixed(1)} icon={Phone} iconColor="text-amber-500" />
          <StatCard label="Multi-Rep Leads" value={formatNumber(sum.multi_rep_leads)} icon={Users} iconColor="text-purple-500" />
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
          <input
            type="text"
            placeholder="Search by phone number…"
            value={search}
            onChange={e => handleSearch(e.target.value)}
            className="flex-1 text-sm border border-slate-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent"
          />
          <span className="text-xs text-slate-400">{formatNumber(data?.total ?? 0)} leads</span>
        </div>

        {isLoading ? <Spinner /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50">
                  {["Client Number", "Calls", "Connected", "Talk Time", "Avg Dur", "Reps", "First Call", "Last Call"].map(h => (
                    <th key={h} className="py-2.5 px-3 text-xs font-medium text-slate-500 text-left whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(data?.results ?? []).map(l => (
                  <tr key={l.client_number} className="border-b border-slate-50 hover:bg-slate-50/50">
                    <td className="py-2.5 px-3 font-mono text-xs text-slate-700">{l.client_number}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">{l.calls}</td>
                    <td className="py-2.5 px-3 text-green-600 font-medium">{l.connected}</td>
                    <td className="py-2.5 px-3 text-slate-600">{formatDuration(l.talk_time)}</td>
                    <td className="py-2.5 px-3 text-slate-600">{formatDuration(l.avg_duration)}</td>
                    <td className="py-2.5 px-3 text-slate-600">{l.reps}</td>
                    <td className="py-2.5 px-3 text-slate-500 text-xs">{formatDateShort(l.first_contact)}</td>
                    <td className="py-2.5 px-3 text-slate-500 text-xs">{formatDateShort(l.last_contact)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between">
          <span className="text-xs text-slate-400">
            Page {page} of {totalPages} · {formatNumber(data?.total ?? 0)} total
          </span>
          <div className="flex gap-1">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
              <ChevronLeft size={14} />
            </button>
            <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
              className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed">
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </Layout>
  );
}
