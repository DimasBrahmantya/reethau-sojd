export type UserRole = "admin" | "user";

export type JobDescriptionStatus = "draft" | "active" | "archived";

export type PositionNodeType = "structural" | "assistant";

export interface WorkRelationships {
  internal: string[];
  external: string[];
}

export interface PerformanceIndicatorItem {
  indicator: string;
  metric: string | null;
}

export interface Competencies {
  core: string[];
  managerial: string[];
  technical: string[];
}

export function normalizePerformanceIndicators(
  raw: Array<string | PerformanceIndicatorItem> | null | undefined
): PerformanceIndicatorItem[] {
  if (!Array.isArray(raw)) return [];
  const result: PerformanceIndicatorItem[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        result.push({ indicator: trimmed, metric: null });
      }
    } else if (item && typeof item === "object" && typeof item.indicator === "string") {
      const indicator = item.indicator.trim();
      const metric =
        typeof item.metric === "string" && item.metric.trim().length > 0
          ? item.metric.trim()
          : null;
      if (indicator.length > 0) {
        result.push({ indicator, metric });
      }
    }
  }
  return result;
}

export function normalizeCompetencies(
  raw: Partial<Competencies> | null | undefined
): Competencies | null {
  if (!raw || typeof raw !== "object") return null;
  const clean = (arr: unknown) =>
    Array.isArray(arr)
      ? arr
          .filter((x): x is string => typeof x === "string")
          .map((x) => x.trim())
          .filter((x) => x.length > 0)
      : [];
  const core = clean(raw.core);
  const managerial = clean(raw.managerial);
  const technical = clean(raw.technical);
  if (core.length === 0 && managerial.length === 0 && technical.length === 0) {
    return null;
  }
  return { core, managerial, technical };
}

export interface ProfileRow {
  id: string;
  full_name: string;
  role: UserRole;
  created_at: string;
  updated_at: string;
}

export interface DepartmentRow {
  id: string;
  code: string | null;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface PositionRow {
  id: string;
  department_id: string;
  parent_position_id: string | null;
  functional_parent_id: string | null;
  code: string | null;
  name: string;
  grade: string | null;
  work_location: string | null;
  node_type: PositionNodeType;
  level: number | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface EmployeeRow {
  id: string;
  position_id: string;
  full_name: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface JobDescriptionRow {
  id: string;
  position_id: string;
  version_number: number;
  status: JobDescriptionStatus;
  job_purpose: string;
  responsibilities: string[];
  authorities: string[];
  job_dimensions: string[] | null;
  qualifications: string[];
  competencies: Competencies | null;
  work_relationships: WorkRelationships;
  performance_indicators: Array<string | PerformanceIndicatorItem> | null;
  document_code: string | null;
  effective_date: string | null;
  next_review_date: string | null;
  change_summary: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface CompanySettingsRow {
  id: number;
  company_name: string;
  address: string | null;
  logo_path: string | null;
  primary_color: string;
  prepared_by: string | null;
  reviewed_by: string | null;
  approved_by: string | null;
  document_code_prefix: string;
  so_version: string | null;
  so_effective_date: string | null;
  standard_hse_clause: string | null;
  updated_at: string;
  updated_by: string | null;
}
