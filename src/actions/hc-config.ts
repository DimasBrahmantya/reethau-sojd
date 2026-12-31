"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthError, requireHcHead } from "@/lib/auth/guard";
import { logGovernanceAudit } from "@/lib/hc/governance/audit";
import { zOptText, zText } from "@/lib/hc/governance/crud";
import { createAdminClient } from "@/lib/supabase/admin";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import type { ActionResult } from "@/types/action";

function revalidateConfigPaths() {
  revalidatePath("/hc/settings");
  revalidatePath("/hc/kpi");
  revalidatePath("/hc/documents");
  revalidatePath("/hc/culture");
  revalidatePath("/hc");
}

const activeStatusSchema = z.enum(["active", "inactive"], {
  error: "Status tidak valid.",
});

const kpiUnitSchema = z.object({
  name: zText("Nama satuan", 60),
  symbol: zOptText(20),
  description: zOptText(300),
  status: activeStatusSchema.default("active"),
});

export async function saveKpiUnitAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = kpiUnitSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data satuan KPI tidak valid.",
      };
    }

    const payload = {
      name: parsed.data.name,
      symbol: parsed.data.symbol,
      description: parsed.data.description,
      is_active: parsed.data.status === "active",
    };

    const admin = createAdminClient();
    const query = id
      ? admin.from("hc_kpi_units").update(payload).eq("id", id)
      : admin.from("hc_kpi_units").insert(payload);

    const { error } = await query;
    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menyimpan satuan KPI."),
      };
    }

    revalidateConfigPaths();
    return { success: true, message: "Satuan KPI berhasil disimpan." };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return { success: false, error: "Terjadi kesalahan saat menyimpan satuan KPI." };
  }
}

export async function deleteKpiUnitAction(id: string): Promise<ActionResult> {
  try {
    await requireHcHead();
    if (!z.string().uuid().safeParse(id).success) {
      return { success: false, error: "ID satuan KPI tidak valid." };
    }
    const { error } = await createAdminClient()
      .from("hc_kpi_units")
      .delete()
      .eq("id", id);
    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus satuan KPI."),
      };
    }
    revalidateConfigPaths();
    return { success: true, message: "Satuan KPI berhasil dihapus." };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return { success: false, error: "Terjadi kesalahan saat menghapus satuan KPI." };
  }
}

const documentCategorySchema = z.object({
  name: zText("Nama kategori", 60),
  description: zOptText(300),
  status: activeStatusSchema.default("active"),
});

export async function saveDocumentCategoryAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = documentCategorySchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data kategori dokumen tidak valid.",
      };
    }

    const payload = {
      name: parsed.data.name,
      description: parsed.data.description,
      is_active: parsed.data.status === "active",
    };

    const admin = createAdminClient();
    const query = id
      ? admin.from("hc_document_categories").update(payload).eq("id", id)
      : admin.from("hc_document_categories").insert(payload);

    const { error } = await query;
    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menyimpan kategori dokumen."),
      };
    }

    revalidateConfigPaths();
    return { success: true, message: "Kategori dokumen berhasil disimpan." };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan kategori dokumen.",
    };
  }
}

export async function deleteDocumentCategoryAction(
  id: string
): Promise<ActionResult> {
  try {
    await requireHcHead();
    if (!z.string().uuid().safeParse(id).success) {
      return { success: false, error: "ID kategori dokumen tidak valid." };
    }
    const { error } = await createAdminClient()
      .from("hc_document_categories")
      .delete()
      .eq("id", id);
    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus kategori dokumen."),
      };
    }
    revalidateConfigPaths();
    return { success: true, message: "Kategori dokumen berhasil dihapus." };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return {
      success: false,
      error: "Terjadi kesalahan saat menghapus kategori dokumen.",
    };
  }
}

const governanceSettingsSchema = z.object({
  culture_values: zText("Daftar nilai budaya", 500),
  culture_session_week: z.enum(["1", "2", "3", "4"], {
    error: "Minggu Culture Session harus 1-4.",
  }),
  kpi_review_week: z.enum(["1", "2", "3", "4"], {
    error: "Minggu KPI Review harus 1-4.",
  }),
});

export async function saveGovernanceSettingsAction(input: {
  culture_values: string;
  culture_session_week: string;
  kpi_review_week: string;
}): Promise<ActionResult> {
  try {
    const actor = await requireHcHead();
    const parsed = governanceSettingsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Pengaturan tidak valid.",
      };
    }

    const normalizedValues = parsed.data.culture_values
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean)
      .join(", ");

    const rows = [
      {
        key: "culture_values",
        value: normalizedValues,
        description: "Daftar nilai budaya Reethau (pisahkan dengan koma)",
        updated_by: actor.id,
      },
      {
        key: "culture_session_week",
        value: parsed.data.culture_session_week,
        description: "Minggu pelaksanaan rutin Culture Session setiap bulan (1-4)",
        updated_by: actor.id,
      },
      {
        key: "kpi_review_week",
        value: parsed.data.kpi_review_week,
        description: "Minggu pelaksanaan rutin Cross-Dept KPI Review setiap bulan (1-4)",
        updated_by: actor.id,
      },
    ];

    const { error } = await createAdminClient()
      .from("hc_governance_settings")
      .upsert(rows, { onConflict: "key" });

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menyimpan pengaturan governance."),
      };
    }

    await logGovernanceAudit({
      entityType: "settings",
      action: "update_governance_settings",
      summary: `Memperbarui pengaturan nilai budaya & jadwal rutin (Culture W${parsed.data.culture_session_week}, KPI Review W${parsed.data.kpi_review_week}).`,
      actorId: actor.id,
    });

    revalidateConfigPaths();
    return { success: true, message: "Pengaturan umum governance berhasil disimpan." };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan pengaturan governance.",
    };
  }
}
