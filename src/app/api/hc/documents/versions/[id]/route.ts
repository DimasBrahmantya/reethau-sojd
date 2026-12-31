import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireHcMember, requireHcValidator } from "@/lib/auth/guard";
import {
  HC_DOCUMENTS_BUCKET,
  HC_DOCUMENT_SIGNED_URL_TTL_SECONDS,
} from "@/lib/hc/governance/document-file-rules";
import { createAdminClient } from "@/lib/supabase/admin";

const uuidSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireHcMember();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "ID versi tidak valid." }, { status: 400 });
    }

    const urlObj = new URL(request.url);
    const mode = urlObj.searchParams.get("mode") === "download" ? "download" : "preview";

    const admin = createAdminClient();
    const { data: version, error } = await admin
      .from("hc_document_versions")
      .select("id, file_name, file_url, storage_path")
      .eq("id", id)
      .maybeSingle();

    if (error || !version) {
      return NextResponse.json({ error: "Versi dokumen tidak ditemukan." }, { status: 404 });
    }

    if (version.storage_path) {
      const { data: signed, error: signError } = await admin.storage
        .from(HC_DOCUMENTS_BUCKET)
        .createSignedUrl(
          version.storage_path,
          HC_DOCUMENT_SIGNED_URL_TTL_SECONDS,
          mode === "download" && version.file_name
            ? { download: version.file_name }
            : undefined
        );

      if (signError || !signed?.signedUrl) {
        return NextResponse.json(
          { error: "Gagal membuat tautan aman untuk file dokumen." },
          { status: 500 }
        );
      }

      return NextResponse.redirect(signed.signedUrl, {
        status: 302,
        headers: { "Cache-Control": "no-store" },
      });
    }

    if (version.file_url) {
      return NextResponse.redirect(version.file_url, {
        status: 302,
        headers: { "Cache-Control": "no-store" },
      });
    }

    return NextResponse.json(
      { error: "Versi ini tidak memiliki file atau tautan." },
      { status: 404 }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Gagal mengakses file dokumen." }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireHcValidator();
    const { id } = await context.params;
    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json({ error: "ID versi tidak valid." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: version, error } = await admin
      .from("hc_document_versions")
      .select("id, document_id, storage_path, approved_at")
      .eq("id", id)
      .maybeSingle();

    if (error || !version) {
      return NextResponse.json({ error: "Versi dokumen tidak ditemukan." }, { status: 404 });
    }

    if (version.approved_at) {
      return NextResponse.json(
        { error: "Versi yang sudah disetujui tidak dapat dihapus (append-only)." },
        { status: 409 }
      );
    }

    const { data: parentDoc } = await admin
      .from("hc_documents")
      .select("status")
      .eq("id", version.document_id)
      .maybeSingle();

    if (parentDoc?.status === "archived") {
      return NextResponse.json(
        { error: "Dokumen yang sudah diarsipkan terkunci dan versinya tidak dapat dihapus." },
        { status: 409 }
      );
    }

    if (version.storage_path) {
      await admin.storage.from(HC_DOCUMENTS_BUCKET).remove([version.storage_path]);
    }

    const { error: delError } = await admin
      .from("hc_document_versions")
      .delete()
      .eq("id", id);

    if (delError) {
      return NextResponse.json({ error: "Gagal menghapus versi dokumen." }, { status: 500 });
    }

    revalidatePath("/hc/documents");
    revalidatePath(`/hc/documents/${version.document_id}`);

    return NextResponse.json({ message: "Versi dokumen berhasil dihapus." });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.statusCode });
    }
    return NextResponse.json({ error: "Gagal menghapus versi dokumen." }, { status: 500 });
  }
}
