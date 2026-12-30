import type { ExportBranding } from "@/lib/export/types";
import type {
  HcProgramDetailed,
  HcWorkstreamWithObjective,
} from "@/lib/queries/hc-planning";
import type {
  HcCorrectiveActionDetailed,
  HcMonthlyReviewWithActor,
  HcQuarterlyReviewWithActor,
  HcReviewKpiItem,
  HcReviewProgramSummary,
} from "@/lib/queries/hc-reviews";
import type { HcObjectiveRow, HcPlanningYearRow } from "@/types/database";

export type HcExportType =
  | "annual_work_plan"
  | "monthly_review"
  | "quarterly_review";

export type HcExportFormat = "pdf" | "xlsx";

export interface HcExportOptions {
  type: HcExportType;
  format: HcExportFormat;
  planningYearId: string;
  month?: number;
  quarter?: 1 | 2 | 3 | 4;
}

export interface HcExportSnapshot {
  exportedAt: Date;
  exportedByName: string;
  branding: ExportBranding;
  planningYear: HcPlanningYearRow;
  objectives: HcObjectiveRow[];
  workstreams: HcWorkstreamWithObjective[];
  programs: HcProgramDetailed[];
  reviewPrograms: HcReviewProgramSummary[];
  kpis: HcReviewKpiItem[];
  monthlyReviews: HcMonthlyReviewWithActor[];
  quarterlyReviews: HcQuarterlyReviewWithActor[];
  correctiveActions: HcCorrectiveActionDetailed[];
}

export function buildHcExportFilename(params: {
  type: HcExportType;
  format: HcExportFormat;
  year: number;
  month?: number;
  quarter?: number;
  date: Date;
}): string {
  const y = params.date.getFullYear();
  const m = String(params.date.getMonth() + 1).padStart(2, "0");
  const d = String(params.date.getDate()).padStart(2, "0");
  const stamp = `${y}${m}${d}`;

  if (params.type === "annual_work_plan") {
    return `hc-annual-work-plan-${params.year}-reethau-${stamp}.${params.format}`;
  }

  if (params.type === "monthly_review") {
    const mm = String(params.month ?? 1).padStart(2, "0");
    return `hc-monthly-review-${params.year}-${mm}-reethau-${stamp}.${params.format}`;
  }

  const q = params.quarter ?? 1;
  return `hc-quarterly-review-${params.year}-q${q}-reethau-${stamp}.${params.format}`;
}
