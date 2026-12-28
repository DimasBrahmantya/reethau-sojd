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
  ExportDocumentType,
  ExportPositionDetail,
  ExportSnapshot,
} from "@/lib/export/types";

export async function getCompanySettings(): Promise<ExportBranding> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("company_settings")
    .select(
      "id, company_name, address, logo_path, primary_color, prepared_by, reviewed_by, approved_by, updated_at, updated_by"
    )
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

  const [settingsRes, departmentsRes, positionsRes, employeesRes, jdsRes] =
    await Promise.all([
      supabase
        .from("company_settings")
        .select(
          "id, company_name, address, logo_path, primary_color, prepared_by, reviewed_by, approved_by, updated_at, updated_by"
        )
        .eq("id", 1)
        .maybeSingle(),
      supabase
        .from("departments")
        .select("id, name")
        .order("name", { ascending: true }),
      supabase
        .from("positions")
        .select("id, department_id, parent_position_id, name, level, sort_order")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("employees")
        .select("position_id, full_name")
        .order("full_name", { ascending: true }),
      // Export always uses active JDs (per PRD §11 & EXPORT_SPECIFICATION §3)
      supabase
        .from("job_descriptions")
        .select(
          "id, position_id, version_number, status, job_purpose, responsibilities, authorities, qualifications, work_relationships, performance_indicators, document_code, effective_date, created_at, updated_at, created_by, updated_by"
        )
        .eq("status", "active")
        .order("version_number", { ascending: false }),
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

  const deptMap = new Map(departments.map((d) => [d.id, d.name]));
  const posNameMap = new Map(rawPositions.map((p) => [p.id, p.name]));

  const holdersByPos = new Map<string, string[]>();
  for (const emp of rawEmployees) {
    const list = holdersByPos.get(emp.position_id) ?? [];
    list.push(emp.full_name);
    holdersByPos.set(emp.position_id, list);
  }

  const activeJdByPos = new Map<string, JobDescriptionRow>();
  for (const jd of rawJds) {
    if (jd.status !== "active") continue;
    const existing = activeJdByPos.get(jd.position_id);
    if (!existing || jd.version_number > existing.version_number) {
      activeJdByPos.set(jd.position_id, jd);
    }
  }

  const orgPositions: OrgChartPositionItem[] = rawPositions.map((pos) => {
    const holderNames = holdersByPos.get(pos.id) ?? [];
    const activeJd = activeJdByPos.get(pos.id) ?? null;
    return {
      positionId: pos.id,
      positionName: pos.name,
      departmentId: pos.department_id,
      departmentName: deptMap.get(pos.department_id) ?? null,
      parentPositionId: pos.parent_position_id,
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
    return {
      positionId: pos.id,
      positionName: pos.name,
      departmentId: pos.department_id,
      departmentName: deptMap.get(pos.department_id) ?? "-",
      parentPositionId: pos.parent_position_id,
      parentPositionName: pos.parent_position_id
        ? (posNameMap.get(pos.parent_position_id) ?? null)
        : null,
      level: pos.level,
      sortOrder: pos.sort_order,
      holderNames,
      isVacant: holderNames.length === 0,
      activeJd: activeJdByPos.get(pos.id) ?? null,
    };
  });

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
  };
}
