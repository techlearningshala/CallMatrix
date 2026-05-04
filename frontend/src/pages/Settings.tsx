import { useState } from "react";
import { Trash2, Plus, Target, ShieldOff } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import { useTargets, useSetTarget, useBlacklist, useAddBlacklist, useRemoveBlacklist } from "../api/hooks";
import { formatDate } from "../lib/utils";

const TARGET_TYPES = ["Daily Calls", "Connected Calls", "Talk Time (min)", "Productive Calls"];

export default function Settings() {
  const targets = useTargets();
  const blacklist = useBlacklist();
  const setTarget = useSetTarget();
  const addBlacklist = useAddBlacklist();
  const removeBlacklist = useRemoveBlacklist();

  const [targetType, setTargetType] = useState(TARGET_TYPES[0]);
  const [targetValue, setTargetValue] = useState("");

  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [blSearch, setBlSearch] = useState("");

  async function handleTarget(e: React.FormEvent) {
    e.preventDefault();
    if (!targetValue) return;
    await setTarget.mutateAsync({ target_type: targetType, value: parseInt(targetValue) });
    setTargetValue("");
  }

  async function handleBlacklist(e: React.FormEvent) {
    e.preventDefault();
    if (!phone) return;
    await addBlacklist.mutateAsync({ phone_number: phone, ...(reason && { reason }) });
    setPhone(""); setReason("");
  }

  const filteredBlacklist = (blacklist.data ?? []).filter(
    b => !blSearch || b.phone_number.includes(blSearch) || (b.reason ?? "").toLowerCase().includes(blSearch.toLowerCase())
  );

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900">Settings</h1>
        <p className="text-slate-500 text-sm mt-0.5">Manage targets, blacklist, and system configuration</p>
      </div>

      {/* Daily Targets */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden mb-6">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
          <Target size={16} className="text-accent" />
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Daily Targets</h2>
            <p className="text-xs text-slate-400">Set team-wide daily targets</p>
          </div>
        </div>

        <div className="p-4">
          <form onSubmit={handleTarget} className="flex gap-2 flex-wrap mb-4">
            <select
              value={targetType}
              onChange={e => setTargetType(e.target.value)}
              className="text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-accent"
            >
              {TARGET_TYPES.map(t => <option key={t}>{t}</option>)}
            </select>
            <input
              type="number"
              placeholder="Value (e.g. 80)"
              value={targetValue}
              onChange={e => setTargetValue(e.target.value)}
              min={1}
              className="text-sm border border-slate-200 rounded-lg px-3 py-2 w-36 focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button type="submit" disabled={setTarget.isPending}
              className="flex items-center gap-1.5 text-sm bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded-lg disabled:opacity-60 transition-colors">
              <Plus size={14} /> Set Target
            </button>
          </form>

          {targets.isLoading ? <Spinner /> : (targets.data ?? []).length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-6">No targets set yet. Add a daily target above.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {["Target Type", "Value", "Team"].map(h => (
                    <th key={h} className="py-2 text-xs font-medium text-slate-400 text-left pr-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(targets.data ?? []).map(t => (
                  <tr key={t.id} className="border-b border-slate-50">
                    <td className="py-2.5 text-slate-700 pr-4">{t.target_type}</td>
                    <td className="py-2.5 font-semibold text-slate-900 pr-4">{t.value}</td>
                    <td className="py-2.5 text-slate-400 text-xs pr-4">{t.team_id ?? "Organisation"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Blacklisted Numbers */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-slate-100">
          <ShieldOff size={16} className="text-red-500" />
          <div>
            <h2 className="text-sm font-semibold text-slate-800">Blacklisted Numbers</h2>
            <p className="text-xs text-slate-400">Numbers excluded from analytics, reports, and dashboards</p>
          </div>
        </div>

        <div className="p-4">
          <form onSubmit={handleBlacklist} className="flex gap-2 flex-wrap mb-4">
            <input
              placeholder="e.g. 9876543210"
              value={phone}
              onChange={e => setPhone(e.target.value)}
              required
              className="text-sm border border-slate-200 rounded-lg px-3 py-2 flex-1 min-w-40 focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <input
              placeholder="Reason (optional)"
              value={reason}
              onChange={e => setReason(e.target.value)}
              className="text-sm border border-slate-200 rounded-lg px-3 py-2 flex-1 min-w-40 focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <button type="submit" disabled={addBlacklist.isPending}
              className="flex items-center gap-1.5 text-sm bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg disabled:opacity-60 transition-colors">
              <Plus size={14} /> Add Blacklist
            </button>
          </form>

          <input
            placeholder="Search blacklisted numbers…"
            value={blSearch}
            onChange={e => setBlSearch(e.target.value)}
            className="w-full text-sm border border-slate-200 rounded-lg px-3 py-1.5 mb-3 focus:outline-none focus:ring-2 focus:ring-accent"
          />

          {blacklist.isLoading ? <Spinner /> : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100">
                  {["Phone Number", "Reason", "Added", "Action"].map(h => (
                    <th key={h} className="py-2 text-xs font-medium text-slate-400 text-left pr-4">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredBlacklist.map(b => (
                  <tr key={b.phone_number} className="border-b border-slate-50 hover:bg-slate-50/50">
                    <td className="py-2.5 font-mono text-xs text-slate-700 pr-4">{b.phone_number}</td>
                    <td className="py-2.5 text-slate-500 text-xs pr-4">{b.reason ?? "—"}</td>
                    <td className="py-2.5 text-slate-400 text-xs pr-4">{formatDate(b.created_at)}</td>
                    <td className="py-2.5">
                      <button onClick={() => removeBlacklist.mutate(b.phone_number)}
                        className="p-1 text-red-400 hover:text-red-600 transition-colors">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredBlacklist.length === 0 && (
                  <tr><td colSpan={4} className="py-8 text-center text-slate-400 text-sm">No blacklisted numbers found.</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </Layout>
  );
}
