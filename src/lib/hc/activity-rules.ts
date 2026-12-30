import type { HcActivityStatus, HcValidationStatus } from "@/types/database";

export const ACTIVITY_STATUS_LABELS: Record<HcActivityStatus, string> = {
  not_started: "Belum Dimulai",
  in_progress: "Berjalan",
  submitted_for_validation: "Menunggu Validasi",
  needs_correction: "Perlu Koreksi",
  completed: "Selesai",
};

export const ACTIVITY_STATUS_CLASSES: Record<HcActivityStatus, string> = {
  not_started: "bg-secondary text-secondary-foreground border border-border",
  in_progress: "bg-sky-50 text-sky-800 border border-sky-200",
  submitted_for_validation:
    "bg-amber-50 text-amber-800 border border-amber-200",
  needs_correction:
    "bg-danger-soft text-danger-title border border-danger-border",
  completed: "bg-brand-soft text-brand-text border border-brand-muted",
};

export const VALIDATION_STATUS_LABELS: Record<HcValidationStatus, string> = {
  pending: "Menunggu Validasi",
  approved: "Disetujui (Valid)",
  returned: "Dikembalikan (Koreksi)",
};

export const VALIDATION_STATUS_CLASSES: Record<HcValidationStatus, string> = {
  pending: "bg-amber-50 text-amber-800 border border-amber-200",
  approved: "bg-brand-soft text-brand-text border border-brand-muted",
  returned: "bg-danger-soft text-danger-title border border-danger-border",
};

/**
 * Only the assigned PIC can submit progress updates for an activity,
 * and not while an existing submission is awaiting validation or already completed.
 */
export function canSubmitActivityProgress(params: {
  picProfileId: string | null;
  status: HcActivityStatus;
  currentUserId: string;
}): { allowed: boolean; reason?: string } {
  if (!params.picProfileId || params.picProfileId !== params.currentUserId) {
    return {
      allowed: false,
      reason:
        "Hanya PIC yang ditugaskan pada aktivitas ini yang dapat mengirim update progres.",
    };
  }

  if (params.status === "submitted_for_validation") {
    return {
      allowed: false,
      reason:
        "Update progres sebelumnya sedang menunggu validasi Supervisor / HC Head.",
    };
  }

  if (params.status === "completed") {
    return {
      allowed: false,
      reason: "Aktivitas ini sudah selesai dan tervalidasi 100%.",
    };
  }

  return { allowed: true };
}

/**
 * Only HC Head / HC Supervisor (or Superadmin) can validate pending updates.
 */
export function canValidateActivityUpdate(params: {
  validationStatus: HcValidationStatus;
  isValidator: boolean;
}): boolean {
  return params.isValidator && params.validationStatus === "pending";
}

export interface BudgetVarianceSummary {
  diff: number;
  utilizationPct: number;
  isOverBudget: boolean;
}

export function calculateBudgetVariance(
  budgetPlan: number,
  budgetActual: number
): BudgetVarianceSummary {
  const plan = Number.isFinite(budgetPlan) ? Math.max(0, budgetPlan) : 0;
  const actual = Number.isFinite(budgetActual) ? Math.max(0, budgetActual) : 0;
  const diff = actual - plan;
  const utilizationPct =
    plan > 0 ? Math.round((actual / plan) * 10000) / 100 : actual > 0 ? 100 : 0;
  return {
    diff,
    utilizationPct,
    isOverBudget: actual > plan,
  };
}

/**
 * Pure mirror of SQL `recalculate_hc_program_rollups` weighted progress calculation.
 */
export function calculateWeightedProgramProgress(
  activities: ReadonlyArray<{ progress_pct: number; weight: number }>
): number {
  let weightedSum = 0;
  let totalWeight = 0;
  for (const act of activities) {
    const w = Number(act.weight);
    const p = Number(act.progress_pct);
    if (!Number.isFinite(w) || w <= 0 || !Number.isFinite(p)) continue;
    weightedSum += p * w;
    totalWeight += w;
  }
  if (totalWeight <= 0) return 0;
  const raw = Math.round((weightedSum / totalWeight) * 100) / 100;
  return Math.min(100, Math.max(0, raw));
}