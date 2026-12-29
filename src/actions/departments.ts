"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  createDepartmentSchema,
  deleteDepartmentSchema,
  updateDepartmentSchema,
  type CreateDepartmentInput,
  type DeleteDepartmentInput,
  type UpdateDepartmentInput,
} from "@/lib/validators/departments";
import type { ActionResult } from "@/types/action";

function revalidateMasterPaths() {
  revalidatePath("/");
  revalidatePath("/departments");
  revalidatePath("/positions");
  revalidatePath("/org-chart");
  revalidatePath("/job-descriptions");
}

export async function createDepartmentAction(
  input: CreateDepartmentInput
): Promise<ActionResult<{ id: string; name: string }>> {
  try {
    const admin = await requireAdmin();
    const parsed = createDepartmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data divisi tidak valid. Periksa kembali kolom yang diisi.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();

    // Case-insensitive duplicate check for a clear error message
    const { data: existing } = await supabase
      .from("departments")
      .select("id, name")
      .ilike("name", parsed.data.name);

    const isDuplicate = (existing ?? []).some(
      (d) => d.name.trim().toLowerCase() === parsed.data.name.toLowerCase()
    );
    if (isDuplicate) {
      return {
        success: false,
        error: `Divisi "${parsed.data.name}" sudah terdaftar.`,
        fieldErrors: { name: ["Nama divisi tidak boleh duplikat."] },
      };
    }

    const { data, error } = await supabase
      .from("departments")
      .insert({
        code: parsed.data.code,
        name: parsed.data.name,
        unit_type: parsed.data.unitType,
        parent_id: parsed.data.parentId,
        description: parsed.data.description,
        created_by: admin.id,
        updated_by: admin.id,
      })
      .select("id, name")
      .single();

    if (error || !data) {
      return {
        success: false,
        error:
          error?.code === "23505"
            ? `Nama atau kode divisi "${parsed.data.code ?? parsed.data.name}" sudah terdaftar.`
            : mapPostgresError(error, "Gagal menambahkan divisi baru."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: `Divisi "${data.name}" berhasil ditambahkan.`,
      data,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menyimpan divisi." };
  }
}

export async function updateDepartmentAction(
  input: UpdateDepartmentInput
): Promise<ActionResult<{ id: string; name: string }>> {
  try {
    const admin = await requireAdmin();
    const parsed = updateDepartmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan divisi tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();

    const { data: existing } = await supabase
      .from("departments")
      .select("id, name")
      .neq("id", parsed.data.id)
      .ilike("name", parsed.data.name);

    const isDuplicate = (existing ?? []).some(
      (d) => d.name.trim().toLowerCase() === parsed.data.name.toLowerCase()
    );
    if (isDuplicate) {
      return {
        success: false,
        error: `Divisi "${parsed.data.name}" sudah digunakan oleh divisi lain.`,
        fieldErrors: { name: ["Nama divisi tidak boleh duplikat."] },
      };
    }

    if (parsed.data.parentId && parsed.data.parentId === parsed.data.id) {
      return {
        success: false,
        error: "Unit tidak boleh menjadi induk bagi dirinya sendiri.",
        fieldErrors: { parentId: ["Induk unit tidak boleh unit ini sendiri."] },
      };
    }

    const { data, error } = await supabase
      .from("departments")
      .update({
        code: parsed.data.code,
        name: parsed.data.name,
        unit_type: parsed.data.unitType,
        parent_id: parsed.data.parentId,
        description: parsed.data.description,
        updated_by: admin.id,
      })
      .eq("id", parsed.data.id)
      .select("id, name")
      .single();

    if (error || !data) {
      return {
        success: false,
        error:
          error?.code === "23505"
            ? `Nama atau kode divisi "${parsed.data.code ?? parsed.data.name}" sudah terdaftar.`
            : mapPostgresError(error, "Gagal memperbarui data divisi."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: `Divisi "${data.name}" berhasil diperbarui.`,
      data,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat memperbarui divisi." };
  }
}

export async function deleteDepartmentAction(
  input: DeleteDepartmentInput
): Promise<ActionResult<{ blockedByPositions?: number }>> {
  try {
    await requireAdmin();
    const parsed = deleteDepartmentSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID divisi tidak valid." };
    }

    const supabase = await createClient();

    // Pre-check referencing positions to give an informative RESTRICT error
    const { count: posCount } = await supabase
      .from("positions")
      .select("id", { count: "exact", head: true })
      .eq("department_id", parsed.data.id);

    if ((posCount ?? 0) > 0) {
      return {
        success: false,
        error: `Divisi ini tidak dapat dihapus karena masih digunakan oleh ${posCount} jabatan aktif. Pindahkan atau hapus jabatan terkait terlebih dahulu.`,
      };
    }

    const { error } = await supabase
      .from("departments")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error:
          error.code === "23503"
            ? "Divisi ini tidak dapat dihapus karena masih digunakan oleh jabatan aktif."
            : mapPostgresError(error, "Gagal menghapus divisi."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: "Divisi berhasil dihapus.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menghapus divisi." };
  }
}
