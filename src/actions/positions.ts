"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  createPositionSchema,
  deletePositionSchema,
  updatePositionSchema,
  type CreatePositionInput,
  type DeletePositionInput,
  type UpdatePositionInput,
} from "@/lib/validators/positions";
import type { ActionResult } from "@/types/action";

function revalidateMasterPaths() {
  revalidatePath("/");
  revalidatePath("/departments");
  revalidatePath("/positions");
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
        name: parsed.data.name,
        department_id: parsed.data.departmentId,
        parent_position_id: parsed.data.parentPositionId,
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
        name: parsed.data.name,
        department_id: parsed.data.departmentId,
        parent_position_id: parsed.data.parentPositionId,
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
