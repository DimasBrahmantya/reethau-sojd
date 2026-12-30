import { NextResponse } from "next/server";
import { AuthError, requireSession } from "@/lib/auth/guard";
import { generateDocxExport } from "@/lib/export/docx-generator";
import { generatePdfExport } from "@/lib/export/pdf-generator";
import { buildExportFilename } from "@/lib/export/template-config";
import { generateXlsxExport } from "@/lib/export/xlsx-generator";
import { getExportSnapshot } from "@/lib/queries/export";
import { exportRequestSchema } from "@/lib/validators/export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CONTENT_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

export async function POST(request: Request) {
  try {
    const user = await requireSession();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Format permintaan export tidak valid." },
        { status: 400 }
      );
    }

    const parsed = exportRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Parameter export tidak valid. Periksa pilihan dokumen dan format.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const options = parsed.data;

    // Always fetch fresh live data from Supabase at export time
    const snapshot = await getExportSnapshot({
      role: user.role,
      exportedByName: user.fullName,
      type: options.type,
      positionId: options.positionId,
    });

    // Validate required data before generating any file
    if (
      (options.type === "so" || options.type === "bundle") &&
      snapshot.positions.length === 0
    ) {
      return NextResponse.json(
        {
          error:
            "Data jabatan masih kosong di database. Tambahkan minimal satu jabatan sebelum mengexport Struktur Organisasi.",
        },
        { status: 422 }
      );
    }

    if (options.type === "jd" && snapshot.selectedJds.length === 0) {
      return NextResponse.json(
        {
          error:
            options.positionId && options.positionId !== "all"
              ? "Jabatan yang dipilih belum memiliki Job Description berstatus Aktif. Publikasikan JD terlebih dahulu sebelum melakukan export."
              : "Belum ada Job Description berstatus Aktif di database untuk diexport.",
        },
        { status: 422 }
      );
    }

    // Generate complete file buffer in memory so partial files are never sent on failure
    let fileBuffer: Buffer;
    if (options.format === "pdf") {
      fileBuffer = await generatePdfExport(snapshot, options);
    } else if (options.format === "docx") {
      fileBuffer = await generateDocxExport(snapshot, options);
    } else {
      fileBuffer = await generateXlsxExport(snapshot, options);
    }

    const singlePositionName =
      options.type === "jd" && snapshot.selectedJds.length === 1
        ? snapshot.selectedJds[0].positionName
        : undefined;

    const filename = buildExportFilename({
      type: options.type,
      format: options.format,
      positionName: singlePositionName,
      date: snapshot.exportedAt,
    });

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        "Content-Type": CONTENT_TYPES[options.format],
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(fileBuffer.byteLength),
        "Cache-Control": "no-store, max-age=0",
        "X-Export-Filename": filename,
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json(
        { error: err.message },
        { status: err.statusCode }
      );
    }

    console.error("[export] Failed to generate document:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Gagal menghasilkan dokumen: ${err.message}`
            : "Terjadi kesalahan saat menghasilkan dokumen export.",
      },
      { status: 500 }
    );
  }
}
