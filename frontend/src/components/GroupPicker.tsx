import { useState, type Dispatch, type SetStateAction } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post } from "../api/client";

type Group = { id: number; name: string };

export function useCustomGroups(enabled: boolean) {
  return useQuery({
    queryKey: ["custom-groups"],
    queryFn: () => get<Group[]>("/custom-groups"),
    enabled,
  });
}

export function GroupPicker({ groups, selected, setSelected, loading, error }: {
  groups: Group[];
  selected: number[];
  setSelected: Dispatch<SetStateAction<number[]>>;
  loading: boolean;
  error: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const client = useQueryClient();
  const create = useMutation({
    mutationFn: (value: string) => post<Group>("/custom-groups", { name: value }),
    onSuccess: group => {
      client.setQueryData<Group[]>(["custom-groups"], old => [...(old ?? []).filter(g => g.id !== group.id), group]);
      setSelected(old => [...new Set([...old, group.id])]);
      setName(""); setMessage(""); setAdding(false);
    },
    onError: () => setMessage("Could not create group. Check the name or try again."),
  });

  return (
    <fieldset style={{ border: "1px solid var(--border)", borderRadius: 10, padding: 12, margin: 0, minWidth: 0 }}>
      <legend style={{ fontSize: 11, fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", padding: "0 4px" }}>Groups</legend>
      {loading ? <span>Loading groups...</span> : error ? <span role="alert">Could not load groups. Check the database migration.</span> : <>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "10px 18px" }}>
          {groups.map(group => <label key={group.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--ink)" }}>
            <input type="checkbox" checked={selected.includes(group.id)} style={{ accentColor: "var(--accent)" }}
              onChange={e => setSelected(old => e.target.checked ? [...new Set([...old, group.id])] : old.filter(id => id !== group.id))} />
            {group.name}
          </label>)}
        </div>
        {adding ? <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
          <input aria-label="New group name" placeholder="Group name" value={name} maxLength={50} onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (name.trim() && !create.isPending) create.mutate(name.trim()); } }} />
          <button type="button" disabled={!name.trim() || create.isPending} onClick={() => create.mutate(name.trim())}>Create</button>
          <button type="button" onClick={() => { setAdding(false); setMessage(""); }}>Cancel</button>
        </div> : <button type="button" onClick={() => setAdding(true)} style={{ marginTop: 10, border: 0, padding: 0, background: "transparent", color: "var(--accent)", cursor: "pointer" }}>+ Create group</button>}
        {message && <p role="alert" style={{ color: "var(--red)", fontSize: 12 }}>{message}</p>}
      </>}
    </fieldset>
  );
}
