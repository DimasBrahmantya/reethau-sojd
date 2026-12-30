import type {
  HcKpiFrequency,
  HcObjectivePriority,
  HcPlanningYearStatus,
  HcProgramApprovalStatus,
} from "@/types/database";

export const MONTH_SHORT_LABELS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

export const MONTH_FULL_LABELS_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

export const PLANNING_YEAR_STATUS_LABELS: Record<HcPlanningYearStatus, string> =
  {
    draft: "Draft",
    in_review: "Dalam Review",
    locked: "Terkunci (Baseline)",
    closed: "Ditutup",
  };

export const PLANNING_YEAR_STATUS_CLASSES: Record<
  HcPlanningYearStatus,
  string
> = {
  draft: "bg-secondary text-secondary-foreground border border-border",
  in_review:
    "bg-warning-soft text-warning-foreground border border-warning-border/40",
  locked: "bg-brand-soft text-brand-text border border-brand-muted",
  closed: "bg-slate-200 text-slate-700 border border-slate-300",
};

export const OBJECTIVE_PRIORITY_LABELS: Record<HcObjectivePriority, string> = {
  high: "Tinggi",
  medium: "Sedang",
  low: "Rendah",
};

export const OBJECTIVE_PRIORITY_CLASSES: Record<HcObjectivePriority, string> = {
  high: "bg-danger-soft text-danger-title border border-danger-border",
  medium:
    "bg-warning-soft text-warning-foreground border border-warning-border/40",
  low: "bg-secondary text-secondary-foreground border border-border",
};

export const PROGRAM_APPROVAL_STATUS_LABELS: Record<
  HcProgramApprovalStatus,
  string
> = {
  draft: "Draft",
  submitted: "Menunggu Review",
  revision_required: "Perlu Revisi",
  approved_locked: "Disetujui & Terkunci",
};

export const PROGRAM_APPROVAL_STATUS_CLASSES: Record<
  HcProgramApprovalStatus,
  string
> = {
  draft: "bg-secondary text-secondary-foreground border border-border",
  submitted: "bg-sky-50 text-sky-800 border border-sky-200",
  revision_required:
    "bg-warning-soft text-warning-foreground border border-warning-border/40",
  approved_locked: "bg-brand-soft text-brand-text border border-brand-muted",
};

export const KPI_FREQUENCY_LABELS: Record<HcKpiFrequency, string> = {
  monthly: "Bulanan",
  annual: "Tahunan",
};

/**
 * Returns true if the planning year is locked or closed (baseline immutable).
 */
export function isPlanningYearLocked(status: HcPlanningYearStatus): boolean {
  return status === "locked" || status === "closed";
}

/**
 * Returns true if a program plan is immutable (either itself approved_locked or its year is locked/closed).
 */
export function isProgramPlanLocked(
  yearStatus: HcPlanningYearStatus,
  programStatus: HcProgramApprovalStatus
): boolean {
  return isPlanningYearLocked(yearStatus) || programStatus === "approved_locked";
}

/**
 * HC Head / Superadmin can manage year metadata, objectives, workstreams, and thresholds
 * only when the planning year is not locked or closed.
 */
export function canEditPlanningYearStructure(
  yearStatus: HcPlanningYearStatus,
  isHead: boolean
): boolean {
  return isHead && !isPlanningYearLocked(yearStatus);
}

/**
 * Validators (HC Head / HC Supervisor) can edit a program, its KPIs, and its activities
 * only when the planning year is open and the program is not approved_locked.
 */
export function canEditProgramPlan(
  yearStatus: HcPlanningYearStatus,
  programStatus: HcProgramApprovalStatus,
  isValidator: boolean
): boolean {
  return isValidator && !isProgramPlanLocked(yearStatus, programStatus);
}

/**
 * Only HC Head / Superadmin can delete a program, and never if locked.
 */
export function canDeleteProgram(
  yearStatus: HcPlanningYearStatus,
  programStatus: HcProgramApprovalStatus,
  isHead: boolean
): boolean {
  return isHead && !isProgramPlanLocked(yearStatus, programStatus);
}

/**
 * Validators can submit (or resubmit) a program when it is in draft or revision_required.
 */
export function canSubmitProgram(
  yearStatus: HcPlanningYearStatus,
  programStatus: HcProgramApprovalStatus,
  isValidator: boolean
): boolean {
  if (!isValidator || isPlanningYearLocked(yearStatus)) return false;
  return programStatus === "draft" || programStatus === "revision_required";
}

/**
 * Only HC Head / Superadmin can approve or request revision on a submitted program.
 */
export function canReviewProgram(
  yearStatus: HcPlanningYearStatus,
  programStatus: HcProgramApprovalStatus,
  isHead: boolean
): boolean {
  return (
    isHead &&
    !isPlanningYearLocked(yearStatus) &&
    programStatus === "submitted"
  );
}

/**
 * When a planning year is unlocked (not locked/closed), HC Head can reopen an
 * approved_locked program back to revision_required with an audit note.
 */
export function canReopenProgram(
  yearStatus: HcPlanningYearStatus,
  programStatus: HcProgramApprovalStatus,
  isHead: boolean
): boolean {
  return (
    isHead &&
    !isPlanningYearLocked(yearStatus) &&
    programStatus === "approved_locked"
  );
}

/**
 * Determines whether the planning year is ready to be locked as the official baseline.
 */
export function canLockPlanningYear(
  yearStatus: HcPlanningYearStatus,
  programStatuses: readonly HcProgramApprovalStatus[],
  isHead: boolean
): { allowed: boolean; reason?: string } {
  if (!isHead) {
    return {
      allowed: false,
      reason: "Hanya HC Head atau Superadmin yang dapat mengunci Annual Work Plan.",
    };
  }
  if (yearStatus === "locked") {
    return {
      allowed: false,
      reason: "Tahun perencanaan ini sudah terkunci.",
    };
  }
  if (yearStatus === "closed") {
    return {
      allowed: false,
      reason: "Tahun perencanaan yang sudah ditutup tidak dapat dikunci ulang.",
    };
  }
  if (programStatuses.length === 0) {
    return {
      allowed: false,
      reason: "Tambahkan minimal 1 program yang disetujui sebelum mengunci Annual Work Plan.",
    };
  }

  const unapprovedCount = programStatuses.filter(
    (status) => status !== "approved_locked"
  ).length;
  if (unapprovedCount > 0) {
    return {
      allowed: false,
      reason: `Masih ada ${unapprovedCount} program yang belum berstatus Disetujui & Terkunci.`,
    };
  }

  return { allowed: true };
}

/**
 * Only HC Head / Superadmin can unlock a locked planning year (with mandatory audit reason).
 */
export function canUnlockPlanningYear(
  yearStatus: HcPlanningYearStatus,
  isHead: boolean
): boolean {
  return isHead && yearStatus === "locked";
}

export function formatIdr(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "Rp 0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatNumberId(value: number | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return "0";
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(num);
}

export function sumActivityBudgets(
  activities: ReadonlyArray<{ budget_plan: number }>
): number {
  return activities.reduce((acc, item) => acc + Number(item.budget_plan || 0), 0);
}
