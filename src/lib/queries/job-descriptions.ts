import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { JobDescriptionRow, UserRole } from "@/types/database";

export interface JobDescriptionVersion extends JobDescriptionRow {
  createdByName: string | null;
  updatedByName: string | null;
}

export interface PositionJdBundle {
  positionId: string;
  positionName: string;
  departmentName: string;
  parentPositionName: string | null;
  holderNames: string[];
  activeJd: JobDescriptionVersion | null;
  versions: JobDescriptionVersion[];
}

export async function getJobDescriptionsPageData(
  role: UserRole
): Promise<PositionJdBundle[]> {
  const supabase = await createClient();
  const isAdmin = role === "admin";

  const [departmentsRes, positionsRes, employeesRes, jdsRes, profilesRes] =
    await Promise.all([
      supabase.from("departments").select("id, name"),
      supabase
        .from("positions")
        .select("id, department_id, parent_position_id, name, sort_order")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("employees")
        .select("position_id, full_name")
        .order("full_name", { ascending: true }),
      supabase
        .from("job_descriptions")
        .select(
          "id, position_id, version_number, status, job_purpose, responsibilities, authorities, qualifications, work_relationships, performance_indicators, document_code, effective_date, created_at, updated_at, created_by, updated_by"
        )
        .order("version_number", { ascending: false }),
      supabase.from("profiles").select("id, full_name"),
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
    (departmentsRes.data ?? []).map((d) => [d.id, d.name])
  );
  const rawPositions = positionsRes.data ?? [];
  const posNameMap = new Map(rawPositions.map((p) => [p.id, p.name]));
  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );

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

    return {
      positionId: pos.id,
      positionName: pos.name,
      departmentName: deptMap.get(pos.department_id) ?? "-",
      parentPositionName: pos.parent_position_id
        ? (posNameMap.get(pos.parent_position_id) ?? null)
        : null,
      holderNames: holdersByPos.get(pos.id) ?? [],
      activeJd,
      versions,
    };
  });

  // Per docs/design.md §5.7: User only sees positions that have an Active JD
  return isAdmin ? bundles : bundles.filter((b) => b.activeJd !== null);
}
