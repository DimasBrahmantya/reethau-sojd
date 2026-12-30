import {
  deriveOverallReviewStatus,
  evaluateKpiForMonth,
  round2,
  summarizeKpiStatuses,
  type KpiStatusSummary,
  type KpiThresholds,
} from "@/lib/hc/kpi-status";
import type { HcProgramDetailed } from "@/lib/queries/hc-planning";
import type { HcReviewKpiItem } from "@/lib/queries/hc-reviews";
import type { HcKpiFrequency, HcPerformanceStatus } from "@/types/database";

export interface EvaluatedHcKpiRow {
  kpiId: string;
  programId: string;
  programCode: string | null;
  programTitle: string;
  workstreamName: string;
  workstreamCode: string | null;
  kpiName: string;
  trackingFrequency: HcKpiFrequency;
  unit: string;
  targetValue: number;
  proRataTargetValue: number | null;
  actualValue: number;
  achievementPct: number;
  annualAchievementPct: number | null;
  deviationValue: number;
  status: HcPerformanceStatus;
}

export interface EvaluatedHcPeriodSummary {
  month: number;
  rows: EvaluatedHcKpiRow[];
  summary: KpiStatusSummary;
  overallStatus: HcPerformanceStatus;
}

export interface HcWorkPlanTotals {
  totalPrograms: number;
  approvedLockedPrograms: number;
  totalKpis: number;
  totalActivities: number;
  totalBudgetPlan: number;
  totalBudgetActual: number;
  budgetAbsorptionPct: number;
  avgProgressPct: number;
}

export function resolveKpiValuesForMonth(
  kpi: HcReviewKpiItem,
  month: number
): { targetValue: number; actualValue: number } {
  if (kpi.tracking_frequency === "monthly") {
    const entry = kpi.monthlyEntries.find((e) => e.month === month);
    return {
      targetValue: entry ? Number(entry.target_value) : Number(kpi.target_value),
      actualValue: entry ? Number(entry.actual_value) : 0,
    };
  }

  const exactEntry = kpi.monthlyEntries.find((e) => e.month === month);
  if (exactEntry) {
    return {
      targetValue: Number(kpi.target_value),
      actualValue: Number(exactEntry.actual_value),
    };
  }

  const priorEntries = kpi.monthlyEntries
    .filter((e) => e.month <= month)
    .sort((a, b) => b.month - a.month);

  if (priorEntries.length > 0) {
    return {
      targetValue: Number(kpi.target_value),
      actualValue: Number(priorEntries[0].actual_value),
    };
  }

  return {
    targetValue: Number(kpi.target_value),
    actualValue: Number(kpi.actual_value),
  };
}

export function evaluateSnapshotKpisForMonth(
  kpis: readonly HcReviewKpiItem[],
  month: number,
  thresholds: KpiThresholds
): EvaluatedHcPeriodSummary {
  const rows: EvaluatedHcKpiRow[] = kpis.map((kpi) => {
    const { targetValue, actualValue } = resolveKpiValuesForMonth(kpi, month);
    const evaluation = evaluateKpiForMonth({
      trackingFrequency: kpi.tracking_frequency,
      month,
      targetValue,
      actualValue,
      thresholds,
    });

    if (evaluation.trackingFrequency === "annual") {
      return {
        kpiId: kpi.id,
        programId: kpi.program_id,
        programCode: kpi.programCode,
        programTitle: kpi.programTitle,
        workstreamName: kpi.workstreamName,
        workstreamCode: kpi.workstreamCode,
        kpiName: kpi.name,
        trackingFrequency: "annual",
        unit: kpi.unit,
        targetValue: evaluation.annualTargetValue,
        proRataTargetValue: evaluation.proRataTargetValue,
        actualValue: evaluation.ytdActualValue,
        achievementPct: evaluation.proRataAchievementPct,
        annualAchievementPct: evaluation.annualAchievementPct,
        deviationValue: evaluation.proRataDeviationValue,
        status: evaluation.status,
      };
    }

    return {
      kpiId: kpi.id,
      programId: kpi.program_id,
      programCode: kpi.programCode,
      programTitle: kpi.programTitle,
      workstreamName: kpi.workstreamName,
      workstreamCode: kpi.workstreamCode,
      kpiName: kpi.name,
      trackingFrequency: "monthly",
      unit: kpi.unit,
      targetValue: evaluation.targetValue,
      proRataTargetValue: null,
      actualValue: evaluation.actualValue,
      achievementPct: evaluation.achievementPct,
      annualAchievementPct: null,
      deviationValue: evaluation.deviationValue,
      status: evaluation.status,
    };
  });

  const statuses = rows.map((r) => r.status);
  return {
    month,
    rows,
    summary: summarizeKpiStatuses(statuses),
    overallStatus: deriveOverallReviewStatus(statuses),
  };
}

export function computeWorkPlanTotals(
  programs: readonly HcProgramDetailed[]
): HcWorkPlanTotals {
  const totalPrograms = programs.length;
  const approvedLockedPrograms = programs.filter(
    (p) => p.approval_status === "approved_locked"
  ).length;
  const totalKpis = programs.reduce((sum, p) => sum + p.kpis.length, 0);
  const totalActivities = programs.reduce(
    (sum, p) => sum + p.activities.length,
    0
  );
  const totalBudgetPlan = programs.reduce(
    (sum, p) => sum + Number(p.budget_plan_total || 0),
    0
  );
  const totalBudgetActual = programs.reduce(
    (sum, p) => sum + Number(p.budget_actual_total || 0),
    0
  );
  const budgetAbsorptionPct =
    totalBudgetPlan > 0
      ? round2((totalBudgetActual / totalBudgetPlan) * 100)
      : totalBudgetActual > 0
        ? 100
        : 0;
  const avgProgressPct =
    totalPrograms > 0
      ? round2(
          programs.reduce((sum, p) => sum + Number(p.progress_pct || 0), 0) /
            totalPrograms
        )
      : 0;

  return {
    totalPrograms,
    approvedLockedPrograms,
    totalKpis,
    totalActivities,
    totalBudgetPlan,
    totalBudgetActual,
    budgetAbsorptionPct,
    avgProgressPct,
  };
}
