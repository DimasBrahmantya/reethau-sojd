import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireHcValidator } from "@/lib/auth/guard";
import {
  buildDocumentStoragePath,
  HC_DOCUMENTS_BUCKET,
  validateDocumentFileMeta,
} from "@/lib/hc/governance/document-file-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { mapPostgresError } from "@/lib/utils/postgres-errors";

const uuidSchema = z.string().uuid();

export async function POST(request: Request) {
  try {
    const actor = await requireHcValidator();

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Permintaan harus menggunakan multipart/form-data." },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const documentId = String(formData.get("documentId") ?? "").trim();
    const versionNumber = String(formData.get("versionNumber") ?? "").trim();
    const changeNotesRaw = String(formData.get("changeNotes") ?? "").trim();
    const fileUrlRaw = String(formData.get("fileUrl") ?? "").trim();
    const fileEntry = formData.get("file");

    if (!uuidSchema.safeParse(documentId).success) {
      return NextResponse.json({ error: "documentId tidak valid." }, { status: 400 });
    }
    if (!versionNumber || versionNumber.length > 20) {
      return NextResponse.json(
        { error: "Nomor versi wajib diisi (maksimal 20 karakter)." },
        { status: 400 }
      );
    }

    const hasFile = fileEntry instanceof File && fileEntry.size > 0;
    let fileUrl: string | null = null;
    if (!hasFile && fileUrlRaw) {
      const urlCheck = z.string().url().safeParse(fileUrlRaw);
      if (!urlCheck.success) {
        return NextResponse.json(
          { error: "Tautan file harus berupa URL yang valid." },
          { status: 400 }
        );
      }
      fileUrl = urlCheck.data;
    }

    if (!hasFile && !fileUrl) {
      return NextResponse.json(
        { error: "Unggah file dokumen atau isi tautan URL eksternal." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: doc, error: docError } = await admin
      .from("hc_documents")
      .select("id, status")
      .eq("id", documentId)
      .maybeSingle();

    if (docError || !doc) {
      return NextResponse.json({ error: "Dokumen tidak ditemukan." }, { status: 404 });
    }
    if (doc.status === "archived") {
      return NextResponse.json(
        { error: "Dokumen yang sudah diarsipkan terkunci dan tidak dapat ditambah versi baru." },
        { status: 409 }
      );
    }

    let storagePath: string | null = null;
    let fileName: string | null = null;
    let mimeType: string | null = null;
    let fileSize: number | null = null;

    if (hasFile) {
      const metaCheck = validateDocumentFileMeta({
        fileName: fileEntry.name,
        fileType: fileEntry.type,
        fileSize: fileEntry.size,
      });
      if (!metaCheck.valid) {
        return NextResponse.json({ error: metaCheck.error }, { status: 400 });
      }

      const buffer = Buffer.from(await fileEntry.arrayBuffer());
      if (buffer.byteLength <= 0 || buffer.byteLength !== fileEntry.size) {
        return NextResponse.json(
          { error: `File "${fileEntry.name}" tidak valid atau kosong.` },
          { status: 400 }
        );
      }

      const uniqueToken = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
      storagePath = buildDocumentStoragePath({
        documentId,
        versionNumber,
        fileName: fileEntry.name,
        uniqueToken,
      });
      fileName = fileEntry.name.trim();
      mimeType = metaCheck.normalizedMime;
      fileSize = buffer.byteLength;

      const { error: uploadError } = await admin.storage
        .from(HC_DOCUMENTS_BUCKET)
        .upload(storagePath, buffer, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadError) {
        return NextResponse.json(
          { error: `Gagal mengunggah file ke penyimpanan privat: ${uploadError.message}` },
          { status: 500 }
        );
      }
    }

    const { data: row, error: dbError } = await admin
      .from("hc_document_versions")
      .insert({
        document_id: documentId,
        version_number: versionNumber,
        file_name: fileName,
        file_url: fileUrl,
        storage_path: storagePath,
        mime_type: mimeType,
        file_size: fileSize,
        change_notes: changeNotesRaw || null,
        uploaded_by: actor.id,
      })
      .select("*")
      .single();

    if (dbError || !row) {
      if (storagePath) {
        await admin.storage.from(HC_DOCUMENTS_BUCKET).remove([storagePath]);
      }
      return NextResponse.json(
        { error: mapPostgresError(dbError, "Gagal menyimpan versi dokumen.") },
        { status: 500 }
      );
    }

    // Reset document status to draft for a fresh review cycle unless archived.
    await admin
      .from("hc_documents")
      .update({ status: "draft" })
      .eq("id", documentId)
      .neq("status", "archived");

    revalidatePath("/hc/documents");
    revalidatePath(`/hc/documents/${documentId}`);

    return NextResponse.json(
      { message: `Versi ${versionNumber} berhasil diunggah.`, version: row },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat mengunggah versi dokumen." },
      { status: 500 }
    );
  }
}
