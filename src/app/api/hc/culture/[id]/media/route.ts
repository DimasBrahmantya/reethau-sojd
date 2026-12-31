import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireHcMember, requireHcValidator } from "@/lib/auth/guard";
import {
  HC_DOCUMENTS_BUCKET,
  HC_DOCUMENT_SIGNED_URL_TTL_SECONDS,
  sanitizeDocumentFileName,
  validateDocumentFileMeta,
} from "@/lib/hc/governance/document-file-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import type { GovernanceAttachment } from "@/components/hc/governance/types";

const uuidSchema = z.string().uuid();

function parseAttachments(raw: unknown): GovernanceAttachment[] {
  return Array.isArray(raw) ? (raw as GovernanceAttachment[]) : [];
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireHcMember();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });
    }

    const urlObj = new URL(request.url);
    const fileId = urlObj.searchParams.get("fileId") ?? "";
    const mode = urlObj.searchParams.get("mode") === "download" ? "download" : "preview";

    const admin = createAdminClient();
    const { data: session } = await admin
      .from("hc_culture_sessions")
      .select("media_files")
      .eq("id", id)
      .maybeSingle();

    const files = parseAttachments(session?.media_files);
    const file = files.find((f) => f.id === fileId);
    if (!file) {
      return NextResponse.json({ error: "Lampiran media tidak ditemukan." }, { status: 404 });
    }

    const { data: signed, error: signError } = await admin.storage
      .from(HC_DOCUMENTS_BUCKET)
      .createSignedUrl(
        file.storage_path,
        HC_DOCUMENT_SIGNED_URL_TTL_SECONDS,
        mode === "download" ? { download: file.file_name } : undefined
      );

    if (signError || !signed?.signedUrl) {
      return NextResponse.json({ error: "Gagal membuat tautan aman." }, { status: 500 });
    }

    return NextResponse.redirect(signed.signedUrl, {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Gagal mengakses media sesi." }, { status: 500 });
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const actor = await requireHcValidator();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });
    }

    const formData = await request.formData();
    const fileEntry = formData.get("file");
    if (!(fileEntry instanceof File) || fileEntry.size <= 0) {
      return NextResponse.json({ error: "Pilih file media untuk diunggah." }, { status: 400 });
    }

    const meta = validateDocumentFileMeta({
      fileName: fileEntry.name,
      fileType: fileEntry.type,
      fileSize: fileEntry.size,
    });
    if (!meta.valid) {
      return NextResponse.json({ error: meta.error }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: session } = await admin
      .from("hc_culture_sessions")
      .select("id, status, media_files")
      .eq("id", id)
      .maybeSingle();

    if (!session) {
      return NextResponse.json({ error: "Sesi budaya tidak ditemukan." }, { status: 404 });
    }
    if (session.status === "finalized") {
      return NextResponse.json(
        { error: "Sesi budaya yang sudah difinalisasi terkunci." },
        { status: 409 }
      );
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const fileId = crypto.randomUUID();
    const token = `${Date.now()}-${crypto.randomBytes(5).toString("hex")}`;
    const safeName = sanitizeDocumentFileName(fileEntry.name);
    const storagePath = `culture-media/${id}/${token}-${safeName}`;

    const { error: uploadError } = await admin.storage
      .from(HC_DOCUMENTS_BUCKET)
      .upload(storagePath, buffer, {
        contentType: meta.normalizedMime,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        { error: `Gagal mengunggah file: ${uploadError.message}` },
        { status: 500 }
      );
    }

    const nextFiles: GovernanceAttachment[] = [
      ...parseAttachments(session.media_files),
      {
        id: fileId,
        storage_path: storagePath,
        file_name: fileEntry.name.trim(),
        mime_type: meta.normalizedMime,
        file_size: buffer.byteLength,
        uploaded_at: new Date().toISOString(),
        uploaded_by: actor.id,
      },
    ];

    const { error: updateError } = await admin
      .from("hc_culture_sessions")
      .update({ media_files: nextFiles })
      .eq("id", id);

    if (updateError) {
      await admin.storage.from(HC_DOCUMENTS_BUCKET).remove([storagePath]);
      return NextResponse.json({ error: "Gagal menyimpan metadata lampiran." }, { status: 500 });
    }

    revalidatePath(`/hc/culture/${id}`);
    return NextResponse.json(
      { message: "Lampiran media sesi berhasil diunggah.", files: nextFiles },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Terjadi kesalahan saat mengunggah media." }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireHcValidator();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "ID sesi tidak valid." }, { status: 400 });
    }
    const fileId = new URL(request.url).searchParams.get("fileId") ?? "";

    const admin = createAdminClient();
    const { data: session } = await admin
      .from("hc_culture_sessions")
      .select("id, status, media_files")
      .eq("id", id)
      .maybeSingle();

    if (!session) {
      return NextResponse.json({ error: "Sesi budaya tidak ditemukan." }, { status: 404 });
    }
    if (session.status === "finalized") {
      return NextResponse.json(
        { error: "Sesi budaya yang sudah difinalisasi terkunci." },
        { status: 409 }
      );
    }

    const files = parseAttachments(session.media_files);
    const target = files.find((f) => f.id === fileId);
    if (!target) {
      return NextResponse.json({ error: "Lampiran media tidak ditemukan." }, { status: 404 });
    }

    await admin.storage.from(HC_DOCUMENTS_BUCKET).remove([target.storage_path]);
    const nextFiles = files.filter((f) => f.id !== fileId);

    const { error: updateError } = await admin
      .from("hc_culture_sessions")
      .update({ media_files: nextFiles })
      .eq("id", id);

    if (updateError) {
      return NextResponse.json({ error: "Gagal menghapus lampiran media." }, { status: 500 });
    }

    revalidatePath(`/hc/culture/${id}`);
    return NextResponse.json({ message: "Lampiran media dihapus.", files: nextFiles });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Gagal menghapus media." }, { status: 500 });
  }
}
