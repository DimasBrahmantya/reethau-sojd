import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcValidatorAccess } from "@/lib/auth/roles";
import {
  buildEvidenceStoragePath,
  HC_EVIDENCE_BUCKET,
  HC_EVIDENCE_MAX_FILES_PER_UPLOAD,
  validateEvidenceFileMeta,
  verifyEvidenceMagicBytes,
  type HcEvidenceMimeType,
} from "@/lib/hc/evidence-rules";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";

const uuidSchema = z.string().uuid();

export async function POST(request: Request) {
  try {
    const user = await requireHcMember();

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("multipart/form-data")) {
      return NextResponse.json(
        { error: "Permintaan harus menggunakan multipart/form-data." },
        { status: 400 }
      );
    }

    const formData = await request.formData();
    const rawActivityId = formData.get("activityId");
    const rawUpdateId = formData.get("activityUpdateId");

    if (typeof rawActivityId !== "string" || !uuidSchema.safeParse(rawActivityId).success) {
      return NextResponse.json(
        { error: "activityId tidak valid." },
        { status: 400 }
      );
    }

    let activityUpdateId: string | null = null;
    if (typeof rawUpdateId === "string" && rawUpdateId.trim().length > 0) {
      if (!uuidSchema.safeParse(rawUpdateId).success) {
        return NextResponse.json(
          { error: "activityUpdateId tidak valid." },
          { status: 400 }
        );
      }
      activityUpdateId = rawUpdateId;
    }

    const fileEntries = [
      ...formData.getAll("files"),
      ...formData.getAll("file"),
    ].filter((entry): entry is File => entry instanceof File && entry.size >= 0);

    if (fileEntries.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal satu file bukti untuk diunggah." },
        { status: 400 }
      );
    }

    if (fileEntries.length > HC_EVIDENCE_MAX_FILES_PER_UPLOAD) {
      return NextResponse.json(
        {
          error: `Maksimal ${HC_EVIDENCE_MAX_FILES_PER_UPLOAD} file dalam satu kali unggah.`,
        },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    // Verify activity exists and user is authorized (assigned PIC or HC Validator)
    const { data: activity, error: actError } = await supabase
      .from("hc_activities")
      .select("id, pic_profile_id")
      .eq("id", rawActivityId)
      .maybeSingle();

    if (actError || !activity) {
      return NextResponse.json(
        { error: "Aktivitas tidak ditemukan." },
        { status: 404 }
      );
    }

    const isValidator = isHcValidatorAccess(user.role, user.hcRole);
    const isAssignedPic = activity.pic_profile_id === user.id;

    if (!isAssignedPic && !isValidator) {
      return NextResponse.json(
        {
          error:
            "Akses ditolak. Hanya PIC aktivitas atau Supervisor/HC Head yang dapat mengunggah file bukti.",
        },
        { status: 403 }
      );
    }

    if (activityUpdateId) {
      const { data: upd, error: updError } = await supabase
        .from("hc_activity_updates")
        .select("id, activity_id, submitted_by")
        .eq("id", activityUpdateId)
        .maybeSingle();

      if (updError || !upd || upd.activity_id !== activity.id) {
        return NextResponse.json(
          { error: "Kiriman update progres tidak ditemukan pada aktivitas ini." },
          { status: 404 }
        );
      }

      if (upd.submitted_by !== user.id && !isValidator) {
        return NextResponse.json(
          { error: "Anda tidak memiliki izin melampirkan bukti ke kiriman ini." },
          { status: 403 }
        );
      }
    }

    // Strict server-side validation for ALL files before uploading any
    const validatedFiles: Array<{
      file: File;
      buffer: Buffer;
      normalizedMime: HcEvidenceMimeType;
    }> = [];

    for (const file of fileEntries) {
      const metaCheck = validateEvidenceFileMeta({
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
      });

      if (!metaCheck.valid) {
        return NextResponse.json({ error: metaCheck.error }, { status: 400 });
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (buffer.byteLength !== file.size || buffer.byteLength <= 0) {
        return NextResponse.json(
          { error: `File "${file.name}" tidak valid atau kosong.` },
          { status: 400 }
        );
      }

      if (!verifyEvidenceMagicBytes(buffer, metaCheck.normalizedMime)) {
        return NextResponse.json(
          {
            error: `Isi file "${file.name}" tidak sesuai dengan format ${metaCheck.normalizedMime}. Pastikan file tidak rusak atau diganti ekstensinya.`,
          },
          { status: 400 }
        );
      }

      validatedFiles.push({
        file,
        buffer,
        normalizedMime: metaCheck.normalizedMime,
      });
    }

    // Upload to private bucket `hc-evidences` and record metadata in `hc_activity_evidences`
    const uploadedPaths: string[] = [];
    const createdRows: Array<Record<string, unknown>> = [];

    for (const item of validatedFiles) {
      const uniqueToken = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
      const storagePath = buildEvidenceStoragePath({
        activityId: activity.id,
        activityUpdateId,
        fileName: item.file.name,
        uniqueToken,
      });

      const { error: uploadError } = await supabase.storage
        .from(HC_EVIDENCE_BUCKET)
        .upload(storagePath, item.buffer, {
          contentType: item.normalizedMime,
          upsert: false,
        });

      if (uploadError) {
        if (uploadedPaths.length > 0) {
          await supabase.storage.from(HC_EVIDENCE_BUCKET).remove(uploadedPaths);
        }
        return NextResponse.json(
          {
            error: `Gagal mengunggah "${item.file.name}" ke penyimpanan privat: ${uploadError.message}`,
          },
          { status: 500 }
        );
      }

      uploadedPaths.push(storagePath);

      const { data: row, error: dbError } = await supabase
        .from("hc_activity_evidences")
        .insert({
          activity_id: activity.id,
          activity_update_id: activityUpdateId,
          file_name: item.file.name.trim(),
          file_type: item.normalizedMime,
          file_size: item.buffer.byteLength,
          storage_path: storagePath,
          uploaded_by: user.id,
        })
        .select("*")
        .single();

      if (dbError || !row) {
        await supabase.storage.from(HC_EVIDENCE_BUCKET).remove(uploadedPaths);
        return NextResponse.json(
          {
            error: mapPostgresError(
              dbError,
              `Gagal mencatat metadata bukti "${item.file.name}".`
            ),
          },
          { status: 500 }
        );
      }

      createdRows.push(row);
    }

    return NextResponse.json(
      {
        message: `${createdRows.length} file bukti berhasil diunggah.`,
        evidences: createdRows,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Terjadi kesalahan saat mengunggah file bukti." },
      { status: 500 }
    );
  }
}