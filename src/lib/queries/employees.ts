import "server-only";

import { sortPositionsByHierarchy } from "@/lib/org-chart/sort";
import { createClient } from "@/lib/supabase/server";
import type { DepartmentUnitType } from "@/types/database";

export interface EmployeeDirectoryItem {
  id: string;
  employee_code: string | null;
  full_name: string;
  position_id: string;
  positionName: string;
  positionCode: string | null;
  grade: string | null;
  workLocation: string | null;
  departmentId: string;
  departmentName: string;
  departmentUnitType: DepartmentUnitType;
  customFields: Record<string, string>;
  updated_at: string;
}

export interface EmployeeImportLogItem {
  id: string;
  file_name: string;
  file_size: number;
  headers: string[];
  row_count: number;
  status: "parsed" | "imported";
  summary: Record<string, number> | null;
  uploadedByName: string | null;
  created_at: string;
}

export interface EmployeesPageData {
  employees: EmployeeDirectoryItem[];
  customFieldKeys: string[];
  positions: Array<{
    id: string;
    code: string | null;
    name: string;
    grade: string | null;
    departmentId: string;
    departmentName: string;
  }>;
  departments: Array<{
    id: string;
    name: string;
    unit_type: DepartmentUnitType;
  }>;
  importLogs: EmployeeImportLogItem[];
}

export async function getEmployeesPageData(): Promise<EmployeesPageData> {
  const supabase = await createClient();

  const [deptsRes, posRes, empRes, logsRes, profilesRes] = await Promise.all([
    supabase
      .from("departments")
      .select("id, name, unit_type")
      .order("name", { ascending: true }),
    supabase
      .from("positions")
      .select("id, department_id, parent_position_id, code, name, grade, work_location, sort_order"),
    supabase
      .from("employees")
      .select("id, position_id, employee_code, full_name, custom_fields, updated_at")
      .order("employee_code", { ascending: true, nullsFirst: false })
      .order("full_name", { ascending: true }),
    supabase
      .from("employee_import_logs")
      .select("id, file_name, file_size, headers, row_count, status, summary, uploaded_by, created_at")
      .order("created_at", { ascending: false })
      .limit(20),
    supabase.from("profiles").select("id, full_name"),
  ]);

  if (deptsRes.error || posRes.error || empRes.error) {
    throw new Error("Gagal memuat data karyawan.");
  }

  const departments = (deptsRes.data ?? []).map((d) => ({
    id: d.id,
    name: d.name,
    unit_type: (d.unit_type === "direktorat" || d.unit_type === "departemen"
      ? d.unit_type
      : "divisi") as DepartmentUnitType,
  }));
  const deptMap = new Map(departments.map((d) => [d.id, d]));

  const sortedPositions = sortPositionsByHierarchy(posRes.data ?? []);
  const posRankMap = new Map(sortedPositions.map((p, idx) => [p.id, idx]));
  const posMap = new Map(sortedPositions.map((p) => [p.id, p]));

  const customKeySet = new Set<string>();
  const employees: EmployeeDirectoryItem[] = (empRes.data ?? []).map((emp) => {
    const pos = posMap.get(emp.position_id);
    const dept = pos ? deptMap.get(pos.department_id) : undefined;
    const rawCustom =
      emp.custom_fields && typeof emp.custom_fields === "object"
        ? (emp.custom_fields as Record<string, unknown>)
        : {};
    const customFields: Record<string, string> = {};
    for (const [k, v] of Object.entries(rawCustom)) {
      if (v !== null && v !== undefined && String(v).trim().length > 0) {
        customFields[k] = String(v).trim();
        customKeySet.add(k);
      }
    }

    return {
      id: emp.id,
      employee_code: emp.employee_code ?? null,
      full_name: emp.full_name,
      position_id: emp.position_id,
      positionName: pos?.name ?? "-",
      positionCode: pos?.code ?? null,
      grade: pos?.grade ?? null,
      workLocation: pos?.work_location ?? null,
      departmentId: pos?.department_id ?? "",
      departmentName: dept?.name ?? "-",
      departmentUnitType: dept?.unit_type ?? "divisi",
      customFields,
      updated_at: emp.updated_at,
    };
  });

  // Sort employees by highest position rank first, then employee_code, then name
  employees.sort((a, b) => {
    const rankA = posRankMap.get(a.position_id) ?? 9999;
    const rankB = posRankMap.get(b.position_id) ?? 9999;
    if (rankA !== rankB) return rankA - rankB;
    const codeA = a.employee_code ?? "ZZZ";
    const codeB = b.employee_code ?? "ZZZ";
    if (codeA !== codeB) return codeA.localeCompare(codeB, "id");
    return a.full_name.localeCompare(b.full_name, "id");
  });

  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );

  const importLogs: EmployeeImportLogItem[] = (logsRes.data ?? []).map((row) => ({
    id: row.id,
    file_name: row.file_name,
    file_size: row.file_size,
    headers: Array.isArray(row.headers) ? (row.headers as string[]) : [],
    row_count: row.row_count ?? 0,
    status: row.status === "imported" ? "imported" : "parsed",
    summary:
      row.summary && typeof row.summary === "object"
        ? (row.summary as Record<string, number>)
        : null,
    uploadedByName: row.uploaded_by
      ? (profileMap.get(row.uploaded_by) ?? null)
      : null,
    created_at: row.created_at,
  }));

  return {
    employees,
    customFieldKeys: Array.from(customKeySet),
    positions: sortedPositions.map((p) => ({
      id: p.id,
      code: p.code ?? null,
      name: p.name,
      grade: p.grade ?? null,
      departmentId: p.department_id,
      departmentName: deptMap.get(p.department_id)?.name ?? "-",
    })),
    departments,
    importLogs,
  };
}
