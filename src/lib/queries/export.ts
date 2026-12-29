import "server-only";

import { createClient } from "@/lib/supabase/server";
import type {
  CompanySettingsRow,
  JobDescriptionRow,
  UserRole,
} from "@/types/database";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
} from "@/lib/org-chart/types";
import { resolveExportBranding } from "@/lib/export/template-config";
import type {
  ExportBranding,
  ExportDepartmentSummary,
  ExportDocumentType,
  ExportHeadcountSummary,
  ExportPositionDetail,
  ExportRevisionEntry,
  ExportSnapshot,
} from "@/lib/export/types";

const COMPANY_SETTINGS_SELECT =
  "id, company_name, address, logo_path, primary_color, prepared_by, reviewed_by, approved_by, document_code_prefix, so_version, so_effective_date, standard_hse_clause, updated_at, updated_by";

export async function getCompanySettings(): Promise<ExportBranding> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("company_settings")
    .select(COMPANY_SETTINGS_SELECT)
    .eq("id", 1)
    .maybeSingle();

  return resolveExportBranding((data as CompanySettingsRow | null) ?? null);
}

export interface ExportSnapshotParams {
  role: UserRole;
  exportedByName: string;
  type: ExportDocumentType;
  positionId?: string;
}

/**
 * Fetches a fresh, consistent snapshot of all export data directly from Supabase.
 * Always called at export time so exported files reflect the latest database state.
 */
export async function getExportSnapshot(
  params: ExportSnapshotParams
): Promise<ExportSnapshot> {
  const supabase = await createClient();

  const [
    settingsRes,
    departmentsRes,
    positionsRes,
    employeesRes,
    jdsRes,
    profilesRes,
  ] = await Promise.all([
    supabase
      .from("company_settings")
      .select(COMPANY_SETTINGS_SELECT)
      .eq("id", 1)
      .maybeSingle(),
    supabase
      .from("departments")
      .select("id, code, name")
      .order("name", { ascending: true }),
    supabase
      .from("positions")
      .select(
        "id, department_id, parent_position_id, functional_parent_id, code, name, grade, work_location, node_type, level, sort_order"
      )
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("employees")
      .select("position_id, full_name")
      .order("full_name", { ascending: true }),
    // Fetch active & archived JDs so Revision History table can be generated automatically
    supabase
      .from("job_descriptions")
      .select(
        "id, position_id, version_number, status, job_purpose, responsibilities, authorities, job_dimensions, key_challenges, qualifications, competencies, work_relationships, performance_indicators, working_conditions, mercer_ipe_profile, document_code, effective_date, next_review_date, change_summary, created_at, updated_at, created_by, updated_by"
      )
      .in("status", ["active", "archived"])
      .order("version_number", { ascending: false }),
    supabase.from("profiles").select("id, full_name"),
  ]);

  if (
    departmentsRes.error ||
    positionsRes.error ||
    employeesRes.error ||
    jdsRes.error
  ) {
    throw new Error(
      "Gagal mengambil data terbaru dari database untuk proses export."
    );
  }

  const branding = resolveExportBranding(
    (settingsRes.data as CompanySettingsRow | null) ?? null
  );
  const departments: OrgChartDepartmentItem[] = departmentsRes.data ?? [];
  const rawPositions = positionsRes.data ?? [];
  const rawEmployees = employeesRes.data ?? [];
  const rawJds = (jdsRes.data ?? []) as JobDescriptionRow[];

  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const posNameMap = new Map(rawPositions.map((p) => [p.id, p.name]));
  const parentMap = new Map(rawPositions.map((p) => [p.id, p.parent_position_id]));
  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );

  // Build children adjacency list for automatic Direct Reports & Span of Control
  const childrenMap = new Map<string, string[]>();
  for (const pos of rawPositions) {
    if (pos.parent_position_id) {
      const list = childrenMap.get(pos.parent_position_id) ?? [];
      list.push(pos.id);
      childrenMap.set(pos.parent_position_id, list);
    }
  }

  function computeDepth(posId: string): number {
    let depth = 1;
    let cur = parentMap.get(posId) ?? null;
    const seen = new Set<string>([posId]);
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      depth += 1;
      cur = parentMap.get(cur) ?? null;
    }
    return depth;
  }

  function countAllSubordinates(posId: string, seen = new Set<string>()): number {
    if (seen.has(posId)) return 0;
    seen.add(posId);
    const kids = childrenMap.get(posId) ?? [];
    let total = kids.length;
    for (const kid of kids) {
      total += countAllSubordinates(kid, seen);
    }
    return total;
  }

  const holdersByPos = new Map<string, string[]>();
  for (const emp of rawEmployees) {
    const list = holdersByPos.get(emp.position_id) ?? [];
    list.push(emp.full_name);
    holdersByPos.set(emp.position_id, list);
  }

  const activeJdByPos = new Map<string, JobDescriptionRow>();
  const revisionsByPos = new Map<string, ExportRevisionEntry[]>();

  for (const jd of rawJds) {
    if (jd.status === "active") {
      const existing = activeJdByPos.get(jd.position_id);
      if (!existing || jd.version_number > existing.version_number) {
        activeJdByPos.set(jd.position_id, jd);
      }
    }
    const revList = revisionsByPos.get(jd.position_id) ?? [];
    revList.push({
      versionNumber: jd.version_number,
      status: jd.status,
      effectiveDate: jd.effective_date,
      updatedAt: jd.updated_at,
      updatedByName: jd.updated_by
        ? (profileMap.get(jd.updated_by) ?? null)
        : jd.created_by
          ? (profileMap.get(jd.created_by) ?? null)
          : null,
      changeSummary: jd.change_summary ?? null,
    });
    revisionsByPos.set(jd.position_id, revList);
  }

  // Sort revision history ascending (v1 -> latest) for formal ISO revision tables
  for (const [, list] of revisionsByPos) {
    list.sort((a, b) => a.versionNumber - b.versionNumber);
  }

  const orgPositions: OrgChartPositionItem[] = rawPositions.map((pos) => {
    const holderNames = holdersByPos.get(pos.id) ?? [];
    const activeJd = activeJdByPos.get(pos.id) ?? null;
    const dept = deptMap.get(pos.department_id);
    return {
      positionId: pos.id,
      positionCode: pos.code ?? null,
      positionName: pos.name,
      departmentId: pos.department_id,
      departmentCode: dept?.code ?? null,
      departmentName: dept?.name ?? null,
      parentPositionId: pos.parent_position_id,
      functionalParentId: pos.functional_parent_id ?? null,
      functionalParentName: pos.functional_parent_id
        ? (posNameMap.get(pos.functional_parent_id) ?? null)
        : null,
      grade: pos.grade ?? null,
      workLocation: pos.work_location ?? null,
      nodeType: pos.node_type === "assistant" ? "assistant" : "structural",
      level: pos.level,
      sortOrder: pos.sort_order,
      holderNames,
      isVacant: holderNames.length === 0,
      activeJdVersion: activeJd?.version_number ?? null,
      activeJdCode: activeJd?.document_code ?? null,
      draftJdVersion: null,
    };
  });

  const positions: ExportPositionDetail[] = rawPositions.map((pos) => {
    const holderNames = holdersByPos.get(pos.id) ?? [];
    const dept = deptMap.get(pos.department_id);
    const directChildIds = childrenMap.get(pos.id) ?? [];
    const directReports = directChildIds
      .map((cid) => posNameMap.get(cid))
      .filter((n): n is string => Boolean(n));

    return {
      positionId: pos.id,
      positionCode: pos.code ?? null,
      positionName: pos.name,
      departmentId: pos.department_id,
      departmentCode: dept?.code ?? null,
      departmentName: dept?.name ?? "-",
      parentPositionId: pos.parent_position_id,
      parentPositionName: pos.parent_position_id
        ? (posNameMap.get(pos.parent_position_id) ?? null)
        : null,
      functionalParentId: pos.functional_parent_id ?? null,
      functionalParentName: pos.functional_parent_id
        ? (posNameMap.get(pos.functional_parent_id) ?? null)
        : null,
      grade: pos.grade ?? null,
      workLocation: pos.work_location ?? null,
      nodeType: pos.node_type === "assistant" ? "assistant" : "structural",
      level: pos.level,
      computedDepth: computeDepth(pos.id),
      sortOrder: pos.sort_order,
      holderNames,
      isVacant: holderNames.length === 0,
      directReports,
      directReportCount: directReports.length,
      totalSubordinateCount: countAllSubordinates(pos.id),
      activeJd: activeJdByPos.get(pos.id) ?? null,
      revisionHistory: revisionsByPos.get(pos.id) ?? [],
    };
  });

  // Compute automatic headcount summary
  const byDeptMap = new Map<string, ExportDepartmentSummary>();
  for (const dept of departments) {
    byDeptMap.set(dept.id, {
      departmentId: dept.id,
      departmentCode: dept.code ?? null,
      departmentName: dept.name,
      totalPositions: 0,
      filledPositions: 0,
      vacantPositions: 0,
      totalHolders: 0,
    });
  }
  let filledPositions = 0;
  let vacantPositions = 0;
  let totalHolders = 0;

  for (const pos of positions) {
    const holderCount = pos.holderNames.length;
    totalHolders += holderCount;
    if (pos.isVacant) vacantPositions += 1;
    else filledPositions += 1;

    const bucket = byDeptMap.get(pos.departmentId);
    if (bucket) {
      bucket.totalPositions += 1;
      bucket.totalHolders += holderCount;
      if (pos.isVacant) bucket.vacantPositions += 1;
      else bucket.filledPositions += 1;
    }
  }

  const headcountSummary: ExportHeadcountSummary = {
    totalDepartments: departments.length,
    totalPositions: positions.length,
    filledPositions,
    vacantPositions,
    totalHolders,
    byDepartment: Array.from(byDeptMap.values()),
  };

  let selectedJds: ExportPositionDetail[] = [];
  if (params.type === "jd") {
    if (params.positionId && params.positionId !== "all") {
      selectedJds = positions.filter(
        (p) => p.positionId === params.positionId && p.activeJd !== null
      );
    } else {
      selectedJds = positions.filter((p) => p.activeJd !== null);
    }
  } else if (params.type === "bundle") {
    selectedJds = positions.filter((p) => p.activeJd !== null);
  }

  return {
    exportedAt: new Date(),
    exportedByName: params.exportedByName,
    branding,
    departments,
    orgPositions,
    positions,
    selectedJds,
    headcountSummary,
  };
}
