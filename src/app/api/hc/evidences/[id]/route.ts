import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcHeadAccess } from "@/lib/auth/roles";
import {
  HC_EVIDENCE_BUCKET,
  HC_EVIDENCE_SIGNED_URL_TTL_SECONDS,
} from "@/lib/hc/evidence-rules";
import { createClient } from "@/lib/supabase/server";

const uuidSchema = z.string().uuid();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireHcMember();
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: "ID bukti tidak valid." },
        { status: 400 }
      );
    }

    const urlObj = new URL(request.url);
    const mode = urlObj.searchParams.get("mode") === "download" ? "download" : "preview";
    const format = urlObj.searchParams.get("format");

    const supabase = await createClient();
    const { data: evidence, error } = await supabase
      .from("hc_activity_evidences")
      .select("id, file_name, file_type, file_size, storage_path")
      .eq("id", id)
      .maybeSingle();

    if (error || !evidence) {
      return NextResponse.json(
        { error: "File bukti tidak ditemukan." },
        { status: 404 }
      );
    }

    const { data: signed, error: signError } = await supabase.storage
      .from(HC_EVIDENCE_BUCKET)
      .createSignedUrl(
        evidence.storage_path,
        HC_EVIDENCE_SIGNED_URL_TTL_SECONDS,
        mode === "download" ? { download: evidence.file_name } : undefined
      );

    if (signError || !signed?.signedUrl) {
      return NextResponse.json(
        { error: "Gagal membuat tautan aman (signed URL) untuk file bukti." },
        { status: 500 }
      );
    }

    if (format === "json") {
      return NextResponse.json(
        {
          id: evidence.id,
          url: signed.signedUrl,
          fileName: evidence.file_name,
          fileType: evidence.file_type,
          fileSize: evidence.file_size,
          mode,
          expiresIn: HC_EVIDENCE_SIGNED_URL_TTL_SECONDS,
        },
        {
          status: 200,
          headers: { "Cache-Control": "no-store" },
        }
      );
    }

    return NextResponse.redirect(signed.signedUrl, {
      status: 302,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Gagal mengakses file bukti." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireHcMember();
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      return NextResponse.json(
        { error: "ID bukti tidak valid." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data: evidence, error } = await supabase
      .from("hc_activity_evidences")
      .select("id, storage_path, uploaded_by")
      .eq("id", id)
      .maybeSingle();

    if (error || !evidence) {
      return NextResponse.json(
        { error: "File bukti tidak ditemukan." },
        { status: 404 }
      );
    }

    const isHead = isHcHeadAccess(user.role, user.hcRole);
    if (evidence.uploaded_by !== user.id && !isHead) {
      return NextResponse.json(
        {
          error:
            "Akses ditolak. Hanya pengunggah atau HC Head yang dapat menghapus file bukti.",
        },
        { status: 403 }
      );
    }

    await supabase.storage
      .from(HC_EVIDENCE_BUCKET)
      .remove([evidence.storage_path]);

    const { error: deleteError } = await supabase
      .from("hc_activity_evidences")
      .delete()
      .eq("id", id);

    if (deleteError) {
      return NextResponse.json(
        { error: "Gagal menghapus catatan file bukti." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { message: "File bukti berhasil dihapus." },
      { status: 200 }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Gagal menghapus file bukti." },
      { status: 500 }
    );
  }
}