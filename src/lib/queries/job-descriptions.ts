import "server-only";

import { isAdminRole } from "@/lib/auth/roles";
import { sortPositionsByHierarchy } from "@/lib/org-chart/sort";
import { createClient } from "@/lib/supabase/server";
import type { JobDescriptionRow, UserRole } from "@/types/database";

export interface JobDescriptionVersion extends JobDescriptionRow {
  createdByName: string | null;
  updatedByName: string | null;
}

export interface PositionJdBundle {
  positionId: string;
  positionCode: string | null;
  positionName: string;
  departmentCode: string | null;
  departmentName: string;
  grade: string | null;
  workLocation: string | null;
  parentPositionName: string | null;
  functionalParentName: string | null;
  directReports: string[];
  totalSubordinateCount: number;
  holderNames: string[];
  standardHseClause: string | null;
  activeJd: JobDescriptionVersion | null;
  versions: JobDescriptionVersion[];
}

export async function getJobDescriptionsPageData(
  role: UserRole
): Promise<PositionJdBundle[]> {
  const supabase = await createClient();
  const isAdmin = isAdminRole(role);

  const [departmentsRes, positionsRes, employeesRes, jdsRes, profilesRes, settingsRes] =
    await Promise.all([
      supabase.from("departments").select("id, code, name"),
      supabase
        .from("positions")
        .select(
          "id, department_id, parent_position_id, functional_parent_id, code, name, grade, work_location, sort_order"
        )
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("employees")
        .select("position_id, full_name")
        .order("full_name", { ascending: true }),
      supabase
        .from("job_descriptions")
        .select(
          "id, position_id, version_number, status, job_purpose, responsibilities, authorities, job_dimensions, key_challenges, qualifications, competencies, work_relationships, performance_indicators, working_conditions, mercer_ipe_profile, document_code, effective_date, next_review_date, change_summary, created_at, updated_at, created_by, updated_by"
        )
        .order("version_number", { ascending: false }),
      supabase.from("profiles").select("id, full_name"),
      supabase
        .from("company_settings")
        .select("standard_hse_clause")
        .eq("id", 1)
        .maybeSingle(),
    ]);

  if (
    departmentsRes.error ||
    positionsRes.error ||
    employeesRes.error ||
    jdsRes.error
  ) {
    throw new Error("Gagal memuat data Job Description.");
  }

  const deptMap = new Map(
    (departmentsRes.data ?? []).map((d) => [d.id, d])
  );
  const rawPositions = sortPositionsByHierarchy(positionsRes.data ?? []);
  const posNameMap = new Map(rawPositions.map((p) => [p.id, p.name]));
  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );
  const standardHseClause =
    (settingsRes.data?.standard_hse_clause as string | null)?.trim() || null;

  const childrenMap = new Map<string, string[]>();
  for (const pos of rawPositions) {
    if (pos.parent_position_id) {
      const list = childrenMap.get(pos.parent_position_id) ?? [];
      list.push(pos.id);
      childrenMap.set(pos.parent_position_id, list);
    }
  }

  function countDescendants(posId: string, visited = new Set<string>()): number {
    if (visited.has(posId)) return 0;
    visited.add(posId);
    const kids = childrenMap.get(posId) ?? [];
    let total = kids.length;
    for (const kid of kids) {
      total += countDescendants(kid, visited);
    }
    return total;
  }

  const holdersByPos = new Map<string, string[]>();
  for (const emp of employeesRes.data ?? []) {
    const list = holdersByPos.get(emp.position_id) ?? [];
    list.push(emp.full_name);
    holdersByPos.set(emp.position_id, list);
  }

  const jdsByPos = new Map<string, JobDescriptionVersion[]>();
  for (const jd of (jdsRes.data ?? []) as JobDescriptionRow[]) {
    // Double-enforce RBAC in server query in addition to RLS
    if (!isAdmin && jd.status !== "active") continue;

    const list = jdsByPos.get(jd.position_id) ?? [];
    list.push({
      ...jd,
      createdByName: jd.created_by
        ? (profileMap.get(jd.created_by) ?? null)
        : null,
      updatedByName: jd.updated_by
        ? (profileMap.get(jd.updated_by) ?? null)
        : null,
    });
    jdsByPos.set(jd.position_id, list);
  }

  const bundles: PositionJdBundle[] = rawPositions.map((pos) => {
    const versions = jdsByPos.get(pos.id) ?? [];
    const activeJd = versions.find((v) => v.status === "active") ?? null;
    const dept = deptMap.get(pos.department_id);
    const directChildIds = childrenMap.get(pos.id) ?? [];
    const directReports = directChildIds
      .map((cid) => posNameMap.get(cid))
      .filter((n): n is string => Boolean(n));

    return {
      positionId: pos.id,
      positionCode: pos.code ?? null,
      positionName: pos.name,
      departmentCode: dept?.code ?? null,
      departmentName: dept?.name ?? "-",
      grade: pos.grade ?? null,
      workLocation: pos.work_location ?? null,
      parentPositionName: pos.parent_position_id
        ? (posNameMap.get(pos.parent_position_id) ?? null)
        : null,
      functionalParentName: pos.functional_parent_id
        ? (posNameMap.get(pos.functional_parent_id) ?? null)
        : null,
      directReports,
      totalSubordinateCount: countDescendants(pos.id),
      holderNames: holdersByPos.get(pos.id) ?? [],
      standardHseClause,
      activeJd,
      versions,
    };
  });

  // Per docs/design.md §5.7: User only sees positions that have an Active JD
  return isAdmin ? bundles : bundles.filter((b) => b.activeJd !== null);
}
