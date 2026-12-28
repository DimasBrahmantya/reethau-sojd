"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  createPositionSchema,
  deletePositionSchema,
  reparentPositionSchema,
  swapPositionOrderSchema,
  updatePositionSchema,
  type CreatePositionInput,
  type DeletePositionInput,
  type ReparentPositionInput,
  type SwapPositionOrderInput,
  type UpdatePositionInput,
} from "@/lib/validators/positions";
import type { ActionResult } from "@/types/action";

function revalidateMasterPaths() {
  revalidatePath("/");
  revalidatePath("/departments");
  revalidatePath("/positions");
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

    if (await wouldCreateCycle(parsed.data.id, parsed.data.parentPositionId)) {
      return {
        success: false,
        error:
          "Relasi atasan ditolak karena membentuk siklus hierarki pada struktur organisasi.",
        fieldErrors: {
          parentPositionId: ["Pilihan atasan membentuk siklus hierarki."],
        },
      };
    }

    const supabase = await createClient();

    // Duplicate check within department excluding self
    const { data: sameDeptPositions } = await supabase
      .from("positions")
      .select("id, name")
      .eq("department_id", parsed.data.departmentId)
      .neq("id", parsed.data.id)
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
