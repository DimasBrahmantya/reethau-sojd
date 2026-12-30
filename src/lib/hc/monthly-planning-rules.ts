import type { HcMonthlyPlanStatus } from "@/types/database";
import { MONTH_FULL_LABELS_ID } from "@/lib/hc/planning-rules";

export const MONTHLY_PLAN_STATUS_LABELS: Record<HcMonthlyPlanStatus, string> = {
  draft: "Draft",
  submitted: "Menunggu Review HC Head",
  revision_required: "Perlu Revisi",
  published: "Dipublikasikan (Siap Eksekusi)",
};

export const MONTHLY_PLAN_STATUS_CLASSES: Record<HcMonthlyPlanStatus, string> =
  {
    draft: "bg-secondary text-secondary-foreground border border-border",
    submitted: "bg-sky-50 text-sky-800 border border-sky-200",
    revision_required:
      "bg-warning-soft text-warning-foreground border border-warning-border/40",
    published: "bg-brand-soft text-brand-text border border-brand-muted",
  };

/**
 * Validators (HC Head / HC Supervisor) can edit a monthly plan while it is
 * `draft` or `revision_required`. Once `submitted` or `published`, it is locked
 * until reviewed or reopened by HC Head.
 */
export function isMonthlyPlanEditable(
  status: HcMonthlyPlanStatus,
  isValidator: boolean
): boolean {
  return isValidator && (status === "draft" || status === "revision_required");
}

/**
 * Validates whether a monthly plan can be submitted for HC Head review.
 */
export function canSubmitMonthlyPlan(params: {
  status: HcMonthlyPlanStatus;
  isValidator: boolean;
  selectedProgramCount: number;
  activityCount: number;
  kpiBudgetConfirmed: boolean;
}): { allowed: boolean; reason?: string } {
  if (!params.isValidator) {
    return {
      allowed: false,
      reason:
        "Hanya HC Head atau HC Supervisor yang dapat mengajukan Monthly Work Plan.",
    };
  }
  if (params.status !== "draft" && params.status !== "revision_required") {
    return {
      allowed: false,
      reason:
        params.status === "published"
          ? "Monthly Work Plan ini sudah dipublikasikan."
          : "Monthly Work Plan sedang menunggu review HC Head.",
    };
  }
  if (params.selectedProgramCount <= 0) {
    return {
      allowed: false,
      reason:
        "Pilih minimal 1 Approved Annual Program beserta milestone-nya terlebih dahulu.",
    };
  }
  if (params.activityCount <= 0) {
    return {
      allowed: false,
      reason:
        "Definisikan minimal 1 aktivitas bulanan beserta PIC dan due date sebelum mengajukan.",
    };
  }
  if (!params.kpiBudgetConfirmed) {
    return {
      allowed: false,
      reason:
        "Konfirmasi kebutuhan KPI dan Budget bulanan terlebih dahulu sebelum mengajukan review.",
    };
  }
  return { allowed: true };
}

/**
 * Only HC Head / Superadmin can review (Publish or Request Revision) a submitted monthly plan.
 */
export function canReviewMonthlyPlan(
  status: HcMonthlyPlanStatus,
  isHead: boolean
): boolean {
  return isHead && status === "submitted";
}

/**
 * Only HC Head / Superadmin can reopen a published monthly plan for revision.
 */
export function canReopenMonthlyPlan(
  status: HcMonthlyPlanStatus,
  isHead: boolean
): boolean {
  return isHead && status === "published";
}

export function getMonthDateBounds(year: number, month: number): {
  startDate: string;
  endDate: string;
} {
  const safeMonth = Math.min(12, Math.max(1, Math.trunc(month)));
  const mm = String(safeMonth).padStart(2, "0");
  const lastDay = new Date(year, safeMonth, 0).getDate();
  const dd = String(lastDay).padStart(2, "0");
  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${dd}`,
  };
}

export function buildDefaultMonthlyPlanTitle(year: number, month: number): string {
  const safeMonth = Math.min(12, Math.max(1, Math.trunc(month)));
  const monthName = MONTH_FULL_LABELS_ID[safeMonth - 1] ?? `Bulan ${safeMonth}`;
  return `HC Monthly Work Plan — ${monthName} ${year}`;
}
