import type { JobDescriptionRow } from "@/types/database";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
} from "@/lib/org-chart/types";

export type ExportFormat = "pdf" | "docx" | "xlsx";
export type ExportDocumentType = "so" | "jd" | "bundle";
export type ExportRankdir = "TB" | "LR";

export interface ExportBranding {
  companyName: string;
  address: string;
  logoPath: string | null;
  primaryColor: string;
  primaryDarkColor: string;
  primarySoftColor: string;
  secondaryColor: string;
  accentColor: string;
  preparedBy: string | null;
  reviewedBy: string | null;
  approvedBy: string | null;
}

export interface ExportPositionDetail {
  positionId: string;
  positionName: string;
  departmentId: string;
  departmentName: string;
  parentPositionId: string | null;
  parentPositionName: string | null;
  level: number | null;
  sortOrder: number;
  holderNames: string[];
  isVacant: boolean;
  activeJd: JobDescriptionRow | null;
}

export interface ExportSnapshot {
  exportedAt: Date;
  exportedByName: string;
  branding: ExportBranding;
  departments: OrgChartDepartmentItem[];
  orgPositions: OrgChartPositionItem[];
  positions: ExportPositionDetail[];
  /** Filtered list of positions with active JDs to include in JD or Bundle export */
  selectedJds: ExportPositionDetail[];
}

export interface ExportRenderOptions {
  type: ExportDocumentType;
  format: ExportFormat;
  positionId?: string;
  showHolders: boolean;
  includeSignatures: boolean;
  rankdir: ExportRankdir;
}

export interface RenderedChartImage {
  pngBuffer: Buffer;
  svg: string;
  width: number;
  height: number;
  title?: string;
}

export interface SignatureColumn {
  label: string;
  name: string | null;
}
