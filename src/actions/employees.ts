"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  createEmployeeSchema,
  deleteEmployeeSchema,
  updateEmployeeSchema,
  type CreateEmployeeInput,
  type DeleteEmployeeInput,
  type UpdateEmployeeInput,
} from "@/lib/validators/positions";
import type { ActionResult } from "@/types/action";

function revalidateMasterPaths() {
  revalidatePath("/");
  revalidatePath("/positions");
  revalidatePath("/employees");
  revalidatePath("/org-chart");
  revalidatePath("/job-descriptions");
}

export async function createEmployeeAction(
  input: CreateEmployeeInput
): Promise<ActionResult<{ id: string; fullName: string }>> {
  try {
    const admin = await requireAdmin();
    const parsed = createEmployeeSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data pemegang jabatan tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("employees")
      .insert({
        position_id: parsed.data.positionId,
        employee_code: parsed.data.employeeCode,
        full_name: parsed.data.fullName,
        created_by: admin.id,
        updated_by: admin.id,
      })
      .select("id, employee_code, full_name")
      .single();

    if (error || !data) {
      return {
        success: false,
        error:
          error?.code === "23505"
            ? `ID Karyawan "${parsed.data.employeeCode}" sudah digunakan oleh karyawan lain.`
            : mapPostgresError(error, "Gagal menambahkan pemegang jabatan."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: `Pemegang jabatan "${data.full_name}" berhasil ditambahkan.`,
      data: { id: data.id, fullName: data.full_name },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menambahkan pemegang jabatan.",
    };
  }
}

export async function updateEmployeeAction(
  input: UpdateEmployeeInput
): Promise<ActionResult<{ id: string; fullName: string }>> {
  try {
    const admin = await requireAdmin();
    const parsed = updateEmployeeSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan pemegang jabatan tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("employees")
      .update({
        position_id: parsed.data.positionId,
        employee_code: parsed.data.employeeCode,
        full_name: parsed.data.fullName,
        updated_by: admin.id,
      })
      .eq("id", parsed.data.id)
      .select("id, employee_code, full_name")
      .single();

    if (error || !data) {
      return {
        success: false,
        error:
          error?.code === "23505"
            ? `ID Karyawan "${parsed.data.employeeCode}" sudah digunakan oleh karyawan lain.`
            : mapPostgresError(error, "Gagal memperbarui pemegang jabatan."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: `Pemegang jabatan "${data.full_name}" berhasil diperbarui.`,
      data: { id: data.id, fullName: data.full_name },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memperbarui pemegang jabatan.",
    };
  }
}

export async function deleteEmployeeAction(
  input: DeleteEmployeeInput
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const parsed = deleteEmployeeSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID pemegang jabatan tidak valid." };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("employees")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus pemegang jabatan."),
      };
    }

    revalidateMasterPaths();
    return {
      success: true,
      message: "Pemegang jabatan berhasil dihapus.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menghapus pemegang jabatan.",
    };
  }
}
