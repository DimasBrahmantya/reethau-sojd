"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  createPositionSchema,
  deletePositionSchema,
  reorderPositionsSchema,
  reparentPositionSchema,
  swapPositionOrderSchema,
  updatePositionSchema,
  type CreatePositionInput,
  type DeletePositionInput,
  type ReorderPositionsInput,
  type ReparentPositionInput,
  type SwapPositionOrderInput,
  type UpdatePositionInput,
} from "@/lib/validators/positions";
import type { ActionResult } from "@/types/action";

function revalidateMasterPaths() {
  revalidatePath("/");
  revalidatePath("/departments");
  revalidatePath("/positions");
  revalidatePath("/employees");
  revalidatePath("/org-chart");
  revalidatePath("/job-descriptions");
}

/**
 * Checks in application layer whether setting parentPositionId on targetPositionId
 * would form a cycle (DB trigger positions_no_cycle also enforces this atomically).
 */
async function wouldCreateCycle(
  targetPositionId: string,
  candidateParentId: string | null
): Promise<boolean> {
  if (!candidateParentId) return false;
  if (candidateParentId === targetPositionId) return true;

  const supabase = await createClient();
  const { data: allPositions } = await supabase
    .from("positions")
    .select("id, parent_position_id");

  const parentMap = new Map(
    (allPositions ?? []).map((p) => [p.id, p.parent_position_id])
  );

  let current: string | null = candidateParentId;
  const visited = new Set<string>();

  while (current) {
    if (current === targetPositionId) return true;
    if (visited.has(current)) return true;
    visited.add(current);
    current = parentMap.get(current) ?? null;
  }

  return false;
}

export async function createPositionAction(
  input: CreatePositionInput
): Promise<ActionResult<{ id: string; name: string }>> {
  try {
    const admin = await requireAdmin();
    const parsed = createPositionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data jabatan tidak valid. Periksa kembali kolom yang diisi.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();

    // Prevent duplicate position name within the same department (case-insensitive)
    const { data: sameDeptPositions } = await supabase
      .from("positions")
      .select("id, name")
      .eq("department_id", parsed.data.departmentId)
      .ilike("name", parsed.data.name);

    const isDuplicate = (sameDeptPositions ?? []).some(
      (p) => p.name.trim().toLowerCase() === parsed.data.name.toLowerCase()
    );
    if (isDuplicate) {
      return {
        success: false,
        error: `Jabatan "${parsed.data.name}" sudah terdaftar pada divisi tersebut.`,
        fieldErrors: {
          name: ["Nama jabatan tidak boleh duplikat dalam satu divisi."],
        },
      };
    }

    const { data: created, error } = await supabase
      .from("positions")
      .insert({
        code: parsed.data.code,
        name: parsed.data.name,
        department_id: parsed.data.departmentId,
        parent_position_id: parsed.data.parentPositionId,
        functional_parent_id: parsed.data.functionalParentId,
        grade: parsed.data.grade,
        work_location: parsed.data.workLocation,
        node_type: parsed.data.nodeType,
        level: parsed.data.level,
        sort_order: parsed.data.sortOrder,
        created_by: admin.id,
        updated_by: admin.id,
      })
      .select("id, name")
      .single();

    if (error || !created) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menambahkan jabatan baru."),
      };
    }

    // Optionally insert initial holders (employees)
    const cleanHolders = (parsed.data.holderNames ?? [])
      .map((n) => n.trim())
      .filter((n) => n.length > 0);

    if (cleanHolders.length > 0) {
      const { error: empError } = await supabase.from("employees").insert(
        cleanHolders.map((fullName) => ({
          position_id: created.id,
          full_name: fullName,
          created_by: admin.id,
          updated_by: admin.id,
        }))
      );

      if (empError) {
        revalidateMasterPaths();
        return {
          success: true,
          message: `Jabatan "${created.name}" dibuat, tetapi gagal menambahkan pemegang jabatan.`,
          data: created,
        };
      }
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: `Jabatan "${created.name}" berhasil ditambahkan.`,
      data: created,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menyimpan jabatan." };
  }
}

export async function updatePositionAction(
  input: UpdatePositionInput
): Promise<ActionResult<{ id: string; name: string }>> {
  try {
    const admin = await requireAdmin();
    const parsed = updatePositionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan jabatan tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    if (parsed.data.parentPositionId === parsed.data.id) {
      return {
        success: false,
        error: "Jabatan tidak dapat menjadi atasan langsung bagi dirinya sendiri.",
        fieldErrors: {
          parentPositionId: ["Atasan langsung tidak boleh jabatan ini sendiri."],
        },
      };
    }

    const supabase = await createClient();

    // Run cycle check and duplicate check in parallel to save a DB round-trip
    const [hasCycle, sameDeptRes] = await Promise.all([
      wouldCreateCycle(parsed.data.id, parsed.data.parentPositionId),
      supabase
        .from("positions")
        .select("id, name")
        .eq("department_id", parsed.data.departmentId)
        .neq("id", parsed.data.id)
        .ilike("name", parsed.data.name),
    ]);

    if (hasCycle) {
      return {
        success: false,
        error:
          "Relasi atasan ditolak karena membentuk siklus hierarki pada struktur organisasi.",
        fieldErrors: {
          parentPositionId: ["Pilihan atasan membentuk siklus hierarki."],
        },
      };
    }

    const isDuplicate = (sameDeptRes.data ?? []).some(
      (p) => p.name.trim().toLowerCase() === parsed.data.name.toLowerCase()
    );
    if (isDuplicate) {
      return {
        success: false,
        error: `Jabatan "${parsed.data.name}" sudah terdaftar pada divisi tersebut.`,
        fieldErrors: {
          name: ["Nama jabatan tidak boleh duplikat dalam satu divisi."],
        },
      };
    }

    const { data, error } = await supabase
      .from("positions")
      .update({
        code: parsed.data.code,
        name: parsed.data.name,
        department_id: parsed.data.departmentId,
        parent_position_id: parsed.data.parentPositionId,
        functional_parent_id: parsed.data.functionalParentId,
        grade: parsed.data.grade,
        work_location: parsed.data.workLocation,
        node_type: parsed.data.nodeType,
        level: parsed.data.level,
        sort_order: parsed.data.sortOrder,
        updated_by: admin.id,
      })
      .eq("id", parsed.data.id)
      .select("id, name")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui data jabatan."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: `Jabatan "${data.name}" berhasil diperbarui.`,
      data,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memperbarui jabatan.",
    };
  }
}

export async function deletePositionAction(
  input: DeletePositionInput
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const parsed = deletePositionSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID jabatan tidak valid." };
    }

    const supabase = await createClient();

    const [childrenRes, employeesRes, jdsRes] = await Promise.all([
      supabase
        .from("positions")
        .select("id", { count: "exact", head: true })
        .eq("parent_position_id", parsed.data.id),
      supabase
        .from("employees")
        .select("id", { count: "exact", head: true })
        .eq("position_id", parsed.data.id),
      supabase
        .from("job_descriptions")
        .select("id", { count: "exact", head: true })
        .eq("position_id", parsed.data.id),
    ]);

    const blockers: string[] = [];
    if ((childrenRes.count ?? 0) > 0) {
      blockers.push(`${childrenRes.count} jabatan bawahan`);
    }
    if ((employeesRes.count ?? 0) > 0) {
      blockers.push(`${employeesRes.count} pemegang jabatan`);
    }
    if ((jdsRes.count ?? 0) > 0) {
      blockers.push(`${jdsRes.count} riwayat Job Description`);
    }

    if (blockers.length > 0) {
      return {
        success: false,
        error: `Jabatan ini tidak dapat dihapus karena masih terhubung dengan ${blockers.join(", ")}.`,
      };
    }

    const { error } = await supabase
      .from("positions")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error:
          error.code === "23503"
            ? "Jabatan ini tidak dapat dihapus karena masih digunakan oleh bawahan, pemegang jabatan, atau riwayat Job Description."
            : mapPostgresError(error, "Gagal menghapus jabatan."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: "Jabatan berhasil dihapus.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menghapus jabatan." };
  }
}

export async function reparentPositionAction(
  input: ReparentPositionInput
): Promise<ActionResult<{ id: string; parentPositionId: string | null }>> {
  try {
    const admin = await requireAdmin();
    const parsed = reparentPositionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan atasan tidak valid.",
      };
    }

    if (parsed.data.parentPositionId === parsed.data.id) {
      return {
        success: false,
        error: "Jabatan tidak dapat menjadi atasan langsung bagi dirinya sendiri.",
      };
    }

    if (await wouldCreateCycle(parsed.data.id, parsed.data.parentPositionId)) {
      return {
        success: false,
        error:
          "Perubahan atasan ditolak karena membentuk siklus hierarki pada struktur organisasi.",
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("positions")
      .update({
        parent_position_id: parsed.data.parentPositionId,
        updated_by: admin.id,
      })
      .eq("id", parsed.data.id)
      .select("id, name, parent_position_id")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui relasi atasan jabatan."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: `Atasan untuk jabatan "${data.name}" berhasil diperbarui.`,
      data: {
        id: data.id,
        parentPositionId: data.parent_position_id,
      },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memperbarui hierarki jabatan.",
    };
  }
}

export async function swapPositionOrderAction(
  input: SwapPositionOrderInput
): Promise<ActionResult> {
  try {
    const admin = await requireAdmin();
    const parsed = swapPositionOrderSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data pertukaran urutan jabatan tidak valid.",
      };
    }

    if (parsed.data.sourceId === parsed.data.targetId) {
      return {
        success: false,
        error: "Pilih dua jabatan berbeda untuk ditukar urutannya.",
      };
    }

    const supabase = await createClient();
    const { data: pair, error: fetchError } = await supabase
      .from("positions")
      .select("id, name, parent_position_id, sort_order, level")
      .in("id", [parsed.data.sourceId, parsed.data.targetId]);

    if (fetchError || !pair || pair.length !== 2) {
      return {
        success: false,
        error: "Salah satu jabatan tidak ditemukan.",
      };
    }

    const source = pair.find((p) => p.id === parsed.data.sourceId);
    const target = pair.find((p) => p.id === parsed.data.targetId);

    if (!source || !target) {
      return {
        success: false,
        error: "Data jabatan tidak lengkap.",
      };
    }

    // Case 1: Same parent (siblings) — swap sort_order cleanly among all siblings
    if (source.parent_position_id === target.parent_position_id) {
      const siblingsQuery = supabase
        .from("positions")
        .select("id, name, sort_order")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true });

      const { data: siblings, error: sibError } =
        source.parent_position_id === null
          ? await siblingsQuery.is("parent_position_id", null)
          : await siblingsQuery.eq(
              "parent_position_id",
              source.parent_position_id
            );

      if (sibError || !siblings) {
        return {
          success: false,
          error: "Gagal memuat daftar jabatan sejajar.",
        };
      }

      const ordered = [...siblings];
      const sourceIdx = ordered.findIndex((s) => s.id === source.id);
      const targetIdx = ordered.findIndex((s) => s.id === target.id);

      if (sourceIdx === -1 || targetIdx === -1) {
        return {
          success: false,
          error: "Urutan jabatan tidak dapat disinkronkan.",
        };
      }

      const temp = ordered[sourceIdx];
      ordered[sourceIdx] = ordered[targetIdx];
      ordered[targetIdx] = temp;

      const updates = ordered.map((item, idx) =>
        supabase
          .from("positions")
          .update({ sort_order: (idx + 1) * 10, updated_by: admin.id })
          .eq("id", item.id)
      );

      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) {
        return {
          success: false,
          error: mapPostgresError(failed.error, "Gagal menyimpan urutan baru."),
        };
      }

      revalidateMasterPaths();
      return {
        success: true,
        message: `Posisi "${source.name}" dan "${target.name}" berhasil ditukar dan disinkronkan ke Master Jabatan.`,
      };
    }

    // Case 2: Different parents — ensure neither is an ancestor of the other (no cycle)
    const [sourceCreatesCycle, targetCreatesCycle] = await Promise.all([
      wouldCreateCycle(source.id, target.parent_position_id),
      wouldCreateCycle(target.id, source.parent_position_id),
    ]);

    if (sourceCreatesCycle || targetCreatesCycle) {
      return {
        success: false,
        error:
          "Tidak dapat menukar posisi antara atasan dan bawahannya langsung karena akan membentuk siklus hierarki.",
      };
    }

    const [resSource, resTarget] = await Promise.all([
      supabase
        .from("positions")
        .update({
          parent_position_id: target.parent_position_id,
          sort_order: target.sort_order,
          level: target.level,
          updated_by: admin.id,
        })
        .eq("id", source.id),
      supabase
        .from("positions")
        .update({
          parent_position_id: source.parent_position_id,
          sort_order: source.sort_order,
          level: source.level,
          updated_by: admin.id,
        })
        .eq("id", target.id),
    ]);

    const swapError = resSource.error ?? resTarget.error;
    if (swapError) {
      return {
        success: false,
        error: mapPostgresError(
          swapError,
          "Gagal menukar posisi jabatan di bagan."
        ),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: `Posisi "${source.name}" dan "${target.name}" berhasil ditukar dan langsung disinkronkan ke Jabatan & Pemegang.`,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menukar urutan jabatan.",
    };
  }
}

export async function reorderPositionsAction(
  input: ReorderPositionsInput
): Promise<ActionResult> {
  try {
    const admin = await requireAdmin();
    const parsed = reorderPositionsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data urutan jabatan tidak valid.",
      };
    }

    const uniqueIds = Array.from(new Set(parsed.data.orderedIds));
    if (uniqueIds.length !== parsed.data.orderedIds.length) {
      return {
        success: false,
        error: "Daftar urutan jabatan mengandung duplikat.",
      };
    }

    const supabase = await createClient();
    const updates = uniqueIds.map((id, idx) =>
      supabase
        .from("positions")
        .update({ sort_order: (idx + 1) * 10, updated_by: admin.id })
        .eq("id", id)
    );

    const results = await Promise.all(updates);
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      return {
        success: false,
        error: mapPostgresError(failed.error, "Gagal menyimpan urutan jabatan."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: "Urutan jabatan berhasil diperbarui dan disinkronkan ke Bagan SO.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan urutan jabatan.",
    };
  }
}

export interface ImportedPositionRow {
  employeeCode?: string | null;
  fullName?: string | null;
  positionName: string;
  positionCode?: string | null;
  departmentName?: string | null;
  unitType?: string | null;
  grade?: string | null;
  parentPositionName?: string | null;
  workLocation?: string | null;
  customFields?: Record<string, string> | null;
}

export interface ImportPositionsExcelOptions {
  importLogId?: string | null;
  mapping?: Record<string, string> | null;
}

export interface ImportPositionsExcelSummary {
  departmentsCreated: number;
  positionsCreated: number;
  positionsUpdated: number;
  employeesCreated: number;
  employeesUpdated: number;
  skipped: number;
}

function normalizeImportedUnitType(
  raw: string | null | undefined
): "direktorat" | "divisi" | "departemen" {
  const v = (raw ?? "").trim().toLowerCase();
  if (v.includes("direktorat") || v === "dir") return "direktorat";
  if (v.includes("departemen") || v.includes("dept")) return "departemen";
  return "divisi";
}

export async function importPositionsExcelAction(
  rows: ImportedPositionRow[],
  options?: ImportPositionsExcelOptions
): Promise<ActionResult<ImportPositionsExcelSummary>> {
  try {
    const admin = await requireAdmin();
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        success: false,
        error: "Tidak ada baris data yang dipilih untuk diimpor.",
      };
    }

    const supabase = await createClient();

    // Load current master data
    const [deptsRes, posRes, empRes] = await Promise.all([
      supabase.from("departments").select("id, code, name, unit_type"),
      supabase.from("positions").select("id, code, name, department_id, parent_position_id"),
      supabase.from("employees").select("id, position_id, employee_code, full_name"),
    ]);

    if (deptsRes.error || posRes.error || empRes.error) {
      return {
        success: false,
        error: "Gagal memuat data master sebelum proses import.",
      };
    }

    const deptByName = new Map(
      (deptsRes.data ?? []).map((d) => [d.name.trim().toLowerCase(), d])
    );
    const defaultDept =
      (deptsRes.data ?? []).find((d) => d.name.toLowerCase() !== "direksi") ??
      (deptsRes.data ?? [])[0] ??
      null;

    const posByCode = new Map<string, { id: string; name: string }>();
    const posByName = new Map<string, { id: string; name: string }>();
    for (const p of posRes.data ?? []) {
      if (p.code) posByCode.set(p.code.trim().toUpperCase(), { id: p.id, name: p.name });
      posByName.set(p.name.trim().toLowerCase(), { id: p.id, name: p.name });
    }

    const empByCode = new Map<
      string,
      { id: string; position_id: string; full_name: string }
    >();
    const empByPosAndName = new Map<
      string,
      { id: string; employee_code: string | null }
    >();
    for (const e of empRes.data ?? []) {
      if (e.employee_code) {
        empByCode.set(e.employee_code.trim().toUpperCase(), {
          id: e.id,
          position_id: e.position_id,
          full_name: e.full_name,
        });
      }
      empByPosAndName.set(
        `${e.position_id}::${e.full_name.trim().toLowerCase()}`,
        { id: e.id, employee_code: e.employee_code ?? null }
      );
    }

    const summary: ImportPositionsExcelSummary = {
      departmentsCreated: 0,
      positionsCreated: 0,
      positionsUpdated: 0,
      employeesCreated: 0,
      employeesUpdated: 0,
      skipped: 0,
    };

    const pendingParentLinks: Array<{ posId: string; parentName: string }> = [];

    for (const raw of rows) {
      const posName = (raw.positionName ?? "").trim();
      if (posName.length < 2) {
        summary.skipped++;
        continue;
      }

      // 1. Resolve or create department
      let deptId = defaultDept?.id ?? null;
      const rawDeptName = (raw.departmentName ?? "").trim();
      if (rawDeptName.length >= 2) {
        const existingDept = deptByName.get(rawDeptName.toLowerCase());
        if (existingDept) {
          deptId = existingDept.id;
        } else {
          const { data: newDept, error: dErr } = await supabase
            .from("departments")
            .insert({
              name: rawDeptName,
              unit_type: normalizeImportedUnitType(raw.unitType),
              created_by: admin.id,
              updated_by: admin.id,
            })
            .select("id, code, name, unit_type")
            .single();
          if (!dErr && newDept) {
            deptByName.set(rawDeptName.toLowerCase(), newDept);
            deptId = newDept.id;
            summary.departmentsCreated++;
          }
        }
      }

      if (!deptId) {
        summary.skipped++;
        continue;
      }

      // 2. Upsert position
      const cleanCode = (raw.positionCode ?? "").trim().toUpperCase() || null;
      const cleanGrade = (raw.grade ?? "").trim() || null;
      const cleanLoc = (raw.workLocation ?? "").trim() || null;

      const existingPos =
        (cleanCode ? posByCode.get(cleanCode) : undefined) ??
        posByName.get(posName.toLowerCase());

      let posId: string;
      if (existingPos) {
        posId = existingPos.id;
        const patch: Record<string, unknown> = { updated_by: admin.id };
        if (cleanGrade) patch.grade = cleanGrade;
        if (cleanLoc) patch.work_location = cleanLoc;
        if (rawDeptName.length >= 2) patch.department_id = deptId;
        if (Object.keys(patch).length > 1) {
          const { error: upErr } = await supabase
            .from("positions")
            .update(patch)
            .eq("id", posId);
          if (!upErr) summary.positionsUpdated++;
        }
      } else {
        const { data: createdPos, error: cErr } = await supabase
          .from("positions")
          .insert({
            code: cleanCode,
            name: posName,
            department_id: deptId,
            grade: cleanGrade,
            work_location: cleanLoc,
            node_type: "structural",
            sort_order: 0,
            created_by: admin.id,
            updated_by: admin.id,
          })
          .select("id, name")
          .single();
        if (cErr || !createdPos) {
          summary.skipped++;
          continue;
        }
        posId = createdPos.id;
        if (cleanCode) posByCode.set(cleanCode, createdPos);
        posByName.set(posName.toLowerCase(), createdPos);
        summary.positionsCreated++;
      }

      const parentName = (raw.parentPositionName ?? "").trim();
      if (parentName.length >= 2) {
        pendingParentLinks.push({ posId, parentName });
      }

      // 3. Upsert employee (holder) if fullName provided
      const fullName = (raw.fullName ?? "").trim();
      const empCode = (raw.employeeCode ?? "").trim().toUpperCase() || null;
      const cleanCustomFields: Record<string, string> = {};
      if (raw.customFields && typeof raw.customFields === "object") {
        for (const [k, v] of Object.entries(raw.customFields)) {
          const cleanV = String(v ?? "").trim();
          if (k.trim() && cleanV.length > 0) {
            cleanCustomFields[k.trim()] = cleanV;
          }
        }
      }
      const hasCustomFields = Object.keys(cleanCustomFields).length > 0;

      if (
        fullName.length >= 2 &&
        fullName.toLowerCase() !== "vacant" &&
        fullName.toLowerCase() !== "kosong" &&
        fullName.toLowerCase() !== "tba" &&
        fullName !== "-"
      ) {
        const byCodeMatch = empCode ? empByCode.get(empCode) : undefined;
        const byPosNameKey = `${posId}::${fullName.toLowerCase()}`;
        const byPosNameMatch = empByPosAndName.get(byPosNameKey);

        if (byCodeMatch) {
          const updatePayload: Record<string, unknown> = {
            full_name: fullName,
            position_id: posId,
            updated_by: admin.id,
          };
          if (hasCustomFields) updatePayload.custom_fields = cleanCustomFields;
          const { error: uErr } = await supabase
            .from("employees")
            .update(updatePayload)
            .eq("id", byCodeMatch.id);
          if (!uErr) {
            empByCode.set(empCode!, {
              id: byCodeMatch.id,
              position_id: posId,
              full_name: fullName,
            });
            summary.employeesUpdated++;
          }
        } else if (byPosNameMatch) {
          const updatePayload: Record<string, unknown> = { updated_by: admin.id };
          if (empCode && byPosNameMatch.employee_code !== empCode) {
            updatePayload.employee_code = empCode;
          }
          if (hasCustomFields) {
            updatePayload.custom_fields = cleanCustomFields;
          }
          if (Object.keys(updatePayload).length > 1) {
            const { error: uErr } = await supabase
              .from("employees")
              .update(updatePayload)
              .eq("id", byPosNameMatch.id);
            if (!uErr) {
              if (empCode) {
                empByCode.set(empCode, {
                  id: byPosNameMatch.id,
                  position_id: posId,
                  full_name: fullName,
                });
              }
              summary.employeesUpdated++;
            }
          }
        } else {
          const { data: createdEmp, error: iErr } = await supabase
            .from("employees")
            .insert({
              position_id: posId,
              employee_code: empCode,
              full_name: fullName,
              custom_fields: cleanCustomFields,
              created_by: admin.id,
              updated_by: admin.id,
            })
            .select("id")
            .single();
          if (!iErr && createdEmp) {
            if (empCode) {
              empByCode.set(empCode, {
                id: createdEmp.id,
                position_id: posId,
                full_name: fullName,
              });
            }
            empByPosAndName.set(byPosNameKey, {
              id: createdEmp.id,
              employee_code: empCode,
            });
            summary.employeesCreated++;
          }
        }
      }
    }

    // 4. Resolve parent position links cleanly after all positions exist
    for (const link of pendingParentLinks) {
      const parent = posByName.get(link.parentName.toLowerCase());
      if (!parent || parent.id === link.posId) continue;
      if (await wouldCreateCycle(link.posId, parent.id)) continue;
      await supabase
        .from("positions")
        .update({ parent_position_id: parent.id, updated_by: admin.id })
        .eq("id", link.posId);
    }

    // 5. Update archived import log status & summary if available
    if (options?.importLogId) {
      await supabase
        .from("employee_import_logs")
        .update({
          status: "imported",
          mapping: options.mapping ?? null,
          summary,
        })
        .eq("id", options.importLogId);
    }

    revalidateMasterPaths();
    revalidatePath("/export");

    return {
      success: true,
      data: summary,
      message: `Import Excel selesai: ${summary.positionsCreated} jabatan baru, ${summary.positionsUpdated} diperbarui, ${summary.employeesCreated} karyawan ditambahkan, ${summary.employeesUpdated} karyawan diperbarui${summary.departmentsCreated > 0 ? `, ${summary.departmentsCreated} unit baru` : ""}.`,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mengimpor data Excel.",
    };
  }
}
