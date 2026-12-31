"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthError, requireHcHead, requireHcValidator } from "@/lib/auth/guard";
import { logGovernanceAudit } from "@/lib/hc/governance/audit";
import {
  deleteGovernanceRecord,
  GovernanceError,
  saveGovernanceRecord,
  zOptDate,
  zOptText,
  zOptUuid,
  zText,
  zUuid,
} from "@/lib/hc/governance/crud";
import { createAdminClient } from "@/lib/supabase/admin";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import type { ActionResult } from "@/types/action";

function revalidateDocPaths(documentId?: string) {
  revalidatePath("/hc/documents");
  if (documentId) revalidatePath(`/hc/documents/${documentId}`);
}

const documentSchema = z.object({
  doc_code: zText("Kode dokumen", 60),
  title: zText("Judul dokumen", 200),
  description: zOptText(),
  category_id: zOptUuid(),
  department_id: zUuid("Departemen"),
  owner_profile_id: zUuid("Pemilik dokumen"),
  kpi_id: zOptUuid(),
  effective_date: zOptDate(),
  expiry_date: zOptDate(),
});

export async function saveDocumentAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  return saveGovernanceRecord({
    table: "hc_documents",
    schema: documentSchema,
    input,
    id,
    entityLabel: "Dokumen",
    revalidate: () => revalidateDocPaths(id ?? undefined),
    prepare: async (data, { id: docId }) => {
      if (docId) {
        const { data: existing } = await createAdminClient()
          .from("hc_documents")
          .select("status")
          .eq("id", docId)
          .maybeSingle();
        if (existing?.status === "archived") {
          throw new GovernanceError(
            "Dokumen yang sudah diarsipkan terkunci dan tidak dapat diubah."
          );
        }
      }
      if (data.effective_date && data.expiry_date && data.expiry_date < data.effective_date) {
        throw new GovernanceError("Tanggal kedaluwarsa tidak boleh sebelum tanggal berlaku.");
      }
      return {};
    },
  });
}

export async function deleteDocumentAction(id: string): Promise<ActionResult> {
  const { data: existing } = await createAdminClient()
    .from("hc_documents")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  if (existing?.status === "archived") {
    return {
      success: false,
      error: "Dokumen yang sudah diarsipkan tidak dapat dihapus.",
    };
  }
  return deleteGovernanceRecord({
    table: "hc_documents",
    id,
    entityLabel: "Dokumen",
    revalidate: () => revalidateDocPaths(),
  });
}

const versionSchema = z.object({
  document_id: zUuid("Dokumen"),
  version_number: zText("Nomor versi", 20),
  file_name: zOptText(200),
  file_url: z
    .string()
    .trim()
    .url("Tautan file harus berupa URL yang valid.")
    .nullable()
    .optional()
    .transform((v) => v || null),
  change_notes: zOptText(),
});

export async function saveDocumentVersionAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  const documentId = String(input.document_id ?? "");
  return saveGovernanceRecord({
    table: "hc_document_versions",
    schema: versionSchema,
    input,
    id,
    entityLabel: "Versi dokumen",
    revalidate: () => revalidateDocPaths(documentId),
    insertOnly: (actor) => ({ uploaded_by: actor.id }),
    after: async (row) => {
      // A new version needs a fresh review cycle unless the document is archived.
      if (!id) {
        await createAdminClient()
          .from("hc_documents")
          .update({ status: "draft" })
          .eq("id", String(row.document_id))
          .neq("status", "archived");
      }
    },
  });
}

export async function deleteDocumentVersionAction(
  id: string,
  documentId: string
): Promise<ActionResult> {
  const admin = createAdminClient();
  const [verRes, docRes] = await Promise.all([
    admin
      .from("hc_document_versions")
      .select("approved_at")
      .eq("id", id)
      .maybeSingle(),
    admin.from("hc_documents").select("status").eq("id", documentId).maybeSingle(),
  ]);
  if (docRes.data?.status === "archived") {
    return {
      success: false,
      error: "Dokumen yang sudah diarsipkan terkunci.",
    };
  }
  if (verRes.data?.approved_at) {
    return {
      success: false,
      error: "Versi yang sudah disetujui tidak dapat dihapus (append-only).",
    };
  }
  return deleteGovernanceRecord({
    table: "hc_document_versions",
    id,
    entityLabel: "Versi dokumen",
    revalidate: () => revalidateDocPaths(documentId),
  });
}

/** HC Head archives a document, locking it from further edits or version uploads. */
export async function archiveDocumentAction(
  documentId: string
): Promise<ActionResult> {
  try {
    const actor = await requireHcHead();
    if (!z.string().uuid().safeParse(documentId).success) {
      return { success: false, error: "ID dokumen tidak valid." };
    }
    const admin = createAdminClient();
    const { data: doc } = await admin
      .from("hc_documents")
      .select("id, doc_code, title, status")
      .eq("id", documentId)
      .maybeSingle();
    if (!doc) return { success: false, error: "Dokumen tidak ditemukan." };
    if (doc.status === "archived") {
      return { success: false, error: "Dokumen sudah berstatus diarsipkan." };
    }

    const { error } = await admin
      .from("hc_documents")
      .update({ status: "archived" })
      .eq("id", documentId);
    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal mengarsipkan dokumen."),
      };
    }

    await logGovernanceAudit({
      entityType: "document",
      entityId: documentId,
      action: "archived",
      summary: `Mengarsipkan dokumen ${doc.doc_code} — ${doc.title}.`,
      actorId: actor.id,
    });

    revalidateDocPaths(documentId);
    revalidatePath("/hc");
    return { success: true, message: "Dokumen berhasil diarsipkan dan dikunci." };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return { success: false, error: "Terjadi kesalahan saat mengarsipkan dokumen." };
  }
}

async function latestVersion(documentId: string) {
  const { data } = await createAdminClient()
    .from("hc_document_versions")
    .select("id, version_number")
    .eq("document_id", documentId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

/** Draft / rejected document -> in_review. Requires at least one version. */
export async function submitDocumentForReviewAction(
  documentId: string
): Promise<ActionResult> {
  try {
    await requireHcValidator();
    if (!z.string().uuid().safeParse(documentId).success) {
      return { success: false, error: "ID dokumen tidak valid." };
    }
    if (!(await latestVersion(documentId))) {
      return {
        success: false,
        error: "Tambahkan minimal satu versi dokumen sebelum diajukan review.",
      };
    }
    const { data, error } = await createAdminClient()
      .from("hc_documents")
      .update({ status: "in_review" })
      .eq("id", documentId)
      .in("status", ["draft", "rejected"])
      .select("id")
      .maybeSingle();
    if (error) {
      return { success: false, error: mapPostgresError(error, "Gagal mengajukan review.") };
    }
    if (!data) {
      return { success: false, error: "Hanya dokumen Draft atau Ditolak yang bisa diajukan review." };
    }
    revalidateDocPaths(documentId);
    return { success: true, message: "Dokumen diajukan untuk review HC Head." };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return { success: false, error: "Terjadi kesalahan saat mengajukan review." };
  }
}

/** HC Head approves / rejects the latest version of an in_review document. */
export async function decideDocumentAction(
  documentId: string,
  decision: "approved" | "rejected",
  comment: string | null
): Promise<ActionResult> {
  try {
    const actor = await requireHcHead();
    if (!z.string().uuid().safeParse(documentId).success) {
      return { success: false, error: "ID dokumen tidak valid." };
    }
    const trimmed = comment?.trim() || null;
    if (decision === "rejected" && !trimmed) {
      return { success: false, error: "Alasan penolakan wajib diisi." };
    }

    const admin = createAdminClient();
    const { data: doc } = await admin
      .from("hc_documents")
      .select("id, doc_code, title, status, effective_date")
      .eq("id", documentId)
      .maybeSingle();
    if (!doc) return { success: false, error: "Dokumen tidak ditemukan." };
    if (doc.status !== "in_review") {
      return { success: false, error: "Dokumen tidak sedang dalam status review." };
    }

    const version = await latestVersion(documentId);
    if (!version) return { success: false, error: "Dokumen belum memiliki versi." };

    const now = new Date().toISOString();
    const { error: approvalError } = await admin.from("hc_document_approvals").insert({
      document_version_id: version.id,
      approver_profile_id: actor.id,
      decision,
      comment: trimmed,
      decided_at: now,
    });
    if (approvalError) {
      return { success: false, error: mapPostgresError(approvalError, "Gagal menyimpan keputusan.") };
    }

    if (decision === "approved") {
      await admin
        .from("hc_document_versions")
        .update({ approved_by: actor.id, approved_at: now })
        .eq("id", version.id);
    }
    await admin
      .from("hc_documents")
      .update(
        decision === "approved"
          ? {
              status: "approved",
              current_version: version.version_number,
              effective_date: doc.effective_date ?? now.slice(0, 10),
            }
          : { status: "rejected" }
      )
      .eq("id", documentId);

    await logGovernanceAudit({
      entityType: "document",
      entityId: documentId,
      action: decision,
      summary:
        decision === "approved"
          ? `Menyetujui dokumen ${doc.doc_code} (${version.version_number}).`
          : `Menolak dokumen ${doc.doc_code} (${version.version_number}).`,
      actorId: actor.id,
    });

    revalidateDocPaths(documentId);
    revalidatePath("/hc");
    return {
      success: true,
      message: decision === "approved" ? "Dokumen disetujui." : "Dokumen ditolak.",
    };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return { success: false, error: "Terjadi kesalahan saat memproses keputusan." };
  }
}
