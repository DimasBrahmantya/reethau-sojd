import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { DepartmentRow } from "@/types/database";

export interface DepartmentWithMeta extends DepartmentRow {
  positionCount: number;
  createdByName: string | null;
  updatedByName: string | null;
}

export async function listDepartmentsWithMeta(): Promise<DepartmentWithMeta[]> {
  const supabase = await createClient();

  const [departmentsRes, positionsRes, profilesRes] = await Promise.all([
    supabase
      .from("departments")
      .select(
        "id, code, name, description, created_at, updated_at, created_by, updated_by"
      )
      .order("name", { ascending: true }),
    supabase.from("positions").select("id, department_id"),
    supabase.from("profiles").select("id, full_name"),
  ]);

  if (departmentsRes.error) {
    throw new Error("Gagal memuat daftar divisi.");
  }

  const countByDept = new Map<string, number>();
  for (const pos of positionsRes.data ?? []) {
    countByDept.set(
      pos.department_id,
      (countByDept.get(pos.department_id) ?? 0) + 1
    );
  }

  const profileMap = new Map<string, string>();
  for (const prof of profilesRes.data ?? []) {
    profileMap.set(prof.id, prof.full_name);
  }

  return (departmentsRes.data ?? []).map((dept) => ({
    ...dept,
    positionCount: countByDept.get(dept.id) ?? 0,
    createdByName: dept.created_by
      ? (profileMap.get(dept.created_by) ?? null)
      : null,
    updatedByName: dept.updated_by
      ? (profileMap.get(dept.updated_by) ?? null)
      : null,
  }));
}
