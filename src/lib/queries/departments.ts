import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { DepartmentRow, DepartmentUnitType } from "@/types/database";

export interface DepartmentWithMeta extends DepartmentRow {
  parentName: string | null;
  positionCount: number;
  createdByName: string | null;
  updatedByName: string | null;
}

const UNIT_TYPE_ORDER: Record<DepartmentUnitType, number> = {
  direktorat: 0,
  divisi: 1,
  departemen: 2,
};

function normalizeUnitType(val: string | null | undefined): DepartmentUnitType {
  if (val === "direktorat" || val === "divisi" || val === "departemen") {
    return val;
  }
  return "divisi";
}

export async function listDepartmentsWithMeta(): Promise<DepartmentWithMeta[]> {
  const supabase = await createClient();

  const [departmentsRes, positionsRes, profilesRes] = await Promise.all([
    supabase
      .from("departments")
      .select(
        "id, code, name, unit_type, parent_id, description, created_at, updated_at, created_by, updated_by"
      )
      .order("name", { ascending: true }),
    supabase.from("positions").select("id, department_id"),
    supabase.from("profiles").select("id, full_name"),
  ]);

  if (departmentsRes.error) {
    throw new Error("Gagal memuat daftar unit organisasi.");
  }

  const rawDepts = departmentsRes.data ?? [];
  const nameById = new Map<string, string>(rawDepts.map((d) => [d.id, d.name]));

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

  return rawDepts
    .map((dept) => {
      const unitType = normalizeUnitType(dept.unit_type);
      return {
        ...dept,
        unit_type: unitType,
        parent_id: dept.parent_id ?? null,
        parentName: dept.parent_id ? (nameById.get(dept.parent_id) ?? null) : null,
        positionCount: countByDept.get(dept.id) ?? 0,
        createdByName: dept.created_by
          ? (profileMap.get(dept.created_by) ?? null)
          : null,
        updatedByName: dept.updated_by
          ? (profileMap.get(dept.updated_by) ?? null)
          : null,
      };
    })
    .sort((a, b) => {
      const orderDiff = UNIT_TYPE_ORDER[a.unit_type] - UNIT_TYPE_ORDER[b.unit_type];
      if (orderDiff !== 0) return orderDiff;
      return a.name.localeCompare(b.name, "id");
    });
}
