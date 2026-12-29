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
  documentCodePrefix: string;
  soVersion: string | null;
  soEffectiveDate: string | null;
  standardHseClause: string | null;
}

export interface ExportRevisionEntry {
  versionNumber: number;
  status: "draft" | "active" | "archived";
  effectiveDate: string | null;
  updatedAt: string;
  updatedByName: string | null;
  changeSummary: string | null;
}

export interface ExportDepartmentSummary {
  departmentId: string;
  departmentCode: string | null;
  departmentName: string;
  totalPositions: number;
  filledPositions: number;
  vacantPositions: number;
  totalHolders: number;
}

export interface ExportHeadcountSummary {
  totalDepartments: number;
  totalPositions: number;
  filledPositions: number;
  vacantPositions: number;
  totalHolders: number;
  byDepartment: ExportDepartmentSummary[];
}

export interface ExportPositionDetail {
  positionId: string;
  positionCode: string | null;
  positionName: string;
  departmentId: string;
  departmentCode: string | null;
  departmentName: string;
  parentPositionId: string | null;
  parentPositionName: string | null;
  functionalParentId: string | null;
  functionalParentName: string | null;
  grade: string | null;
  workLocation: string | null;
  nodeType: "structural" | "assistant";
  level: number | null;
  computedDepth: number;
  sortOrder: number;
  holderNames: string[];
  isVacant: boolean;
  directReports: string[];
  directReportCount: number;
  totalSubordinateCount: number;
  activeJd: JobDescriptionRow | null;
  revisionHistory: ExportRevisionEntry[];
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
  headcountSummary: ExportHeadcountSummary;
}

export interface ExportRenderOptions {
  type: ExportDocumentType;
  format: ExportFormat;
  positionId?: string;
  showHolders: boolean;
  includeSignatures: boolean;
  includeMercerIpe?: boolean;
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
