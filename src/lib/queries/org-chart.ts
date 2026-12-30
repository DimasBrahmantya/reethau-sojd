import "server-only";

import { isAdminRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
} from "@/lib/org-chart/types";

export interface OrgChartPageData {
  departments: OrgChartDepartmentItem[];
  positions: OrgChartPositionItem[];
}

export async function getOrgChartPageData(
  role: UserRole
): Promise<OrgChartPageData> {
  const supabase = await createClient();

  const jdQuery = supabase
    .from("job_descriptions")
    .select("position_id, status, version_number, document_code");

  const isAdmin = isAdminRole(role);
  const scopedJdQuery = isAdmin
    ? jdQuery.in("status", ["active", "draft"])
    : jdQuery.eq("status", "active");

  const [departmentsRes, positionsRes, employeesRes, jdsRes] =
    await Promise.all([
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
      scopedJdQuery,
    ]);

  if (departmentsRes.error || positionsRes.error || employeesRes.error) {
    throw new Error("Gagal memuat data struktur organisasi.");
  }

  const departments: OrgChartDepartmentItem[] = departmentsRes.data ?? [];
  const rawPositions = positionsRes.data ?? [];
  const rawEmployees = employeesRes.data ?? [];
  const rawJds = jdsRes.data ?? [];

  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const posNameMap = new Map(rawPositions.map((p) => [p.id, p.name]));

  const holdersByPos = new Map<string, string[]>();
  for (const emp of rawEmployees) {
    const list = holdersByPos.get(emp.position_id) ?? [];
    list.push(emp.full_name);
    holdersByPos.set(emp.position_id, list);
  }

  const activeJdByPos = new Map<
    string,
    { version: number; code: string | null }
  >();
  const draftJdByPos = new Map<string, number>();

  for (const jd of rawJds) {
    if (jd.status === "active") {
      const existing = activeJdByPos.get(jd.position_id);
      if (!existing || jd.version_number > existing.version) {
        activeJdByPos.set(jd.position_id, {
          version: jd.version_number,
          code: jd.document_code,
        });
      }
    } else if (jd.status === "draft") {
      const existing = draftJdByPos.get(jd.position_id);
      if (!existing || jd.version_number > existing) {
        draftJdByPos.set(jd.position_id, jd.version_number);
      }
    }
  }

  const positions: OrgChartPositionItem[] = rawPositions.map((pos) => {
    const holderNames = holdersByPos.get(pos.id) ?? [];
    const activeJd = activeJdByPos.get(pos.id) ?? null;
    const draftJdVersion = isAdmin ? (draftJdByPos.get(pos.id) ?? null) : null;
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
      activeJdVersion: activeJd?.version ?? null,
      activeJdCode: activeJd?.code ?? null,
      draftJdVersion,
    };
  });

  return {
    departments,
    positions,
  };
}
