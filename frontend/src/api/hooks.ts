import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { get, post, del } from "./client";

export type Source = "all" | "smartflo" | "callyzer";

export interface DateParams { from_date: string; to_date: string; [key: string]: string | number | undefined; }

export const useSummary = (dates: DateParams, source: Source = "all", teamId?: number, callType = "all") =>
  useQuery({ queryKey: ["summary", dates, source, teamId, callType], queryFn: () => get<Summary>("/dashboard/summary", { ...dates, source, ...(teamId ? { team_id: String(teamId) } : {}), ...(callType !== "all" ? { call_type: callType } : {}) } as Record<string, string | number>) });

export const useComparison = (source: Source = "all", timeParams: Record<string, string> = {}, teamId?: number, callType = "all") =>
  useQuery({ queryKey: ["comparison", source, timeParams, teamId, callType], queryFn: () => get<Comparison>("/dashboard/comparison", { source, ...timeParams, ...(teamId ? { team_id: String(teamId) } : {}), ...(callType !== "all" ? { call_type: callType } : {}) }) });

export const useDailyActivity = (dates: DateParams, source: Source = "all", teamId?: number, callType = "all") =>
  useQuery({ queryKey: ["daily-activity", dates, source, teamId, callType], queryFn: () => get<DailyActivity[]>("/dashboard/daily-activity", { ...dates, source, ...(teamId ? { team_id: String(teamId) } : {}), ...(callType !== "all" ? { call_type: callType } : {}) } as Record<string, string | number>) });

export const useTopPerformers = (dates: DateParams, source: Source = "all", teamId?: number, callType = "all") =>
  useQuery({ queryKey: ["top-performers", dates, source, teamId, callType], queryFn: () => get<Performer[]>("/dashboard/top-performers", { ...dates, source, ...(teamId ? { team_id: String(teamId) } : {}), ...(callType !== "all" ? { call_type: callType } : {}) } as Record<string, string | number>) });

export const useEmployees = (dates: DateParams, source: Source = "all", teamId?: number, teamLeader?: string) =>
  useQuery({ queryKey: ["employees", dates, source, teamId, teamLeader], queryFn: () => get<Employee[]>("/employees", { ...dates, source, ...(teamId ? { team_id: String(teamId) } : {}), ...(teamLeader ? { team_leader: teamLeader } : {}) } as Record<string, string | number>) });

export const useCalls = (params: CallParams & DateParams & { team_id?: number }) =>
  useQuery({
    queryKey: ["calls", params],
    queryFn: () => get<CallsResponse>("/calls", params as unknown as Record<string, string | number>),
  });

export const useLeads = (params: LeadParams & DateParams) =>
  useQuery({
    queryKey: ["leads", params],
    queryFn: () => get<LeadsResponse>("/leads", params as unknown as Record<string, string | number>),
  });

export const useTeams = () =>
  useQuery({ queryKey: ["teams"], queryFn: () => get<Team[]>("/teams") });

export const useCreateTeam = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; parent_id?: number | null; description?: string | null }) => post("/teams", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teams"] }),
  });
};

export const useDeleteTeam = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => del(`/teams/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teams"] }),
  });
};

export const useAddMember = (teamId: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { agent_number: string; agent_name: string }) =>
      post(`/teams/${teamId}/members`, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teams"] }),
  });
};

export const useRemoveMember = (teamId: number) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (agentName: string) =>
      del(`/teams/${teamId}/members/${encodeURIComponent(agentName)}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["teams"] }),
  });
};

export const useTargets = () =>
  useQuery({ queryKey: ["targets"], queryFn: () => get<Target[]>("/settings/targets") });

export const useSetTarget = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { target_type: string; value: number; team_id?: number }) =>
      post("/settings/targets", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["targets"] }),
  });
};

export const useBlacklist = () =>
  useQuery({ queryKey: ["blacklist"], queryFn: () => get<BlacklistEntry[]>("/settings/blacklist") });

export const useAddBlacklist = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { phone_number: string; reason?: string }) =>
      post("/settings/blacklist", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["blacklist"] }),
  });
};

export const useRemoveBlacklist = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (phone: string) => del(`/settings/blacklist/${encodeURIComponent(phone)}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["blacklist"] }),
  });
};

// ── Types ──────────────────────────────────────────────────────────────────────

export interface Summary {
  total_calls: number; incoming: number; outgoing: number;
  connected: number; missed: number; talk_time_seconds: number;
  incoming_duration: number; outgoing_duration: number;
  productive_calls: number; active_agents: number; connect_rate: number;
}

export interface PeriodStats {
  period: { from: string; to: string };
  total_calls: number; call_duration: number;
  incoming: number; incoming_duration: number;
  outgoing: number; outgoing_duration: number; missed: number;
  connected: number; productive: number;
  avg_outbound_duration: number; unique_clients: number;
}

export interface Comparison { today: PeriodStats; yesterday: PeriodStats; last_week: PeriodStats; }

export interface DailyActivity { day: string; outgoing: number; incoming: number; }

export interface Performer {
  agent_name: string | null; agent_number: string | null;
  calls: number; connected: number; connect_rate: number;
  talk_time: number; avg_duration: number; productive: number; leads: number;
}

export interface Employee {
  agent_name: string | null; agent_number: string | null;
  calls: number; outgoing: number; incoming: number;
  connected: number; connect_rate: number; talk_time: number;
  avg_duration: number; productive: number; unique_leads: number; active_days: number; fake_dials?: number; ctc_total?: number; ctc_cancelled?: number; team_leader?: string; manager?: string; role_name?: string;
}

export interface CallRecord {
  call_id: string; agent_name: string | null; agent_number: string | null;
  client_number: string; direction: string; status: string;
  disposition: string | null; start_time: string;
  call_duration: number; talk_time: number;
  campaign_name: string | null; recording_url: string | null;
}

export interface CallsStats { total: number; connected: number; avg_duration: number; }
export interface CallsResponse { stats: CallsStats; total: number; page: number; limit: number; results: CallRecord[]; }
export interface CallParams { page?: number; limit?: number; search?: string; direction?: string; status?: string; source?: string; call_type?: string; min_duration?: string; max_duration?: string; min_talk_time?: string; max_talk_time?: string; has_recording?: string; }

export interface LeadRecord {
  client_number: string; calls: number; connected: number;
  talk_time: number; avg_duration: number; reps: number;
  first_contact: string; last_contact: string;
}

export interface LeadsSummary { total_leads: number; avg_talk_time: number; avg_calls_per_lead: number; multi_rep_leads: number; }
export interface LeadsResponse { summary: LeadsSummary; total: number; page: number; limit: number; results: LeadRecord[]; }
export interface LeadParams { page?: number; limit?: number; search?: string; }

export interface TeamMember { agent_number: string; agent_name: string | null; }
export interface Team { id: number; name: string; members: TeamMember[]; }

export interface Target { id: number; team_id: number | null; target_type: string; value: number; }
export interface BlacklistEntry { phone_number: string; reason: string | null; created_at: string; }

export const useHourlyActivity = (dates: DateParams, source: Source = "all", timeParams: Record<string, string> = {}, teamId?: number, callType = "all") =>
  useQuery({ queryKey: ["hourly-activity", dates, source, timeParams, teamId, callType], queryFn: () => get<any[]>("/dashboard/hourly-activity", { ...dates, source, ...timeParams, ...(teamId ? { team_id: String(teamId) } : {}), ...(callType !== "all" ? { call_type: callType } : {}) } as Record<string, string>) });

export const useCallDistribution = (dates: DateParams, source: Source = "all", timeParams: Record<string, string> = {}, teamId?: number, callType = "all") =>
  useQuery({ queryKey: ["call-distribution", dates, source, timeParams, teamId, callType], queryFn: () => get<any>("/dashboard/call-distribution", { ...dates, source, ...timeParams, ...(teamId ? { team_id: String(teamId) } : {}), ...(callType !== "all" ? { call_type: callType } : {}) } as Record<string, string>) });

export interface PagePermission { view: boolean; export: boolean; edit: boolean; view_phone?: boolean; }
export interface Permissions { [page: string]: PagePermission; }

export const usePermissions = () =>
  useQuery({ queryKey: ["permissions"], queryFn: () => get<Permissions>("/users/permissions"), staleTime: 5 * 60 * 1000 });

export const useAllPermissions = () =>
  useQuery({ queryKey: ["permissions-all"], queryFn: () => get<any>("/users/permissions/all"), staleTime: 0 });

export const useAttendance = (params: DateParams & { source?: string; team_id?: number; search?: string }) =>
  useQuery({
    queryKey: ["attendance", params],
    queryFn: () => get<any>("/employees/attendance", params as any),
    enabled: !!(params.from_date && params.to_date),
  });

export const useTeamLeaders = () =>
  useQuery({ queryKey: ["team-leaders"], queryFn: () => get<{id:number;name:string}[]>("/employees/team-leaders") });
