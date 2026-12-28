export type UserRole = "admin" | "user";

export type JobDescriptionStatus = "draft" | "active" | "archived";

export interface WorkRelationships {
  internal: string[];
  external: string[];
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
  name: string;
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
  qualifications: string[];
  work_relationships: WorkRelationships;
  performance_indicators: string[] | null;
  document_code: string | null;
  effective_date: string | null;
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
  updated_at: string;
  updated_by: string | null;
}
