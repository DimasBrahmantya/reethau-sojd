import "server-only";

import { sortPositionsByHierarchy } from "@/lib/org-chart/sort";
import { createClient } from "@/lib/supabase/server";
import type {
  DepartmentRow,
  DepartmentUnitType,
  EmployeeRow,
  PositionRow,
} from "@/types/database";

export interface PositionEmployeeItem
  extends Pick<
    EmployeeRow,
    "id" | "position_id" | "employee_code" | "full_name" | "created_at" | "updated_at"
  > {
  updatedByName: string | null;
}

export interface PositionWithMeta extends PositionRow {
  departmentName: string;
  departmentCode: string | null;
  departmentUnitType: DepartmentUnitType;
  parentPositionName: string | null;
  functionalParentName: string | null;
  employees: PositionEmployeeItem[];
  childCount: number;
  jdCount: number;
  createdByName: string | null;
  updatedByName: string | null;
}

export interface PositionsPageData {
  departments: Pick<DepartmentRow, "id" | "code" | "name" | "unit_type" | "parent_id">[];
  positions: PositionWithMeta[];
}

export async function getPositionsPageData(): Promise<PositionsPageData> {
  const supabase = await createClient();

  const [departmentsRes, positionsRes, employeesRes, jdsRes, profilesRes] =
    await Promise.all([
      supabase
        .from("departments")
        .select("id, code, name, unit_type, parent_id")
        .order("name", { ascending: true }),
      supabase
        .from("positions")
        .select(
          "id, department_id, parent_position_id, functional_parent_id, code, name, grade, work_location, node_type, level, sort_order, created_at, updated_at, created_by, updated_by"
        )
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("employees")
        .select("id, position_id, employee_code, full_name, created_at, updated_at, updated_by")
        .order("employee_code", { ascending: true, nullsFirst: false })
        .order("full_name", { ascending: true }),
      supabase.from("job_descriptions").select("id, position_id"),
      supabase.from("profiles").select("id, full_name"),
    ]);

  if (departmentsRes.error || positionsRes.error || employeesRes.error) {
    throw new Error("Gagal memuat data jabatan dan pemegang jabatan.");
  }

  const departments = (departmentsRes.data ?? []).map((d) => ({
    ...d,
    unit_type: (d.unit_type === "direktorat" || d.unit_type === "departemen"
      ? d.unit_type
      : "divisi") as DepartmentUnitType,
    parent_id: d.parent_id ?? null,
  }));
  const rawPositions = positionsRes.data ?? [];
  const rawEmployees = employeesRes.data ?? [];
  const rawJds = jdsRes.data ?? [];

  const deptMap = new Map(departments.map((d) => [d.id, d]));
  const posNameMap = new Map(rawPositions.map((p) => [p.id, p.name]));
  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );

  const childCountMap = new Map<string, number>();
  for (const pos of rawPositions) {
    if (pos.parent_position_id) {
      childCountMap.set(
        pos.parent_position_id,
        (childCountMap.get(pos.parent_position_id) ?? 0) + 1
      );
    }
  }

  const jdCountMap = new Map<string, number>();
  for (const jd of rawJds) {
    jdCountMap.set(jd.position_id, (jdCountMap.get(jd.position_id) ?? 0) + 1);
  }

  const employeesByPos = new Map<string, PositionEmployeeItem[]>();
  for (const emp of rawEmployees) {
    const list = employeesByPos.get(emp.position_id) ?? [];
    list.push({
      id: emp.id,
      position_id: emp.position_id,
      employee_code: emp.employee_code ?? null,
      full_name: emp.full_name,
      created_at: emp.created_at,
      updated_at: emp.updated_at,
      updatedByName: emp.updated_by
        ? (profileMap.get(emp.updated_by) ?? null)
        : null,
    });
    employeesByPos.set(emp.position_id, list);
  }

  const unsortedPositions: PositionWithMeta[] = rawPositions.map((pos) => {
    const dept = deptMap.get(pos.department_id);
    return {
      ...pos,
      node_type: pos.node_type === "assistant" ? "assistant" : "structural",
      departmentName: dept?.name ?? "-",
      departmentCode: dept?.code ?? null,
      departmentUnitType: dept?.unit_type ?? "divisi",
      parentPositionName: pos.parent_position_id
        ? (posNameMap.get(pos.parent_position_id) ?? null)
        : null,
      functionalParentName: pos.functional_parent_id
        ? (posNameMap.get(pos.functional_parent_id) ?? null)
        : null,
      employees: employeesByPos.get(pos.id) ?? [],
      childCount: childCountMap.get(pos.id) ?? 0,
      jdCount: jdCountMap.get(pos.id) ?? 0,
      createdByName: pos.created_by
        ? (profileMap.get(pos.created_by) ?? null)
        : null,
      updatedByName: pos.updated_by
        ? (profileMap.get(pos.updated_by) ?? null)
        : null,
    };
  });

  // Sort from highest position in hierarchy down to lowest
  const positions = sortPositionsByHierarchy(unsortedPositions);

  return { departments, positions };
}
