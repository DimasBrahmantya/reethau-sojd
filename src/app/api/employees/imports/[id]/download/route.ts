import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("employee_import_logs")
      .select("file_name, mime_type, file_base64")
      .eq("id", id)
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "File arsip import tidak ditemukan." },
        { status: 404 }
      );
    }

    const buffer = Buffer.from(data.file_base64, "base64");
    const safeName = data.file_name.replace(/["\r\n]/g, "_");

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          data.mime_type ||
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(buffer.byteLength),
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Gagal mengunduh file arsip import." },
      { status: 500 }
    );
  }
}
