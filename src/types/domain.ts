import type {
  CompanySettingsRow,
  DepartmentRow,
  EmployeeRow,
  HcRole,
  JobDescriptionRow,
  PositionRow,
  UserRole,
} from "@/types/database";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  /** Explicit active HC role from `hc_members`, or null if non-HC. Note: superadmin implicitly has full HC access. */
  hcRole: HcRole | null;
}

export interface PositionWithRelations extends PositionRow {
  department: Pick<DepartmentRow, "id" | "code" | "name">;
  parent_position: Pick<PositionRow, "id" | "name"> | null;
  functional_parent?: Pick<PositionRow, "id" | "name"> | null;
  employees: Pick<EmployeeRow, "id" | "full_name">[];
}

export interface OrgChartNodeData {
  positionId: string;
  positionCode?: string | null;
  positionName: string;
  departmentId: string;
  departmentCode?: string | null;
  departmentName: string;
  parentPositionId: string | null;
  functionalParentId?: string | null;
  grade?: string | null;
  workLocation?: string | null;
  nodeType?: "structural" | "assistant";
  level: number | null;
  sortOrder: number;
  /** Always displays employee names, or ["Kosong"] when vacant. */
  holderNames: string[];
  isVacant: boolean;
}

export interface ExportOptions {
  format: "pdf" | "docx" | "xlsx";
  showHolders: boolean;
}

export type ActiveJobDescription = JobDescriptionRow & {
  status: "active";
};

export type BrandingConfig = Pick<
  CompanySettingsRow,
  | "company_name"
  | "address"
  | "logo_path"
  | "primary_color"
  | "prepared_by"
  | "reviewed_by"
  | "approved_by"
  | "document_code_prefix"
  | "so_version"
  | "so_effective_date"
  | "standard_hse_clause"
>;
