"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthError, requireHcHead } from "@/lib/auth/guard";
import { zOptText, zText } from "@/lib/hc/governance/crud";
import { createAdminClient } from "@/lib/supabase/admin";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import type { ActionResult } from "@/types/action";

function revalidateConfigPaths() {
  revalidatePath("/hc/settings");
  revalidatePath("/hc/kpi");
  revalidatePath("/hc/documents");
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
