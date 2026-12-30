import type {
  HcCorrectiveActionStatus,
  HcCorrectiveActionType,
  HcCorrectiveTriggerStatus,
  HcKpiFrequency,
  HcPerformanceStatus,
} from "@/types/database";

export interface KpiThresholds {
  /** Minimum achievement percentage (inclusive) to be classified as `on_track`. Default: 100. */
  onTrackMinPct: number;
  /** Minimum achievement percentage (inclusive) to be classified as `at_risk`. Below this is `critical`. Default: 70. */
  atRiskMinPct: number;
}

export const DEFAULT_KPI_THRESHOLDS: Readonly<KpiThresholds> = {
  onTrackMinPct: 100,
  atRiskMinPct: 70,
};

export interface MonthlyKpiEvaluationInput {
  /** Month index 1..12 */
  month: number;
  /** Monthly target value for the selected month */
  targetValue: number;
  /** Monthly actual value for the selected month */
  actualValue: number;
  thresholds?: Partial<KpiThresholds>;
}

export interface MonthlyKpiEvaluationResult {
  trackingFrequency: "monthly";
  month: number;
  targetValue: number;
  actualValue: number;
  achievementPct: number;
  deviationValue: number;
  deviationPct: number;
  status: HcPerformanceStatus;
}

export interface AnnualKpiEvaluationInput {
  /** Review month 1..12 used to calculate YTD pro-rata target */
  month: number;
  /** Full-year annual target value */
  annualTargetValue: number;
  /** Cumulative YTD actual value as of `month` */
  ytdActualValue: number;
  thresholds?: Partial<KpiThresholds>;
}

export interface AnnualKpiEvaluationResult {
  trackingFrequency: "annual";
  month: number;
  annualTargetValue: number;
  /** Pro-rata target = annualTargetValue * (month / 12) */
  proRataTargetValue: number;
  ytdActualValue: number;
  /** Achievement % against YTD pro-rata target (used for status classification) */
  proRataAchievementPct: number;
  /** Achievement % against full-year annual target */
  annualAchievementPct: number;
  /** Primary achievement % used for classification (= proRataAchievementPct) */
  achievementPct: number;
  /** Deviation against YTD pro-rata target (ytdActualValue - proRataTargetValue) */
  proRataDeviationValue: number;
  /** Deviation % against YTD pro-rata target (proRataAchievementPct - 100) */
  deviationPct: number;
  /** Remaining gap to reach full-year annual target (clamped >= 0) */
  annualRemainingValue: number;
  status: HcPerformanceStatus;
}

export type KpiEvaluationResult =
  | MonthlyKpiEvaluationResult
  | AnnualKpiEvaluationResult;

export interface EvaluateKpiForMonthInput {
  trackingFrequency: HcKpiFrequency;
  month: number;
  /**
   * For `monthly`: target value for that month.
   * For `annual`: full-year target value.
   */
  targetValue: number;
  /**
   * For `monthly`: actual value for that month.
   * For `annual`: cumulative YTD actual value as of `month`.
   */
  actualValue: number;
  thresholds?: Partial<KpiThresholds>;
}

export interface KpiStatusSummary {
  total: number;
  onTrack: number;
  atRisk: number;
  critical: number;
}

export const PERFORMANCE_STATUS_LABELS: Record<HcPerformanceStatus, string> = {
  on_track: "On Track",
  at_risk: "At Risk",
  critical: "Critical",
};

export const PERFORMANCE_STATUS_CLASSES: Record<HcPerformanceStatus, string> = {
  on_track: "bg-brand-soft text-brand-text border border-brand-muted",
  at_risk:
    "bg-warning-soft text-warning-foreground border border-warning-border/40",
  critical: "bg-danger-soft text-danger-title border border-danger-border",
};

export const CORRECTIVE_ACTION_TYPE_LABELS: Record<
  HcCorrectiveActionType,
  string
> = {
  recovery: "Recovery Action",
  escalation: "Escalation to HC Head",
};

export const CORRECTIVE_ACTION_TYPE_CLASSES: Record<
  HcCorrectiveActionType,
  string
> = {
  recovery:
    "bg-warning-soft text-warning-foreground border border-warning-border/40",
  escalation: "bg-danger-soft text-danger-title border border-danger-border",
};

export const CORRECTIVE_TRIGGER_STATUS_LABELS: Record<
  HcCorrectiveTriggerStatus,
  string
> = {
  at_risk: "At Risk",
  critical: "Critical",
};

export const CORRECTIVE_ACTION_STATUS_LABELS: Record<
  HcCorrectiveActionStatus,
  string
> = {
  open: "Terbuka",
  in_progress: "Sedang Dikerjakan",
  resolved_pending_check: "Menunggu Verifikasi",
  escalated: "Dieskalasi ke HC Head",
  closed: "Ditutup (Selesai)",
};

export const CORRECTIVE_ACTION_STATUS_CLASSES: Record<
  HcCorrectiveActionStatus,
  string
> = {
  open: "bg-secondary text-secondary-foreground border border-border",
  in_progress: "bg-sky-50 text-sky-800 border border-sky-200",
  resolved_pending_check:
    "bg-amber-50 text-amber-800 border border-amber-200",
  escalated: "bg-danger-soft text-danger-title border border-danger-border",
  closed: "bg-brand-soft text-brand-text border border-brand-muted",
};

const MAX_ACHIEVEMENT_PCT = 999.99;

export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function clampMonth(month: number): number {
  if (!Number.isFinite(month)) return 1;
  return Math.min(12, Math.max(1, Math.trunc(month)));
}

export function normalizeKpiThresholds(
  thresholds?: Partial<KpiThresholds>
): KpiThresholds {
  const rawOnTrack = Number(thresholds?.onTrackMinPct);
  const onTrackMinPct =
    Number.isFinite(rawOnTrack) && rawOnTrack > 0 && rawOnTrack <= 100
      ? round2(rawOnTrack)
      : DEFAULT_KPI_THRESHOLDS.onTrackMinPct;

  const rawAtRisk = Number(thresholds?.atRiskMinPct);
  const atRiskMinPct =
    Number.isFinite(rawAtRisk) && rawAtRisk >= 0 && rawAtRisk < onTrackMinPct
      ? round2(rawAtRisk)
      : Math.min(DEFAULT_KPI_THRESHOLDS.atRiskMinPct, round2(onTrackMinPct - 0.01));

  return {
    onTrackMinPct,
    atRiskMinPct: Math.max(0, atRiskMinPct),
  };
}

/**
 * Calculates achievement percentage `actual / target * 100` rounded to 2 decimals.
 * - If `targetValue <= 0`: returns `100` when `actualValue >= 0` (no target deficit), else `0`.
 * - Clamps result to `[0, 999.99]` to stay within `numeric(6,2)` database precision.
 */
export function calculateAchievementPct(
  actualValue: number,
  targetValue: number
): number {
  const actual = Number.isFinite(actualValue) ? actualValue : 0;
  const target = Number.isFinite(targetValue) ? targetValue : 0;

  if (target <= 0) {
    return actual >= 0 ? 100 : 0;
  }

  if (actual <= 0) {
    return 0;
  }

  const pct = round2((actual / target) * 100);
  return Math.min(MAX_ACHIEVEMENT_PCT, Math.max(0, pct));
}

/**
 * Classifies KPI achievement percentage into `on_track`, `at_risk`, or `critical`
 * using thresholds configured in `hc_planning_years`.
 */
export function classifyKpiStatus(
  achievementPct: number,
  thresholds?: Partial<KpiThresholds>
): HcPerformanceStatus {
  const { onTrackMinPct, atRiskMinPct } = normalizeKpiThresholds(thresholds);
  const pct = Number.isFinite(achievementPct) ? achievementPct : 0;

  if (pct >= onTrackMinPct) {
    return "on_track";
  }
  if (pct >= atRiskMinPct) {
    return "at_risk";
  }
  return "critical";
}

/**
 * Evaluates a `monthly` KPI for a single month (1..12).
 */
export function evaluateMonthlyKpi(
  input: MonthlyKpiEvaluationInput
): MonthlyKpiEvaluationResult {
  const month = clampMonth(input.month);
  const targetValue = Number.isFinite(input.targetValue)
    ? round2(input.targetValue)
    : 0;
  const actualValue = Number.isFinite(input.actualValue)
    ? round2(input.actualValue)
    : 0;

  const achievementPct = calculateAchievementPct(actualValue, targetValue);
  const deviationValue = round2(actualValue - targetValue);
  const deviationPct = round2(achievementPct - 100);
  const status = classifyKpiStatus(achievementPct, input.thresholds);

  return {
    trackingFrequency: "monthly",
    month,
    targetValue,
    actualValue,
    achievementPct,
    deviationValue,
    deviationPct,
    status,
  };
}

/**
 * Evaluates an `annual` KPI as of `month` (1..12) using YTD pro-rata target
 * (`annualTargetValue * month / 12`) for status classification, while also
 * returning achievement % against the full-year annual target.
 */
export function evaluateAnnualKpi(
  input: AnnualKpiEvaluationInput
): AnnualKpiEvaluationResult {
  const month = clampMonth(input.month);
  const annualTargetValue = Number.isFinite(input.annualTargetValue)
    ? round2(input.annualTargetValue)
    : 0;
  const ytdActualValue = Number.isFinite(input.ytdActualValue)
    ? round2(input.ytdActualValue)
    : 0;

  const proRataTargetValue = round2((annualTargetValue * month) / 12);
  const proRataAchievementPct = calculateAchievementPct(
    ytdActualValue,
    proRataTargetValue
  );
  const annualAchievementPct = calculateAchievementPct(
    ytdActualValue,
    annualTargetValue
  );
  const proRataDeviationValue = round2(ytdActualValue - proRataTargetValue);
  const deviationPct = round2(proRataAchievementPct - 100);
  const annualRemainingValue = round2(
    Math.max(0, annualTargetValue - ytdActualValue)
  );
  const status = classifyKpiStatus(proRataAchievementPct, input.thresholds);

  return {
    trackingFrequency: "annual",
    month,
    annualTargetValue,
    proRataTargetValue,
    ytdActualValue,
    proRataAchievementPct,
    annualAchievementPct,
    achievementPct: proRataAchievementPct,
    proRataDeviationValue,
    deviationPct,
    annualRemainingValue,
    status,
  };
}

/**
 * Unified evaluator dispatching to `evaluateMonthlyKpi` or `evaluateAnnualKpi`.
 */
export function evaluateKpiForMonth(
  input: EvaluateKpiForMonthInput
): KpiEvaluationResult {
  if (input.trackingFrequency === "annual") {
    return evaluateAnnualKpi({
      month: input.month,
      annualTargetValue: input.targetValue,
      ytdActualValue: input.actualValue,
      thresholds: input.thresholds,
    });
  }

  return evaluateMonthlyKpi({
    month: input.month,
    targetValue: input.targetValue,
    actualValue: input.actualValue,
    thresholds: input.thresholds,
  });
}

/**
 * Derives overall monthly review status from all KPI statuses:
 * any `critical` -> `critical`; else any `at_risk` -> `at_risk`; else `on_track`.
 */
export function deriveOverallReviewStatus(
  statuses: readonly HcPerformanceStatus[]
): HcPerformanceStatus {
  if (statuses.includes("critical")) return "critical";
  if (statuses.includes("at_risk")) return "at_risk";
  return "on_track";
}

export function summarizeKpiStatuses(
  statuses: readonly HcPerformanceStatus[]
): KpiStatusSummary {
  let onTrack = 0;
  let atRisk = 0;
  let critical = 0;

  for (const status of statuses) {
    if (status === "on_track") onTrack += 1;
    else if (status === "at_risk") atRisk += 1;
    else if (status === "critical") critical += 1;
  }

  return {
    total: statuses.length,
    onTrack,
    atRisk,
    critical,
  };
}

/**
 * Checks whether a corrective action has passed its deadline while still open.
 * Compares YYYY-MM-DD strings lexicographically in local date terms.
 */
export function isCorrectiveActionOverdue(
  deadline: string,
  status: HcCorrectiveActionStatus,
  referenceDateIso?: string
): boolean {
  if (status === "closed") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return false;

  const today =
    referenceDateIso && /^\d{4}-\d{2}-\d{2}$/.test(referenceDateIso)
      ? referenceDateIso
      : new Date().toISOString().slice(0, 10);

  return deadline < today;
}

/**
 * Maps a quarter (1..4) to its constituent months (1..12).
 */
export function getQuarterMonths(quarter: number): [number, number, number] {
  const q = Math.min(4, Math.max(1, Math.trunc(quarter)));
  const start = (q - 1) * 3 + 1;
  return [start, start + 1, start + 2];
}

export function getQuarterFromMonth(month: number): 1 | 2 | 3 | 4 {
  const m = clampMonth(month);
  return (Math.floor((m - 1) / 3) + 1) as 1 | 2 | 3 | 4;
}