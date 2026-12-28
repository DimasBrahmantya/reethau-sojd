"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  updateCompanySettingsSchema,
  type UpdateCompanySettingsInput,
} from "@/lib/validators/export";
import type { ActionResult } from "@/types/action";

export async function updateCompanySettingsAction(
  input: UpdateCompanySettingsInput
): Promise<ActionResult> {
  try {
    const admin = await requireAdmin();
    const parsed = updateCompanySettingsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Konfigurasi branding tidak valid. Periksa kembali kolom yang diisi.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("company_settings")
      .update({
        company_name: parsed.data.companyName,
        address: parsed.data.address,
        primary_color: parsed.data.primaryColor,
        prepared_by: parsed.data.preparedBy,
        reviewed_by: parsed.data.reviewedBy,
        approved_by: parsed.data.approvedBy,
        document_code_prefix: parsed.data.documentCodePrefix,
        so_version: parsed.data.soVersion,
        so_effective_date: parsed.data.soEffectiveDate,
        standard_hse_clause: parsed.data.standardHseClause,
        updated_by: admin.id,
      })
      .eq("id", 1);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(
          error,
          "Gagal menyimpan konfigurasi branding perusahaan."
        ),
      };
    }

    revalidatePath("/export");
    revalidatePath("/");

    return {
      success: true,
      message: "Konfigurasi branding & penanda tangan berhasil disimpan.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan konfigurasi branding.",
    };
  }
}
