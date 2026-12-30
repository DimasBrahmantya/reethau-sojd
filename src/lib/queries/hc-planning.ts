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

export interface HcBaseContext {
  planningYears: HcPlanningYearRow[];
  activeYear: HcPlanningYearRow | null;
  hcMembers: HcMemberOption[];
  profileNameMap: Map<string, string>;
}

const HC_ROLE_WEIGHT: Record<HcRole, number> = {
  hc_head: 1,
  hc_supervisor: 2,
  hc_pic: 3,
};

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

function buildHcMemberOptions(
  memberRows: Array<{ profile_id: string; hc_role: string; is_active: boolean }>,
  profileNameMap: Map<string, string>
): HcMemberOption[] {
  return memberRows
    .map((m) => ({
      profileId: m.profile_id,
      fullName: profileNameMap.get(m.profile_id) ?? "Anggota HC",
      hcRole: m.hc_role as HcRole,
      isActive: Boolean(m.is_active),
    }))
    .sort((a, b) => {
      const rw = HC_ROLE_WEIGHT[a.hcRole] - HC_ROLE_WEIGHT[b.hcRole];
      if (rw !== 0) return rw;
      return a.fullName.localeCompare(b.fullName, "id-ID");
    });
}

/**
 * Loads planning years, active HC members, and profile display names in ONE parallel DB roundtrip.
 */
export async function loadHcBaseContext(
  selectedYearId?: string | null,
  options?: { preferLockedYear?: boolean }
): Promise<HcBaseContext> {
  const supabase = await createClient();

  const [yearsRes, membersRes, profilesRes] = await Promise.all([
    supabase
      .from("hc_planning_years")
      .select("*")
      .order("year", { ascending: false }),
    supabase
      .from("hc_members")
      .select("profile_id, hc_role, is_active")
      .eq("is_active", true),
    supabase.from("profiles").select("id, full_name"),
  ]);

  const planningYears = ((yearsRes.data ?? []) as HcPlanningYearRow[]).map(
    normalizePlanningYear
  );

  const activeYear =
    (selectedYearId
      ? planningYears.find((y) => y.id === selectedYearId)
      : undefined) ??
    (options?.preferLockedYear
      ? planningYears.find((y) => y.status === "locked")
      : undefined) ??
    planningYears[0] ??
    null;

  const profileNameMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
    profileNameMap.set(p.id, p.full_name);
  }

  const hcMembers = buildHcMemberOptions(membersRes.data ?? [], profileNameMap);

  return {
    planningYears,
    activeYear,
    hcMembers,
    profileNameMap,
  };
}

/**
 * Loads all active HC members from `hc_members` joined with `profiles.full_name` in 1 parallel roundtrip.
 */
export async function listActiveHcMembers(): Promise<HcMemberOption[]> {
  const supabase = await createClient();
  const [membersRes, profilesRes] = await Promise.all([
    supabase
      .from("hc_members")
      .select("profile_id, hc_role, is_active")
      .eq("is_active", true),
    supabase.from("profiles").select("id, full_name"),
  ]);

  const profileNameMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
    profileNameMap.set(p.id, p.full_name);
  }

  return buildHcMemberOptions(membersRes.data ?? [], profileNameMap);
}

interface RawProgramWithChildren extends HcProgramRow {
  hc_program_kpis?: Array<
    HcProgramKpiRow & {
      hc_kpi_monthly_entries?: HcKpiMonthlyEntryRow[];
    }
  >;
  hc_activities?: HcActivityRow[];
}

/**
 * Loads the complete Phase 2 Annual Planning workspace in 2 parallel DB roundtrips.
 */
export async function getHcPlanningWorkspaceData(
  selectedYearId?: string | null
): Promise<HcPlanningWorkspaceData> {
  const { planningYears, activeYear, hcMembers, profileNameMap } =
    await loadHcBaseContext(selectedYearId);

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

  const supabase = await createClient();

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
        .select(
          "*, hc_program_kpis(*, hc_kpi_monthly_entries(*)), hc_activities(*)"
        )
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
  const rawPrograms = (programsRes.data ?? []) as RawProgramWithChildren[];
  const rawAuditLogs = (auditLogsRes.data ?? []) as HcAuditLogRow[];

  const objectiveMap = new Map<string, HcObjectiveRow>();
  for (const obj of objectives) objectiveMap.set(obj.id, obj);

  const workstreamMap = new Map<string, HcWorkstreamRow>();
  for (const ws of rawWorkstreams) workstreamMap.set(ws.id, ws);

  const programs: HcProgramDetailed[] = rawPrograms.map((raw) => {
    const { hc_program_kpis, hc_activities, ...p } = raw;
    const ws = workstreamMap.get(p.workstream_id);

    const kpis: HcProgramKpiWithMonthly[] = (hc_program_kpis ?? [])
      .map((rawKpi) => {
        const { hc_kpi_monthly_entries, ...kpi } = rawKpi;
        const monthlyEntries: HcKpiMonthlyEntryRow[] = (
          hc_kpi_monthly_entries ?? []
        )
          .map((entry) => ({
            ...entry,
            month: toNumber(entry.month),
            target_value: toNumber(entry.target_value),
            actual_value: toNumber(entry.actual_value),
            achievement_pct: toNumber(entry.achievement_pct),
          }))
          .sort((a, b) => a.month - b.month);

        return {
          ...kpi,
          target_value: toNumber(kpi.target_value),
          actual_value: toNumber(kpi.actual_value),
          achievement_pct: toNumber(kpi.achievement_pct),
          monthlyEntries,
        };
      })
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    const activities: HcActivityWithNames[] = (hc_activities ?? [])
      .map((act) => ({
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
      }))
      .sort((a, b) => {
        const sd = a.start_date.localeCompare(b.start_date);
        if (sd !== 0) return sd;
        return a.created_at.localeCompare(b.created_at);
      });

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
      kpis,
      activities,
    };
  });

  const programsByWorkstream = new Map<string, HcProgramDetailed[]>();
  for (const prog of programs) {
    const list = programsByWorkstream.get(prog.workstream_id) ?? [];
    list.push(prog);
    programsByWorkstream.set(prog.workstream_id, list);
  }

  const workstreams: HcWorkstreamWithObjective[] = rawWorkstreams.map((ws) => {
    const obj = ws.objective_id ? objectiveMap.get(ws.objective_id) : null;
    const wsPrograms = programsByWorkstream.get(ws.id) ?? [];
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
 * Loads Planning Years & audit logs for `/hc/settings` in 2 DB roundtrips.
 */
export async function getHcSettingsData(
  selectedYearId?: string | null
): Promise<HcSettingsData> {
  const supabase = await createClient();

  const [yearsRes, profilesRes] = await Promise.all([
    supabase
      .from("hc_planning_years")
      .select("*")
      .order("year", { ascending: false }),
    supabase.from("profiles").select("id, full_name"),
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
  const nameMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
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
