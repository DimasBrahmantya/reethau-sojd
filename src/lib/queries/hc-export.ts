import "server-only";

import type { HcExportSnapshot } from "@/lib/export/hc-types";
import { getCompanySettings } from "@/lib/queries/export";
import { getHcPlanningWorkspaceData } from "@/lib/queries/hc-planning";
import { getHcReviewsWorkspaceData } from "@/lib/queries/hc-reviews";

export class HcExportNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HcExportNotFoundError";
  }
}

export async function getHcExportSnapshot(params: {
  planningYearId: string;
  exportedByName: string;
}): Promise<HcExportSnapshot> {
  const [branding, planningData, reviewsData] = await Promise.all([
    getCompanySettings(),
    getHcPlanningWorkspaceData(params.planningYearId),
    getHcReviewsWorkspaceData(params.planningYearId),
  ]);

  if (
    !planningData.activeYear ||
    planningData.activeYear.id !== params.planningYearId
  ) {
    throw new HcExportNotFoundError(
      "Tahun perencanaan HC tidak ditemukan atau Anda tidak memiliki akses."
    );
  }

  return {
    exportedAt: new Date(),
    exportedByName: params.exportedByName,
    branding,
    planningYear: planningData.activeYear,
    objectives: planningData.objectives,
    workstreams: planningData.workstreams,
    programs: planningData.programs,
    reviewPrograms: reviewsData.programs,
    kpis: reviewsData.kpis,
    monthlyReviews: reviewsData.monthlyReviews,
    quarterlyReviews: reviewsData.quarterlyReviews,
    correctiveActions: reviewsData.correctiveActions,
  };
}
