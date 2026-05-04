import { useState } from "react";
import { Trash2, UserMinus, UserPlus, Plus } from "lucide-react";
import Layout from "../components/Layout";
import Spinner from "../components/Spinner";
import { useTeams, useCreateTeam, useDeleteTeam, useAddMember, useRemoveMember } from "../api/hooks";

function MemberRow({ teamId, agentNumber, agentName }: { teamId: number; agentNumber: string; agentName: string | null }) {
  const remove = useRemoveMember(teamId);
  return (
    <div className="flex items-center justify-between py-1.5 px-3 hover:bg-slate-50 rounded-lg group">
      <div>
        <p className="text-sm font-medium text-slate-700">{agentName ?? "—"}</p>
        <p className="text-xs text-slate-400 font-mono">{agentNumber}</p>
      </div>
      <button
        onClick={() => remove.mutate(agentNumber)}
        className="opacity-0 group-hover:opacity-100 p-1 text-red-400 hover:text-red-600 transition-all"
      >
        <UserMinus size={14} />
      </button>
    </div>
  );
}

function AddMemberForm({ teamId }: { teamId: number }) {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState("");
  const [name, setName] = useState("");
  const add = useAddMember(teamId);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await add.mutateAsync({ agent_number: number, agent_name: name });
    setNumber(""); setName(""); setOpen(false);
  }

  if (!open) return (
    <button onClick={() => setOpen(true)}
      className="flex items-center gap-1.5 text-xs text-accent hover:text-accent-hover px-3 py-1.5 transition-colors">
      <UserPlus size={13} /> Add member
    </button>
  );

  return (
    <form onSubmit={submit} className="px-3 py-2 flex gap-2 flex-wrap">
      <input placeholder="Phone number" value={number} onChange={e => setNumber(e.target.value)} required
        className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent flex-1 min-w-32" />
      <input placeholder="Name (optional)" value={name} onChange={e => setName(e.target.value)}
        className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-accent flex-1 min-w-32" />
      <button type="submit" className="text-xs bg-accent text-white px-3 py-1.5 rounded-lg hover:bg-accent-hover">Add</button>
      <button type="button" onClick={() => setOpen(false)} className="text-xs text-slate-400 hover:text-slate-600 px-2">Cancel</button>
    </form>
  );
}

export default function Teams() {
  const { data, isLoading } = useTeams();
  const createTeam = useCreateTeam();
  const deleteTeam = useDeleteTeam();
  const [newName, setNewName] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    await createTeam.mutateAsync(newName.trim());
    setNewName("");
  }

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-slate-900">Teams</h1>
        <p className="text-slate-500 text-sm mt-0.5">Manage org structure and review campaign group performance</p>
      </div>

      {/* Create team */}
      <form onSubmit={handleCreate} className="flex gap-2 mb-6">
        <input
          value={newName}
          onChange={e => setNewName(e.target.value)}
          placeholder="New team name…"
          className="flex-1 max-w-xs text-sm border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-accent"
        />
        <button type="submit" disabled={createTeam.isPending}
          className="flex items-center gap-1.5 text-sm bg-accent hover:bg-accent-hover text-white px-4 py-2 rounded-lg disabled:opacity-60 transition-colors">
          <Plus size={14} /> Create Team
        </button>
      </form>

      {isLoading ? <Spinner /> : (
        <div className="space-y-3">
          {(data ?? []).map(team => (
            <div key={team.id} className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-50">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-slate-800 text-sm">{team.name}</h3>
                  <span className="text-xs text-slate-400">{team.members.length} members</span>
                </div>
                <button onClick={() => deleteTeam.mutate(team.id)}
                  className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                  <Trash2 size={14} />
                </button>
              </div>

              <div className="divide-y divide-slate-50">
                {team.members.map(m => (
                  <MemberRow key={m.agent_number} teamId={team.id} agentNumber={m.agent_number} agentName={m.agent_name} />
                ))}
              </div>
              <AddMemberForm teamId={team.id} />
            </div>
          ))}

          {(data ?? []).length === 0 && (
            <div className="text-center py-16 text-slate-400 text-sm">
              No teams yet. Create one above.
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
