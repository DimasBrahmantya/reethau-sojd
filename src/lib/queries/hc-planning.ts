import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  HcActivityRow,
  HcAuditLogRow,
  HcKpiMonthlyEntryRow,
  HcObjectiveRow,
  HcPlanningYearRow,
  HcProgramKpiRow,
  HcProgramRow,
  HcRole,
  HcWorkstreamRow,
} from "@/types/database";

export interface HcMemberOption {
  profileId: string;
  fullName: string;
  hcRole: HcRole;
  isActive: boolean;
}

export interface HcProgramKpiWithMonthly extends HcProgramKpiRow {
  monthlyEntries: HcKpiMonthlyEntryRow[];
}

export interface HcActivityWithNames extends HcActivityRow {
  picName: string | null;
  supervisorName: string | null;
}

export interface HcProgramDetailed extends HcProgramRow {
  workstreamName: string;
  workstreamCode: string | null;
  reviewedByName: string | null;
  kpis: HcProgramKpiWithMonthly[];
  activities: HcActivityWithNames[];
}

export interface HcWorkstreamWithObjective extends HcWorkstreamRow {
  objectiveTitle: string | null;
  objectiveCode: string | null;
  programCount: number;
  budgetPlanTotal: number;
}

export interface HcAuditLogWithActor extends HcAuditLogRow {
  actorName: string;
}

export interface HcPlanningWorkspaceData {
  planningYears: HcPlanningYearRow[];
  activeYear: HcPlanningYearRow | null;
  objectives: HcObjectiveRow[];
  workstreams: HcWorkstreamWithObjective[];
  programs: HcProgramDetailed[];
  hcMembers: HcMemberOption[];
  recentAuditLogs: HcAuditLogWithActor[];
}

export interface HcSettingsData {
  planningYears: HcPlanningYearRow[];
  activeYear: HcPlanningYearRow | null;
  auditLogs: HcAuditLogWithActor[];
}

function toNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizePlanningYear(row: HcPlanningYearRow): HcPlanningYearRow {
  return {
    ...row,
    year: toNumber(row.year),
    on_track_min_pct: toNumber(row.on_track_min_pct, 100),
    at_risk_min_pct: toNumber(row.at_risk_min_pct, 70),
  };
}

function normalizeDeliverables(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

/**
 * Loads all active HC members from `hc_members` joined with `profiles.full_name`.
 */
export async function listActiveHcMembers(): Promise<HcMemberOption[]> {
  const supabase = await createClient();
  const { data: members } = await supabase
    .from("hc_members")
    .select("profile_id, hc_role, is_active")
    .eq("is_active", true);

  const memberRows = members ?? [];
  if (memberRows.length === 0) return [];

  const profileIds = memberRows.map((m) => m.profile_id);
  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, full_name")
    .in("id", profileIds);

  const nameMap = new Map<string, string>();
  for (const p of profiles ?? []) {
    nameMap.set(p.id, p.full_name);
  }

  const roleWeight: Record<HcRole, number> = {
    hc_head: 1,
    hc_supervisor: 2,
    hc_pic: 3,
  };

  return memberRows
    .map((m) => ({
      profileId: m.profile_id,
      fullName: nameMap.get(m.profile_id) ?? "Anggota HC",
      hcRole: m.hc_role as HcRole,
      isActive: Boolean(m.is_active),
    }))
    .sort((a, b) => {
      const rw = roleWeight[a.hcRole] - roleWeight[b.hcRole];
      if (rw !== 0) return rw;
      return a.fullName.localeCompare(b.fullName, "id-ID");
    });
}

/**
 * Loads the complete Phase 2 Annual Planning workspace for the selected (or latest) planning year.
 */
export async function getHcPlanningWorkspaceData(
  selectedYearId?: string | null
): Promise<HcPlanningWorkspaceData> {
  const supabase = await createClient();

  const [yearsRes, hcMembers] = await Promise.all([
    supabase
      .from("hc_planning_years")
      .select("*")
      .order("year", { ascending: false }),
    listActiveHcMembers(),
  ]);

  const planningYears = ((yearsRes.data ?? []) as HcPlanningYearRow[]).map(
    normalizePlanningYear
  );

  const activeYear =
    (selectedYearId
      ? planningYears.find((y) => y.id === selectedYearId)
      : null) ??
    planningYears[0] ??
    null;

  if (!activeYear) {
    return {
      planningYears: [],
      activeYear: null,
      objectives: [],
      workstreams: [],
      programs: [],
      hcMembers,
      recentAuditLogs: [],
    };
  }

  const [objectivesRes, workstreamsRes, programsRes, auditLogsRes] =
    await Promise.all([
      supabase
        .from("hc_objectives")
        .select("*")
        .eq("planning_year_id", activeYear.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("hc_workstreams")
        .select("*")
        .eq("planning_year_id", activeYear.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("hc_programs")
        .select("*")
        .eq("planning_year_id", activeYear.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("hc_audit_logs")
        .select("*")
        .eq("planning_year_id", activeYear.id)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

  const objectives = (objectivesRes.data ?? []) as HcObjectiveRow[];
  const rawWorkstreams = (workstreamsRes.data ?? []) as HcWorkstreamRow[];
  const rawPrograms = (programsRes.data ?? []) as HcProgramRow[];
  const rawAuditLogs = (auditLogsRes.data ?? []) as HcAuditLogRow[];

  const programIds = rawPrograms.map((p) => p.id);

  const [kpisRes, activitiesRes] =
    programIds.length > 0
      ? await Promise.all([
          supabase
            .from("hc_program_kpis")
            .select("*")
            .in("program_id", programIds)
            .order("created_at", { ascending: true }),
          supabase
            .from("hc_activities")
            .select("*")
            .in("program_id", programIds)
            .order("start_date", { ascending: true })
            .order("created_at", { ascending: true }),
        ])
      : [{ data: [] }, { data: [] }];

  const rawKpis = (kpisRes.data ?? []) as HcProgramKpiRow[];
  const rawActivities = (activitiesRes.data ?? []) as HcActivityRow[];

  const kpiIds = rawKpis.map((k) => k.id);

  // Collect all referenced profile IDs for display names
  const profileIdSet = new Set<string>();
  for (const m of hcMembers) profileIdSet.add(m.profileId);
  for (const p of rawPrograms) {
    if (p.reviewed_by) profileIdSet.add(p.reviewed_by);
  }
  for (const a of rawActivities) {
    if (a.pic_profile_id) profileIdSet.add(a.pic_profile_id);
    if (a.supervisor_profile_id) profileIdSet.add(a.supervisor_profile_id);
  }
  for (const log of rawAuditLogs) {
    if (log.actor_profile_id) profileIdSet.add(log.actor_profile_id);
  }
  const profileIds = Array.from(profileIdSet);

  const [monthlyRes, profilesRes] = await Promise.all([
    kpiIds.length > 0
      ? supabase
          .from("hc_kpi_monthly_entries")
          .select("*")
          .in("kpi_id", kpiIds)
          .order("month", { ascending: true })
      : Promise.resolve({ data: [] }),
    profileIds.length > 0
      ? supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", profileIds)
      : Promise.resolve({ data: [] }),
  ]);

  const rawMonthly = (monthlyRes.data ?? []) as HcKpiMonthlyEntryRow[];
  const profileNameMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
    profileNameMap.set(p.id, p.full_name);
  }

  // Group monthly entries by kpi_id
  const monthlyByKpi = new Map<string, HcKpiMonthlyEntryRow[]>();
  for (const entry of rawMonthly) {
    const normalized: HcKpiMonthlyEntryRow = {
      ...entry,
      month: toNumber(entry.month),
      target_value: toNumber(entry.target_value),
      actual_value: toNumber(entry.actual_value),
      achievement_pct: toNumber(entry.achievement_pct),
    };
    const list = monthlyByKpi.get(entry.kpi_id) ?? [];
    list.push(normalized);
    monthlyByKpi.set(entry.kpi_id, list);
  }

  // Group KPIs by program_id
  const kpisByProgram = new Map<string, HcProgramKpiWithMonthly[]>();
  for (const kpi of rawKpis) {
    const item: HcProgramKpiWithMonthly = {
      ...kpi,
      target_value: toNumber(kpi.target_value),
      actual_value: toNumber(kpi.actual_value),
      achievement_pct: toNumber(kpi.achievement_pct),
      monthlyEntries: monthlyByKpi.get(kpi.id) ?? [],
    };
    const list = kpisByProgram.get(kpi.program_id) ?? [];
    list.push(item);
    kpisByProgram.set(kpi.program_id, list);
  }

  // Group activities by program_id
  const activitiesByProgram = new Map<string, HcActivityWithNames[]>();
  for (const act of rawActivities) {
    const item: HcActivityWithNames = {
      ...act,
      weight: toNumber(act.weight, 1),
      budget_plan: toNumber(act.budget_plan),
      budget_actual: toNumber(act.budget_actual),
      progress_pct: toNumber(act.progress_pct),
      picName: act.pic_profile_id
        ? (profileNameMap.get(act.pic_profile_id) ?? null)
        : null,
      supervisorName: act.supervisor_profile_id
        ? (profileNameMap.get(act.supervisor_profile_id) ?? null)
        : null,
    };
    const list = activitiesByProgram.get(act.program_id) ?? [];
    list.push(item);
    activitiesByProgram.set(act.program_id, list);
  }

  const objectiveMap = new Map<string, HcObjectiveRow>();
  for (const obj of objectives) objectiveMap.set(obj.id, obj);

  const workstreamMap = new Map<string, HcWorkstreamRow>();
  for (const ws of rawWorkstreams) workstreamMap.set(ws.id, ws);

  const programs: HcProgramDetailed[] = rawPrograms.map((p) => {
    const ws = workstreamMap.get(p.workstream_id);
    return {
      ...p,
      deliverables: normalizeDeliverables(p.deliverables),
      progress_pct: toNumber(p.progress_pct),
      budget_plan_total: toNumber(p.budget_plan_total),
      budget_actual_total: toNumber(p.budget_actual_total),
      workstreamName: ws?.name ?? "Workstream",
      workstreamCode: ws?.code ?? null,
      reviewedByName: p.reviewed_by
        ? (profileNameMap.get(p.reviewed_by) ?? null)
        : null,
      kpis: kpisByProgram.get(p.id) ?? [],
      activities: activitiesByProgram.get(p.id) ?? [],
    };
  });

  const workstreams: HcWorkstreamWithObjective[] = rawWorkstreams.map((ws) => {
    const obj = ws.objective_id ? objectiveMap.get(ws.objective_id) : null;
    const wsPrograms = programs.filter((p) => p.workstream_id === ws.id);
    const budgetPlanTotal = wsPrograms.reduce(
      (sum, p) => sum + p.budget_plan_total,
      0
    );
    return {
      ...ws,
      objectiveTitle: obj?.title ?? null,
      objectiveCode: obj?.code ?? null,
      programCount: wsPrograms.length,
      budgetPlanTotal,
    };
  });

  const recentAuditLogs: HcAuditLogWithActor[] = rawAuditLogs.map((log) => ({
    ...log,
    actorName: profileNameMap.get(log.actor_profile_id) ?? "Pengguna HC",
  }));

  return {
    planningYears,
    activeYear,
    objectives,
    workstreams,
    programs,
    hcMembers,
    recentAuditLogs,
  };
}

/**
 * Loads Planning Years & audit logs for `/hc/settings`.
 */
export async function getHcSettingsData(
  selectedYearId?: string | null
): Promise<HcSettingsData> {
  const supabase = await createClient();

  const { data: yearsData } = await supabase
    .from("hc_planning_years")
    .select("*")
    .order("year", { ascending: false });

  const planningYears = ((yearsData ?? []) as HcPlanningYearRow[]).map(
    normalizePlanningYear
  );
  const activeYear =
    (selectedYearId
      ? planningYears.find((y) => y.id === selectedYearId)
      : null) ??
    planningYears[0] ??
    null;

  if (!activeYear) {
    return {
      planningYears: [],
      activeYear: null,
      auditLogs: [],
    };
  }

  const { data: rawLogs } = await supabase
    .from("hc_audit_logs")
    .select("*")
    .eq("planning_year_id", activeYear.id)
    .in("action", ["update_kpi_thresholds", "lock_plan", "unlock_plan"])
    .order("created_at", { ascending: false })
    .limit(20);

  const logs = (rawLogs ?? []) as HcAuditLogRow[];
  const actorIds = Array.from(new Set(logs.map((l) => l.actor_profile_id)));

  const { data: profiles } =
    actorIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", actorIds)
      : { data: [] };

  const nameMap = new Map<string, string>();
  for (const p of profiles ?? []) {
    nameMap.set(p.id, p.full_name);
  }

  return {
    planningYears,
    activeYear,
    auditLogs: logs.map((log) => ({
      ...log,
      actorName: nameMap.get(log.actor_profile_id) ?? "Pengguna HC",
    })),
  };
}
