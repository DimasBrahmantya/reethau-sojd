export type UserRole = "superadmin" | "admin_od" | "leader_approval" | "user";

export type ChangeRequestType = "so" | "jd";

export type ChangeRequestStatus = "pending" | "approved" | "rejected" | "cancelled";

export type JobDescriptionStatus = "draft" | "active" | "archived";

export type PositionNodeType = "structural" | "assistant";

export type DepartmentUnitType = "direktorat" | "divisi" | "departemen";

export const DEPARTMENT_UNIT_LABELS: Record<DepartmentUnitType, string> = {
  direktorat: "Direktorat",
  divisi: "Divisi",
  departemen: "Departemen",
};

export interface ResponsibilityItem {
  area?: string | null;
  description: string;
  output?: string | null;
}

export interface WorkRelationshipItem {
  party: string;
  purpose?: string | null;
}

export interface WorkRelationships {
  internal: Array<string | WorkRelationshipItem>;
  external: Array<string | WorkRelationshipItem>;
}

export interface NormalizedWorkRelationships {
  internal: WorkRelationshipItem[];
  external: WorkRelationshipItem[];
}

export interface MercerIpeProfile {
  positionClass?: string | null;
  impact?: string | null;
  communication?: string | null;
  innovation?: string | null;
  knowledge?: string | null;
  risk?: string | null;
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

export function normalizeResponsibilities(
  raw: Array<string | ResponsibilityItem> | null | undefined
): ResponsibilityItem[] {
  if (!Array.isArray(raw)) return [];
  const result: ResponsibilityItem[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        result.push({ area: null, description: trimmed, output: null });
      }
    } else if (
      item &&
      typeof item === "object" &&
      typeof item.description === "string"
    ) {
      const description = item.description.trim();
      const area =
        typeof item.area === "string" && item.area.trim().length > 0
          ? item.area.trim()
          : null;
      const output =
        typeof item.output === "string" && item.output.trim().length > 0
          ? item.output.trim()
          : null;
      if (description.length > 0) {
        result.push({ area, description, output });
      }
    }
  }
  return result;
}

export function formatResponsibilityText(item: ResponsibilityItem): string {
  const parts: string[] = [];
  if (item.area) parts.push(`[${item.area}]`);
  parts.push(item.description);
  if (item.output) parts.push(`(Output: ${item.output})`);
  return parts.join(" ");
}

export function normalizeWorkRelationshipList(
  raw: Array<string | WorkRelationshipItem> | null | undefined
): WorkRelationshipItem[] {
  if (!Array.isArray(raw)) return [];
  const result: WorkRelationshipItem[] = [];
  for (const item of raw) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0) {
        result.push({ party: trimmed, purpose: null });
      }
    } else if (
      item &&
      typeof item === "object" &&
      typeof item.party === "string"
    ) {
      const party = item.party.trim();
      const purpose =
        typeof item.purpose === "string" && item.purpose.trim().length > 0
          ? item.purpose.trim()
          : null;
      if (party.length > 0) {
        result.push({ party, purpose });
      }
    }
  }
  return result;
}

export function normalizeWorkRelationships(
  raw: Partial<WorkRelationships> | null | undefined
): NormalizedWorkRelationships {
  return {
    internal: normalizeWorkRelationshipList(raw?.internal),
    external: normalizeWorkRelationshipList(raw?.external),
  };
}

export function formatWorkRelationshipText(item: WorkRelationshipItem): string {
  return item.purpose ? `${item.party} — ${item.purpose}` : item.party;
}

export function normalizeMercerIpeProfile(
  raw: Partial<MercerIpeProfile> | null | undefined
): MercerIpeProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const clean = (val: unknown): string | null =>
    typeof val === "string" && val.trim().length > 0 ? val.trim() : null;
  const profile: MercerIpeProfile = {
    positionClass: clean(raw.positionClass),
    impact: clean(raw.impact),
    communication: clean(raw.communication),
    innovation: clean(raw.innovation),
    knowledge: clean(raw.knowledge),
    risk: clean(raw.risk),
  };
  if (
    !profile.positionClass &&
    !profile.impact &&
    !profile.communication &&
    !profile.innovation &&
    !profile.knowledge &&
    !profile.risk
  ) {
    return null;
  }
  return profile;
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
  unit_type: DepartmentUnitType;
  parent_id: string | null;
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
  employee_code: string | null;
  full_name: string;
  custom_fields?: Record<string, string> | null;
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
  responsibilities: Array<string | ResponsibilityItem>;
  authorities: string[];
  job_dimensions: string[] | null;
  key_challenges: string[] | null;
  qualifications: string[];
  competencies: Competencies | null;
  work_relationships: WorkRelationships;
  performance_indicators: Array<string | PerformanceIndicatorItem> | null;
  working_conditions: string | null;
  mercer_ipe_profile: MercerIpeProfile | null;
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

export interface ChangeRequestRow {
  id: string;
  request_type: ChangeRequestType;
  title: string;
  department_id: string | null;
  position_id: string | null;
  description: string;
  reason: string | null;
  status: ChangeRequestStatus;
  submitted_by: string;
  submitted_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================================================
// HC Planning Module Types
// ============================================================================

export type HcRole = "hc_head" | "hc_supervisor" | "hc_pic";

export type HcPlanningYearStatus = "draft" | "in_review" | "locked" | "closed";

export type HcObjectivePriority = "high" | "medium" | "low";

export type HcProgramApprovalStatus =
  | "draft"
  | "submitted"
  | "revision_required"
  | "approved_locked";

export type HcMonthlyPlanStatus =
  | "draft"
  | "submitted"
  | "revision_required"
  | "published";

export type HcKpiFrequency = "monthly" | "annual";

export type HcPerformanceStatus = "on_track" | "at_risk" | "critical";

export type HcActivityStatus =
  | "not_started"
  | "in_progress"
  | "submitted_for_validation"
  | "needs_correction"
  | "completed";

export type HcValidationStatus = "pending" | "approved" | "returned";

export type HcCorrectiveActionType = "recovery" | "escalation";

export type HcCorrectiveTriggerStatus = "at_risk" | "critical";

export type HcCorrectiveActionStatus =
  | "open"
  | "in_progress"
  | "resolved_pending_check"
  | "escalated"
  | "closed";

export interface HcMemberRow {
  id: string;
  profile_id: string;
  hc_role: HcRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export interface HcPlanningYearRow {
  id: string;
  year: number;
  title: string;
  strategy_summary: string | null;
  status: HcPlanningYearStatus;
  on_track_min_pct: number;
  at_risk_min_pct: number;
  locked_at: string | null;
  locked_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface HcObjectiveRow {
  id: string;
  planning_year_id: string;
  code: string | null;
  title: string;
  description: string | null;
  priority: HcObjectivePriority;
  sort_order: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export interface HcWorkstreamRow {
  id: string;
  planning_year_id: string;
  objective_id: string | null;
  code: string | null;
  name: string;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export interface HcProgramRow {
  id: string;
  planning_year_id: string;
  workstream_id: string;
  code: string | null;
  title: string;
  description: string | null;
  deliverables: string[];
  start_date: string;
  end_date: string;
  approval_status: HcProgramApprovalStatus;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  progress_pct: number;
  budget_plan_total: number;
  budget_actual_total: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface HcProgramKpiRow {
  id: string;
  program_id: string;
  name: string;
  tracking_frequency: HcKpiFrequency;
  unit: string;
  target_value: number;
  actual_value: number;
  achievement_pct: number;
  performance_status: HcPerformanceStatus;
  created_at: string;
  updated_at: string;
}

export interface HcKpiMonthlyEntryRow {
  id: string;
  kpi_id: string;
  month: number;
  target_value: number;
  actual_value: number;
  achievement_pct: number;
  performance_status: HcPerformanceStatus;
  notes: string | null;
  updated_at: string;
  updated_by: string | null;
}

export interface HcActivityRow {
  id: string;
  program_id: string;
  monthly_plan_id?: string | null;
  title: string;
  description: string | null;
  pic_profile_id: string | null;
  supervisor_profile_id: string | null;
  start_date: string;
  due_date: string;
  weight: number;
  budget_plan: number;
  budget_actual: number;
  progress_pct: number;
  status: HcActivityStatus;
  last_validation_note: string | null;
  validated_by: string | null;
  validated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface HcActivityUpdateRow {
  id: string;
  activity_id: string;
  submitted_by: string;
  reported_progress_pct: number;
  reported_budget_actual: number;
  progress_note: string;
  validation_status: HcValidationStatus;
  validated_by: string | null;
  validated_at: string | null;
  validation_note: string | null;
  created_at: string;
}

export interface HcActivityEvidenceRow {
  id: string;
  activity_id: string;
  activity_update_id: string | null;
  file_name: string;
  file_type: string;
  file_size: number;
  storage_path: string;
  uploaded_by: string;
  created_at: string;
}

export interface HcMonthlyPlanRow {
  id: string;
  planning_year_id: string;
  month: number;
  title: string;
  previous_month_notes: string | null;
  monthly_priorities: string[];
  kpi_budget_confirmed: boolean;
  kpi_budget_notes: string | null;
  status: HcMonthlyPlanStatus;
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  published_by: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  updated_by: string | null;
}

export interface HcMonthlyPlanProgramRow {
  id: string;
  monthly_plan_id: string;
  program_id: string;
  milestones: string[];
  budget_allocation: number;
  kpi_focus_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface HcMonthlyReviewRow {
  id: string;
  planning_year_id: string;
  month: number;
  summary: string | null;
  deviations_notes: string | null;
  overall_status: HcPerformanceStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface HcCorrectiveActionRow {
  id: string;
  planning_year_id: string;
  monthly_review_id: string | null;
  program_id: string | null;
  kpi_id: string | null;
  action_type: HcCorrectiveActionType;
  trigger_status: HcCorrectiveTriggerStatus;
  issue_description: string;
  action_plan: string;
  owner_profile_id: string;
  deadline: string;
  status: HcCorrectiveActionStatus;
  escalated_to_hc_head: boolean;
  resolution_note: string | null;
  closed_by: string | null;
  closed_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface HcQuarterlyReviewRow {
  id: string;
  planning_year_id: string;
  quarter: number;
  strategic_summary: string | null;
  priority_updates: string | null;
  next_cycle_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface HcAuditLogRow {
  id: string;
  planning_year_id: string | null;
  entity_type: string;
  entity_id: string;
  action: string;
  note: string | null;
  metadata: Record<string, unknown>;
  actor_profile_id: string;
  created_at: string;
}
