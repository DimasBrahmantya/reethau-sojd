import { NextResponse } from "next/server";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { generateHcPdfExport } from "@/lib/export/hc-pdf-generator";
import { buildHcExportFilename } from "@/lib/export/hc-types";
import { generateHcXlsxExport } from "@/lib/export/hc-xlsx-generator";
import {
  getHcExportSnapshot,
  HcExportNotFoundError,
} from "@/lib/queries/hc-export";
import { hcExportRequestSchema } from "@/lib/validators/hc-export";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CONTENT_TYPES = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

async function handleHcExport(rawInput: unknown) {
  try {
    const user = await requireHcMember();

    const parsed = hcExportRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            "Parameter export HC tidak valid. Periksa jenis laporan, format, dan periode.",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const options = parsed.data;
    const snapshot = await getHcExportSnapshot({
      planningYearId: options.planningYearId,
      exportedByName: user.fullName,
    });

    const normalizedOptions = {
      type: options.type,
      format: options.format,
      planningYearId: options.planningYearId,
      month: options.month,
      quarter: options.quarter as 1 | 2 | 3 | 4 | undefined,
    };

    const fileBuffer =
      options.format === "pdf"
        ? await generateHcPdfExport(snapshot, normalizedOptions)
        : await generateHcXlsxExport(snapshot, normalizedOptions);

    const filename = buildHcExportFilename({
      type: options.type,
      format: options.format,
      year: snapshot.planningYear.year,
      month: options.month,
      quarter: options.quarter,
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

    if (err instanceof HcExportNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }

    console.error("[hc-export] Failed to generate HC report:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Gagal menghasilkan laporan HC: ${err.message}`
            : "Terjadi kesalahan saat menghasilkan laporan HC.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format body permintaan export HC tidak valid." },
      { status: 400 }
    );
  }

  return handleHcExport(rawBody);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawInput = {
    type: searchParams.get("type") ?? undefined,
    format: searchParams.get("format") ?? undefined,
    planningYearId: searchParams.get("planningYearId") ?? undefined,
    month: searchParams.get("month") ?? undefined,
    quarter: searchParams.get("quarter") ?? undefined,
  };

  return handleHcExport(rawInput);
}
