import "server-only";

import {
  evaluateKpiForMonth,
  isCorrectiveActionOverdue,
  round2,
  summarizeKpiStatuses,
  type KpiStatusSummary,
  type KpiThresholds,
} from "@/lib/hc/kpi-status";
import {
  loadHcBaseContext,
  type HcMemberOption,
} from "@/lib/queries/hc-planning";
import { createClient } from "@/lib/supabase/server";
import type {
  HcActivityRow,
  HcCorrectiveActionRow,
  HcKpiMonthlyEntryRow,
  HcMonthlyReviewRow,
  HcObjectiveRow,
  HcPerformanceStatus,
  HcPlanningYearRow,
  HcProgramApprovalStatus,
  HcProgramKpiRow,
  HcProgramRow,
  HcQuarterlyReviewRow,
  HcWorkstreamRow,
} from "@/types/database";

export interface HcReviewKpiItem extends HcProgramKpiRow {
  programTitle: string;
  programCode: string | null;
  workstreamId: string;
  workstreamName: string;
  workstreamCode: string | null;
  monthlyEntries: HcKpiMonthlyEntryRow[];
}

export interface HcMonthlyReviewWithActor extends HcMonthlyReviewRow {
  reviewedByName: string | null;
}

export interface HcQuarterlyReviewWithActor extends HcQuarterlyReviewRow {
  reviewedByName: string | null;
}

export interface HcCorrectiveActionDetailed extends HcCorrectiveActionRow {
  programTitle: string | null;
  programCode: string | null;
  kpiName: string | null;
  ownerName: string;
  createdByName: string;
  closedByName: string | null;
}

export interface HcReviewProgramSummary {
  id: string;
  workstreamId: string;
  workstreamName: string;
  workstreamCode: string | null;
  code: string | null;
  title: string;
  approvalStatus: HcProgramApprovalStatus;
  progressPct: number;
  budgetPlanTotal: number;
  budgetActualTotal: number;
}

export interface HcReviewsWorkspaceData {
  planningYears: HcPlanningYearRow[];
  activeYear: HcPlanningYearRow | null;
  hcMembers: HcMemberOption[];
  workstreams: Array<{ id: string; code: string | null; name: string }>;
  programs: HcReviewProgramSummary[];
  kpis: HcReviewKpiItem[];
  monthlyReviews: HcMonthlyReviewWithActor[];
  correctiveActions: HcCorrectiveActionDetailed[];
  quarterlyReviews: HcQuarterlyReviewWithActor[];
}

export interface HcDashboardWorkstreamRow {
  id: string;
  code: string | null;
  name: string;
  objectiveCode: string | null;
  objectiveTitle: string | null;
  programCount: number;
  avgProgressPct: number;
  budgetPlanTotal: number;
  budgetActualTotal: number;
  budgetAbsorptionPct: number;
  kpiOnTrack: number;
  kpiAtRisk: number;
  kpiCritical: number;
}

export interface HcDashboardRiskKpiItem {
  kpiId: string;
  kpiName: string;
  unit: string;
  trackingFrequency: HcProgramKpiRow["tracking_frequency"];
  programId: string;
  programCode: string | null;
  programTitle: string;
  workstreamName: string;
  targetValue: number;
  proRataTargetValue: number | null;
  actualValue: number;
  achievementPct: number;
  annualAchievementPct: number | null;
  status: "at_risk" | "critical";
}

export interface HcDashboardRiskProgramItem {
  programId: string;
  programCode: string | null;
  programTitle: string;
  workstreamName: string;
  progressPct: number;
  atRiskKpiCount: number;
  criticalKpiCount: number;
  worstStatus: "at_risk" | "critical";
}

export interface HcDashboardUpcomingActivity {
  id: string;
  title: string;
  programId: string;
  programCode: string | null;
  programTitle: string;
  workstreamName: string;
  picName: string | null;
  dueDate: string;
  progressPct: number;
  status: HcActivityRow["status"];
  daysUntilDue: number;
  isOverdue: boolean;
}

export interface HcDashboardData {
  planningYears: HcPlanningYearRow[];
  activeYear: HcPlanningYearRow | null;
  referenceMonth: number;
  summary: {
    totalPrograms: number;
    approvedLockedPrograms: number;
    avgProgramProgressPct: number;
    kpiSummary: KpiStatusSummary;
    budgetPlanTotal: number;
    budgetActualTotal: number;
    budgetAbsorptionPct: number;
    isOverBudget: boolean;
    pendingValidationsCount: number;
    openCorrectiveActionsCount: number;
    escalatedActionsCount: number;
    overdueActionsCount: number;
  };
  workstreamBreakdown: HcDashboardWorkstreamRow[];
  atRiskAndCriticalKpis: HcDashboardRiskKpiItem[];
  atRiskPrograms: HcDashboardRiskProgramItem[];
  upcomingActivities: HcDashboardUpcomingActivity[];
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

export function getReferenceReviewMonth(planningYear: number): number {
  const now = new Date();
  const currentYear = now.getFullYear();
  if (planningYear < currentYear) return 12;
  if (planningYear > currentYear) return 1;
  return now.getMonth() + 1;
}

function resolveKpiValuesForMonth(
  kpi: HcReviewKpiItem,
  month: number
): { targetValue: number; actualValue: number } {
  if (kpi.tracking_frequency === "monthly") {
    const entry = kpi.monthlyEntries.find((e) => e.month === month);
    return {
      targetValue: entry ? entry.target_value : kpi.target_value,
      actualValue: entry ? entry.actual_value : 0,
    };
  }

  // Annual KPI: use monthly entry for `month` if recorded, else latest recorded entry <= month, else kpi.actual_value
  const exactEntry = kpi.monthlyEntries.find((e) => e.month === month);
  if (exactEntry) {
    return {
      targetValue: kpi.target_value,
      actualValue: exactEntry.actual_value,
    };
  }

  const priorEntries = kpi.monthlyEntries
    .filter((e) => e.month <= month)
    .sort((a, b) => b.month - a.month);

  return {
    targetValue: kpi.target_value,
    actualValue: priorEntries[0]?.actual_value ?? kpi.actual_value,
  };
}

interface RawReviewProgramWithKpis extends HcProgramRow {
  hc_program_kpis?: Array<
    HcProgramKpiRow & {
      hc_kpi_monthly_entries?: HcKpiMonthlyEntryRow[];
    }
  >;
}

interface RawDashboardProgramWithChildren extends RawReviewProgramWithKpis {
  hc_activities?: Array<
    Pick<
      HcActivityRow,
      | "id"
      | "program_id"
      | "title"
      | "pic_profile_id"
      | "due_date"
      | "progress_pct"
      | "status"
    > & {
      hc_activity_updates?: Array<{ validation_status: string }>;
    }
  >;
}

/**
 * Loads all data required for `/hc/reviews` in 2 parallel DB roundtrips.
 */
export async function getHcReviewsWorkspaceData(
  selectedYearId?: string | null
): Promise<HcReviewsWorkspaceData> {
  const { planningYears, activeYear, hcMembers, profileNameMap } =
    await loadHcBaseContext(selectedYearId);

  if (!activeYear) {
    return {
      planningYears: [],
      activeYear: null,
      hcMembers,
      workstreams: [],
      programs: [],
      kpis: [],
      monthlyReviews: [],
      correctiveActions: [],
      quarterlyReviews: [],
    };
  }

  const supabase = await createClient();

  const [
    workstreamsRes,
    programsRes,
    monthlyReviewsRes,
    correctiveActionsRes,
    quarterlyReviewsRes,
  ] = await Promise.all([
    supabase
      .from("hc_workstreams")
      .select("id, code, name, sort_order, created_at")
      .eq("planning_year_id", activeYear.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("hc_programs")
      .select("*, hc_program_kpis(*, hc_kpi_monthly_entries(*))")
      .eq("planning_year_id", activeYear.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("hc_monthly_reviews")
      .select("*")
      .eq("planning_year_id", activeYear.id)
      .order("month", { ascending: true }),
    supabase
      .from("hc_corrective_actions")
      .select("*")
      .eq("planning_year_id", activeYear.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("hc_quarterly_reviews")
      .select("*")
      .eq("planning_year_id", activeYear.id)
      .order("quarter", { ascending: true }),
  ]);

  const rawWorkstreams = (workstreamsRes.data ?? []) as HcWorkstreamRow[];
  const rawPrograms = (programsRes.data ?? []) as RawReviewProgramWithKpis[];
  const rawMonthlyReviews = (monthlyReviewsRes.data ??
    []) as HcMonthlyReviewRow[];
  const rawActions = (correctiveActionsRes.data ??
    []) as HcCorrectiveActionRow[];
  const rawQuarterlyReviews = (quarterlyReviewsRes.data ??
    []) as HcQuarterlyReviewRow[];

  const workstreamMap = new Map<string, HcWorkstreamRow>();
  for (const ws of rawWorkstreams) workstreamMap.set(ws.id, ws);

  const programMap = new Map<string, RawReviewProgramWithKpis>();
  const kpiMap = new Map<string, HcProgramKpiRow>();
  const kpis: HcReviewKpiItem[] = [];

  for (const prog of rawPrograms) {
    programMap.set(prog.id, prog);
    const ws = workstreamMap.get(prog.workstream_id);
    const sortedKpis = [...(prog.hc_program_kpis ?? [])].sort((a, b) =>
      a.created_at.localeCompare(b.created_at)
    );
    for (const rawKpi of sortedKpis) {
      const { hc_kpi_monthly_entries, ...kpi } = rawKpi;
      kpiMap.set(kpi.id, kpi);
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

      kpis.push({
        ...kpi,
        target_value: toNumber(kpi.target_value),
        actual_value: toNumber(kpi.actual_value),
        achievement_pct: toNumber(kpi.achievement_pct),
        programTitle: prog.title ?? "Program HC",
        programCode: prog.code ?? null,
        workstreamId: prog.workstream_id,
        workstreamName: ws?.name ?? "Workstream",
        workstreamCode: ws?.code ?? null,
        monthlyEntries,
      });
    }
  }

  const programs: HcReviewProgramSummary[] = rawPrograms.map((p) => {
    const ws = workstreamMap.get(p.workstream_id);
    return {
      id: p.id,
      workstreamId: p.workstream_id,
      workstreamName: ws?.name ?? "Workstream",
      workstreamCode: ws?.code ?? null,
      code: p.code,
      title: p.title,
      approvalStatus: p.approval_status as HcProgramApprovalStatus,
      progressPct: toNumber(p.progress_pct),
      budgetPlanTotal: toNumber(p.budget_plan_total),
      budgetActualTotal: toNumber(p.budget_actual_total),
    };
  });

  const monthlyReviews: HcMonthlyReviewWithActor[] = rawMonthlyReviews.map(
    (mr) => ({
      ...mr,
      month: toNumber(mr.month),
      reviewedByName: mr.reviewed_by
        ? (profileNameMap.get(mr.reviewed_by) ?? "Tim HC")
        : null,
    })
  );

  const quarterlyReviews: HcQuarterlyReviewWithActor[] =
    rawQuarterlyReviews.map((qr) => ({
      ...qr,
      quarter: toNumber(qr.quarter),
      reviewedByName: qr.reviewed_by
        ? (profileNameMap.get(qr.reviewed_by) ?? "HC Head")
        : null,
    }));

  const correctiveActions: HcCorrectiveActionDetailed[] = rawActions.map(
    (act) => {
      const prog = act.program_id ? programMap.get(act.program_id) : null;
      const kpi = act.kpi_id ? kpiMap.get(act.kpi_id) : null;
      return {
        ...act,
        programTitle: prog?.title ?? null,
        programCode: prog?.code ?? null,
        kpiName: kpi?.name ?? null,
        ownerName: profileNameMap.get(act.owner_profile_id) ?? "Anggota HC",
        createdByName: profileNameMap.get(act.created_by) ?? "Tim HC",
        closedByName: act.closed_by
          ? (profileNameMap.get(act.closed_by) ?? "Tim HC")
          : null,
      };
    }
  );

  return {
    planningYears,
    activeYear,
    hcMembers,
    workstreams: rawWorkstreams.map((ws) => ({
      id: ws.id,
      code: ws.code,
      name: ws.name,
    })),
    programs,
    kpis,
    monthlyReviews,
    correctiveActions,
    quarterlyReviews,
  };
}

/**
 * Loads consolidated executive dashboard metrics for `/hc` in 2 parallel DB roundtrips.
 */
export async function getHcDashboardData(
  selectedYearId?: string | null
): Promise<HcDashboardData> {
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
      referenceMonth: new Date().getMonth() + 1,
      summary: {
        totalPrograms: 0,
        approvedLockedPrograms: 0,
        avgProgramProgressPct: 0,
        kpiSummary: { total: 0, onTrack: 0, atRisk: 0, critical: 0 },
        budgetPlanTotal: 0,
        budgetActualTotal: 0,
        budgetAbsorptionPct: 0,
        isOverBudget: false,
        pendingValidationsCount: 0,
        openCorrectiveActionsCount: 0,
        escalatedActionsCount: 0,
        overdueActionsCount: 0,
      },
      workstreamBreakdown: [],
      atRiskAndCriticalKpis: [],
      atRiskPrograms: [],
      upcomingActivities: [],
    };
  }

  const profileNameMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
    profileNameMap.set(p.id, p.full_name);
  }

  const [objectivesRes, workstreamsRes, programsRes, actionsRes] =
    await Promise.all([
      supabase
        .from("hc_objectives")
        .select("id, code, title")
        .eq("planning_year_id", activeYear.id),
      supabase
        .from("hc_workstreams")
        .select("id, objective_id, code, name, sort_order, created_at")
        .eq("planning_year_id", activeYear.id)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("hc_programs")
        .select(
          "id, workstream_id, code, title, approval_status, progress_pct, budget_plan_total, budget_actual_total, created_at, hc_program_kpis(*, hc_kpi_monthly_entries(*)), hc_activities(id, program_id, title, pic_profile_id, due_date, progress_pct, status, hc_activity_updates(validation_status))"
        )
        .eq("planning_year_id", activeYear.id)
        .order("created_at", { ascending: true }),
      supabase
        .from("hc_corrective_actions")
        .select("id, status, deadline, escalated_to_hc_head")
        .eq("planning_year_id", activeYear.id),
    ]);

  const objectives = (objectivesRes.data ?? []) as Array<
    Pick<HcObjectiveRow, "id" | "code" | "title">
  >;
  const rawWorkstreams = (workstreamsRes.data ?? []) as HcWorkstreamRow[];
  const rawPrograms = (programsRes.data ??
    []) as unknown as RawDashboardProgramWithChildren[];
  const rawActions = (actionsRes.data ?? []) as Array<
    Pick<
      HcCorrectiveActionRow,
      "id" | "status" | "deadline" | "escalated_to_hc_head"
    >
  >;

  const objectiveMap = new Map<
    string,
    Pick<HcObjectiveRow, "id" | "code" | "title">
  >();
  for (const obj of objectives) objectiveMap.set(obj.id, obj);

  const workstreamMap = new Map<string, HcWorkstreamRow>();
  for (const ws of rawWorkstreams) workstreamMap.set(ws.id, ws);

  const programMap = new Map<string, RawDashboardProgramWithChildren>();
  for (const prog of rawPrograms) programMap.set(prog.id, prog);

  const referenceMonth = getReferenceReviewMonth(activeYear.year);
  const thresholds: KpiThresholds = {
    onTrackMinPct: activeYear.on_track_min_pct,
    atRiskMinPct: activeYear.at_risk_min_pct,
  };

  const evaluatedStatuses: HcPerformanceStatus[] = [];
  const kpiStatusesByWorkstream = new Map<string, HcPerformanceStatus[]>();
  const riskKpis: HcDashboardRiskKpiItem[] = [];
  const riskProgramCounts = new Map<
    string,
    { atRisk: number; critical: number }
  >();

  let pendingValidationsCount = 0;
  const allNonCompletedActivities: Array<
    Pick<
      HcActivityRow,
      | "id"
      | "program_id"
      | "title"
      | "pic_profile_id"
      | "due_date"
      | "progress_pct"
      | "status"
    >
  > = [];

  for (const prog of rawPrograms) {
    const ws = workstreamMap.get(prog.workstream_id);

    for (const rawKpi of prog.hc_program_kpis ?? []) {
      const { hc_kpi_monthly_entries, ...kpi } = rawKpi;
      const monthlyEntries: HcKpiMonthlyEntryRow[] = (
        hc_kpi_monthly_entries ?? []
      ).map((entry) => ({
        ...entry,
        month: toNumber(entry.month),
        target_value: toNumber(entry.target_value),
        actual_value: toNumber(entry.actual_value),
        achievement_pct: toNumber(entry.achievement_pct),
      }));

      const kpiItem: HcReviewKpiItem = {
        ...kpi,
        target_value: toNumber(kpi.target_value),
        actual_value: toNumber(kpi.actual_value),
        achievement_pct: toNumber(kpi.achievement_pct),
        programTitle: prog.title,
        programCode: prog.code,
        workstreamId: prog.workstream_id,
        workstreamName: ws?.name ?? "Workstream",
        workstreamCode: ws?.code ?? null,
        monthlyEntries,
      };

      const { targetValue, actualValue } = resolveKpiValuesForMonth(
        kpiItem,
        referenceMonth
      );

      const evaluation = evaluateKpiForMonth({
        trackingFrequency: kpiItem.tracking_frequency,
        month: referenceMonth,
        targetValue,
        actualValue,
        thresholds,
      });

      evaluatedStatuses.push(evaluation.status);

      const wsList = kpiStatusesByWorkstream.get(prog.workstream_id) ?? [];
      wsList.push(evaluation.status);
      kpiStatusesByWorkstream.set(prog.workstream_id, wsList);

      if (evaluation.status === "at_risk" || evaluation.status === "critical") {
        riskKpis.push({
          kpiId: kpiItem.id,
          kpiName: kpiItem.name,
          unit: kpiItem.unit,
          trackingFrequency: kpiItem.tracking_frequency,
          programId: prog.id,
          programCode: prog.code,
          programTitle: prog.title,
          workstreamName: ws?.name ?? "Workstream",
          targetValue,
          proRataTargetValue:
            evaluation.trackingFrequency === "annual"
              ? evaluation.proRataTargetValue
              : null,
          actualValue,
          achievementPct: evaluation.achievementPct,
          annualAchievementPct:
            evaluation.trackingFrequency === "annual"
              ? evaluation.annualAchievementPct
              : null,
          status: evaluation.status,
        });

        const current = riskProgramCounts.get(prog.id) ?? {
          atRisk: 0,
          critical: 0,
        };
        if (evaluation.status === "critical") current.critical += 1;
        else current.atRisk += 1;
        riskProgramCounts.set(prog.id, current);
      }
    }

    for (const act of prog.hc_activities ?? []) {
      for (const upd of act.hc_activity_updates ?? []) {
        if (upd.validation_status === "pending") {
          pendingValidationsCount += 1;
        }
      }
      if (act.status !== "completed") {
        allNonCompletedActivities.push(act);
      }
    }
  }

  riskKpis.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "critical" ? -1 : 1;
    }
    return a.achievementPct - b.achievementPct;
  });

  const atRiskPrograms: HcDashboardRiskProgramItem[] = Array.from(
    riskProgramCounts.entries()
  )
    .map(([programId, counts]) => {
      const prog = programMap.get(programId)!;
      const ws = workstreamMap.get(prog.workstream_id);
      return {
        programId,
        programCode: prog.code,
        programTitle: prog.title,
        workstreamName: ws?.name ?? "Workstream",
        progressPct: toNumber(prog.progress_pct),
        atRiskKpiCount: counts.atRisk,
        criticalKpiCount: counts.critical,
        worstStatus: (counts.critical > 0 ? "critical" : "at_risk") as
          | "at_risk"
          | "critical",
      };
    })
    .sort((a, b) => {
      if (a.worstStatus !== b.worstStatus) {
        return a.worstStatus === "critical" ? -1 : 1;
      }
      return (
        b.criticalKpiCount +
        b.atRiskKpiCount -
        (a.criticalKpiCount + a.atRiskKpiCount)
      );
    });

  // Program & Budget summaries
  const totalPrograms = rawPrograms.length;
  const approvedLockedPrograms = rawPrograms.filter(
    (p) => p.approval_status === "approved_locked"
  ).length;
  const avgProgramProgressPct =
    totalPrograms > 0
      ? round2(
          rawPrograms.reduce((sum, p) => sum + toNumber(p.progress_pct), 0) /
            totalPrograms
        )
      : 0;

  const budgetPlanTotal = round2(
    rawPrograms.reduce((sum, p) => sum + toNumber(p.budget_plan_total), 0)
  );
  const budgetActualTotal = round2(
    rawPrograms.reduce((sum, p) => sum + toNumber(p.budget_actual_total), 0)
  );
  const budgetAbsorptionPct =
    budgetPlanTotal > 0
      ? round2((budgetActualTotal / budgetPlanTotal) * 100)
      : budgetActualTotal > 0
        ? 100
        : 0;

  // Corrective actions counts
  const todayIso = new Date().toISOString().slice(0, 10);
  const openActions = rawActions.filter((a) => a.status !== "closed");
  const escalatedActionsCount = openActions.filter(
    (a) => a.status === "escalated" || a.escalated_to_hc_head
  ).length;
  const overdueActionsCount = openActions.filter((a) =>
    isCorrectiveActionOverdue(a.deadline, a.status, todayIso)
  ).length;

  const programsByWorkstream = new Map<
    string,
    RawDashboardProgramWithChildren[]
  >();
  for (const prog of rawPrograms) {
    const list = programsByWorkstream.get(prog.workstream_id) ?? [];
    list.push(prog);
    programsByWorkstream.set(prog.workstream_id, list);
  }

  // Workstream breakdown
  const workstreamBreakdown: HcDashboardWorkstreamRow[] = rawWorkstreams.map(
    (ws) => {
      const obj = ws.objective_id ? objectiveMap.get(ws.objective_id) : null;
      const wsPrograms = programsByWorkstream.get(ws.id) ?? [];
      const wsPlan = round2(
        wsPrograms.reduce((sum, p) => sum + toNumber(p.budget_plan_total), 0)
      );
      const wsActual = round2(
        wsPrograms.reduce((sum, p) => sum + toNumber(p.budget_actual_total), 0)
      );
      const wsProgress =
        wsPrograms.length > 0
          ? round2(
              wsPrograms.reduce((sum, p) => sum + toNumber(p.progress_pct), 0) /
                wsPrograms.length
            )
          : 0;
      const wsAbsorption =
        wsPlan > 0
          ? round2((wsActual / wsPlan) * 100)
          : wsActual > 0
            ? 100
            : 0;

      const wsKpiSummary = summarizeKpiStatuses(
        kpiStatusesByWorkstream.get(ws.id) ?? []
      );

      return {
        id: ws.id,
        code: ws.code,
        name: ws.name,
        objectiveCode: obj?.code ?? null,
        objectiveTitle: obj?.title ?? null,
        programCount: wsPrograms.length,
        avgProgressPct: wsProgress,
        budgetPlanTotal: wsPlan,
        budgetActualTotal: wsActual,
        budgetAbsorptionPct: wsAbsorption,
        kpiOnTrack: wsKpiSummary.onTrack,
        kpiAtRisk: wsKpiSummary.atRisk,
        kpiCritical: wsKpiSummary.critical,
      };
    }
  );

  // Upcoming / overdue activities (not completed)
  const todayMidnight = new Date(`${todayIso}T00:00:00Z`).getTime();
  const nonCompletedActivities: HcDashboardUpcomingActivity[] =
    allNonCompletedActivities
      .map((act) => {
        const prog = programMap.get(act.program_id);
        const ws = prog ? workstreamMap.get(prog.workstream_id) : null;
        const dueMidnight = new Date(`${act.due_date}T00:00:00Z`).getTime();
        const daysUntilDue = Number.isFinite(dueMidnight)
          ? Math.round((dueMidnight - todayMidnight) / (1000 * 60 * 60 * 24))
          : 999;
        return {
          id: act.id,
          title: act.title,
          programId: act.program_id,
          programCode: prog?.code ?? null,
          programTitle: prog?.title ?? "Program HC",
          workstreamName: ws?.name ?? "Workstream",
          picName: act.pic_profile_id
            ? (profileNameMap.get(act.pic_profile_id) ?? null)
            : null,
          dueDate: act.due_date,
          progressPct: toNumber(act.progress_pct),
          status: act.status,
          daysUntilDue,
          isOverdue: daysUntilDue < 0,
        };
      })
      .sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  const within14Days = nonCompletedActivities.filter(
    (a) => a.daysUntilDue <= 14
  );
  const upcomingActivities =
    within14Days.length > 0
      ? within14Days.slice(0, 12)
      : nonCompletedActivities.slice(0, 8);

  return {
    planningYears,
    activeYear,
    referenceMonth,
    summary: {
      totalPrograms,
      approvedLockedPrograms,
      avgProgramProgressPct,
      kpiSummary: summarizeKpiStatuses(evaluatedStatuses),
      budgetPlanTotal,
      budgetActualTotal,
      budgetAbsorptionPct,
      isOverBudget: budgetActualTotal > budgetPlanTotal,
      pendingValidationsCount,
      openCorrectiveActionsCount: openActions.length,
      escalatedActionsCount,
      overdueActionsCount,
    },
    workstreamBreakdown,
    atRiskAndCriticalKpis: riskKpis,
    atRiskPrograms,
    upcomingActivities,
  };
}
