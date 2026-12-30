import "server-only";

import {
  listActiveHcMembers,
  type HcAuditLogWithActor,
  type HcMemberOption,
} from "@/lib/queries/hc-planning";
import { createClient } from "@/lib/supabase/server";
import type {
  HcActivityRow,
  HcAuditLogRow,
  HcKpiMonthlyEntryRow,
  HcMonthlyPlanProgramRow,
  HcMonthlyPlanRow,
  HcMonthlyReviewRow,
  HcPerformanceStatus,
  HcPlanningYearRow,
  HcProgramKpiRow,
  HcProgramRow,
  HcWorkstreamRow,
} from "@/types/database";

export interface PreviousMonthPerformanceSummary {
  previousMonth: number | null;
  review: HcMonthlyReviewRow | null;
  kpiCounts: {
    total: number;
    onTrack: number;
    atRisk: number;
    critical: number;
  };
  activityCounts: {
    totalDue: number;
    completed: number;
    avgProgressPct: number;
  };
  openCorrectiveActionsCount: number;
}

export interface ApprovedAnnualProgramOption {
  id: string;
  code: string | null;
  title: string;
  workstreamId: string;
  workstreamName: string;
  startDate: string;
  endDate: string;
  progressPct: number;
  budgetPlanTotal: number;
  budgetActualTotal: number;
  deliverables: string[];
  kpis: HcProgramKpiRow[];
  unassignedActivities: Array<
    HcActivityRow & {
      picName: string | null;
    }
  >;
}

export interface MonthlyPlanSelectedProgramItem extends HcMonthlyPlanProgramRow {
  programTitle: string;
  programCode: string | null;
  workstreamName: string;
  programBudgetPlanTotal: number;
  programProgressPct: number;
  kpis: HcProgramKpiRow[];
  activities: Array<
    HcActivityRow & {
      picName: string | null;
    }
  >;
  activitiesBudgetPlanTotal: number;
}

export interface HcMonthlyPlanningWorkspaceData {
  planningYears: HcPlanningYearRow[];
  activeYear: HcPlanningYearRow | null;
  selectedMonth: number;
  monthlyPlansInYear: HcMonthlyPlanRow[];
  activePlan: HcMonthlyPlanRow | null;
  approvedAnnualPrograms: ApprovedAnnualProgramOption[];
  selectedPrograms: MonthlyPlanSelectedProgramItem[];
  previousMonthPerformance: PreviousMonthPerformanceSummary;
  hcMembers: HcMemberOption[];
  recentAuditLogs: HcAuditLogWithActor[];
}

function toNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function normalizeMonthlyPlan(row: HcMonthlyPlanRow): HcMonthlyPlanRow {
  return {
    ...row,
    month: toNumber(row.month, 1),
    monthly_priorities: normalizeStringArray(row.monthly_priorities),
    kpi_budget_confirmed: Boolean(row.kpi_budget_confirmed),
  };
}

function normalizeMonthlyPlanProgram(
  row: HcMonthlyPlanProgramRow
): HcMonthlyPlanProgramRow {
  return {
    ...row,
    milestones: normalizeStringArray(row.milestones),
    budget_allocation: toNumber(row.budget_allocation, 0),
  };
}

function normalizePlanningYear(row: HcPlanningYearRow): HcPlanningYearRow {
  return {
    ...row,
    year: toNumber(row.year),
    on_track_min_pct: toNumber(row.on_track_min_pct, 100),
    at_risk_min_pct: toNumber(row.at_risk_min_pct, 70),
  };
}

export async function getHcMonthlyPlanningWorkspaceData(
  selectedYearId?: string | null,
  selectedMonthParam?: number | null
): Promise<HcMonthlyPlanningWorkspaceData> {
  const supabase = await createClient();
  const currentMonth = new Date().getMonth() + 1;
  const selectedMonth =
    selectedMonthParam &&
    Number.isInteger(selectedMonthParam) &&
    selectedMonthParam >= 1 &&
    selectedMonthParam <= 12
      ? selectedMonthParam
      : currentMonth;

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
      : undefined) ??
    planningYears.find((y) => y.status === "locked") ??
    planningYears[0] ??
    null;

  if (!activeYear) {
    return {
      planningYears: [],
      activeYear: null,
      selectedMonth,
      monthlyPlansInYear: [],
      activePlan: null,
      approvedAnnualPrograms: [],
      selectedPrograms: [],
      previousMonthPerformance: {
        previousMonth: selectedMonth > 1 ? selectedMonth - 1 : null,
        review: null,
        kpiCounts: { total: 0, onTrack: 0, atRisk: 0, critical: 0 },
        activityCounts: { totalDue: 0, completed: 0, avgProgressPct: 0 },
        openCorrectiveActionsCount: 0,
      },
      hcMembers,
      recentAuditLogs: [],
    };
  }

  const prevMonth = selectedMonth > 1 ? selectedMonth - 1 : null;

  const [
    monthlyPlansRes,
    workstreamsRes,
    programsRes,
    prevReviewRes,
    openCaRes,
    auditLogsRes,
  ] = await Promise.all([
    supabase
      .from("hc_monthly_plans")
      .select("*")
      .eq("planning_year_id", activeYear.id)
      .order("month", { ascending: true }),
    supabase
      .from("hc_workstreams")
      .select("*")
      .eq("planning_year_id", activeYear.id),
    supabase
      .from("hc_programs")
      .select("*")
      .eq("planning_year_id", activeYear.id)
      .eq("approval_status", "approved_locked")
      .order("created_at", { ascending: true }),
    prevMonth
      ? supabase
          .from("hc_monthly_reviews")
          .select("*")
          .eq("planning_year_id", activeYear.id)
          .eq("month", prevMonth)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("hc_corrective_actions")
      .select("id", { count: "exact", head: true })
      .eq("planning_year_id", activeYear.id)
      .neq("status", "closed"),
    supabase
      .from("hc_audit_logs")
      .select("*")
      .eq("planning_year_id", activeYear.id)
      .eq("entity_type", "monthly_plan")
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  const monthlyPlansInYear = (
    (monthlyPlansRes.data ?? []) as HcMonthlyPlanRow[]
  ).map(normalizeMonthlyPlan);

  const activePlan =
    monthlyPlansInYear.find((mp) => mp.month === selectedMonth) ?? null;

  const rawWorkstreams = (workstreamsRes.data ?? []) as HcWorkstreamRow[];
  const workstreamNameMap = new Map<string, string>();
  for (const ws of rawWorkstreams) {
    workstreamNameMap.set(ws.id, ws.name);
  }

  const rawPrograms = (programsRes.data ?? []) as HcProgramRow[];
  const programIds = rawPrograms.map((p) => p.id);

  const [kpisRes, activitiesRes, planProgramsRes] = await Promise.all([
    programIds.length > 0
      ? supabase
          .from("hc_program_kpis")
          .select("*")
          .in("program_id", programIds)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
    programIds.length > 0
      ? supabase
          .from("hc_activities")
          .select("*")
          .in("program_id", programIds)
          .order("due_date", { ascending: true })
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
    activePlan
      ? supabase
          .from("hc_monthly_plan_programs")
          .select("*")
          .eq("monthly_plan_id", activePlan.id)
          .order("created_at", { ascending: true })
      : Promise.resolve({ data: [] }),
  ]);

  const rawKpis = ((kpisRes.data ?? []) as HcProgramKpiRow[]).map((k) => ({
    ...k,
    target_value: toNumber(k.target_value),
    actual_value: toNumber(k.actual_value),
    achievement_pct: toNumber(k.achievement_pct),
  }));
  const kpiIds = rawKpis.map((k) => k.id);

  const prevKpiEntriesRes =
    prevMonth && kpiIds.length > 0
      ? await supabase
          .from("hc_kpi_monthly_entries")
          .select("*")
          .in("kpi_id", kpiIds)
          .eq("month", prevMonth)
      : { data: [] };

  const prevKpiEntries = (prevKpiEntriesRes.data ??
    []) as HcKpiMonthlyEntryRow[];

  const rawActivities = ((activitiesRes.data ?? []) as HcActivityRow[]).map(
    (a) => ({
      ...a,
      weight: toNumber(a.weight, 1),
      budget_plan: toNumber(a.budget_plan, 0),
      budget_actual: toNumber(a.budget_actual, 0),
      progress_pct: toNumber(a.progress_pct, 0),
    })
  );

  // Build profile name map
  const profileIdSet = new Set<string>();
  for (const m of hcMembers) profileIdSet.add(m.profileId);
  for (const a of rawActivities) {
    if (a.pic_profile_id) profileIdSet.add(a.pic_profile_id);
  }
  const rawAuditLogs = (auditLogsRes.data ?? []) as HcAuditLogRow[];
  for (const log of rawAuditLogs) {
    if (log.actor_profile_id) profileIdSet.add(log.actor_profile_id);
  }

  const profileIds = Array.from(profileIdSet);
  const profilesRes =
    profileIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", profileIds)
      : { data: [] };

  const nameMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
    nameMap.set(p.id, p.full_name);
  }

  const kpisByProgram = new Map<string, HcProgramKpiRow[]>();
  for (const k of rawKpis) {
    const arr = kpisByProgram.get(k.program_id) ?? [];
    arr.push(k);
    kpisByProgram.set(k.program_id, arr);
  }

  const activitiesByProgram = new Map<
    string,
    Array<HcActivityRow & { picName: string | null }>
  >();
  for (const a of rawActivities) {
    const arr = activitiesByProgram.get(a.program_id) ?? [];
    arr.push({
      ...a,
      picName: a.pic_profile_id ? (nameMap.get(a.pic_profile_id) ?? null) : null,
    });
    activitiesByProgram.set(a.program_id, arr);
  }

  const approvedAnnualPrograms: ApprovedAnnualProgramOption[] = rawPrograms.map(
    (p) => {
      const progActivities = activitiesByProgram.get(p.id) ?? [];
      return {
        id: p.id,
        code: p.code,
        title: p.title,
        workstreamId: p.workstream_id,
        workstreamName: workstreamNameMap.get(p.workstream_id) ?? "-",
        startDate: p.start_date,
        endDate: p.end_date,
        progressPct: toNumber(p.progress_pct, 0),
        budgetPlanTotal: toNumber(p.budget_plan_total, 0),
        budgetActualTotal: toNumber(p.budget_actual_total, 0),
        deliverables: normalizeStringArray(p.deliverables),
        kpis: kpisByProgram.get(p.id) ?? [],
        unassignedActivities: progActivities.filter(
          (a) => !a.monthly_plan_id || (activePlan && a.monthly_plan_id !== activePlan.id)
        ),
      };
    }
  );

  const programMap = new Map(approvedAnnualPrograms.map((p) => [p.id, p]));

  const rawPlanPrograms = (
    (planProgramsRes.data ?? []) as HcMonthlyPlanProgramRow[]
  ).map(normalizeMonthlyPlanProgram);

  const selectedPrograms: MonthlyPlanSelectedProgramItem[] = rawPlanPrograms.map(
    (pp) => {
      const prog = programMap.get(pp.program_id);
      const monthlyActivities = (activitiesByProgram.get(pp.program_id) ?? []).filter(
        (a) => activePlan && a.monthly_plan_id === activePlan.id
      );
      const activitiesBudgetPlanTotal = monthlyActivities.reduce(
        (sum, a) => sum + toNumber(a.budget_plan, 0),
        0
      );
      return {
        ...pp,
        programTitle: prog?.title ?? "Program tidak ditemukan",
        programCode: prog?.code ?? null,
        workstreamName: prog?.workstreamName ?? "-",
        programBudgetPlanTotal: prog?.budgetPlanTotal ?? 0,
        programProgressPct: prog?.progressPct ?? 0,
        kpis: prog?.kpis ?? [],
        activities: monthlyActivities,
        activitiesBudgetPlanTotal,
      };
    }
  );

  // Previous month performance summary
  const kpiCounts = { total: 0, onTrack: 0, atRisk: 0, critical: 0 };
  for (const entry of prevKpiEntries) {
    kpiCounts.total += 1;
    const st = entry.performance_status as HcPerformanceStatus;
    if (st === "on_track") kpiCounts.onTrack += 1;
    else if (st === "at_risk") kpiCounts.atRisk += 1;
    else kpiCounts.critical += 1;
  }

  let totalDue = 0;
  let completed = 0;
  let progressSum = 0;
  if (prevMonth) {
    const prevPrefix = `${activeYear.year}-${String(prevMonth).padStart(2, "0")}-`;
    for (const a of rawActivities) {
      if (a.due_date.startsWith(prevPrefix)) {
        totalDue += 1;
        if (a.status === "completed") completed += 1;
        progressSum += toNumber(a.progress_pct, 0);
      }
    }
  }

  const previousMonthPerformance: PreviousMonthPerformanceSummary = {
    previousMonth: prevMonth,
    review: (prevReviewRes.data as HcMonthlyReviewRow | null) ?? null,
    kpiCounts,
    activityCounts: {
      totalDue,
      completed,
      avgProgressPct:
        totalDue > 0 ? Math.round((progressSum / totalDue) * 100) / 100 : 0,
    },
    openCorrectiveActionsCount: openCaRes.count ?? 0,
  };

  const recentAuditLogs: HcAuditLogWithActor[] = rawAuditLogs.map((log) => ({
    ...log,
    actorName: nameMap.get(log.actor_profile_id) ?? "Pengguna HC",
  }));

  return {
    planningYears,
    activeYear,
    selectedMonth,
    monthlyPlansInYear,
    activePlan,
    approvedAnnualPrograms,
    selectedPrograms,
    previousMonthPerformance,
    hcMembers,
    recentAuditLogs,
  };
}
