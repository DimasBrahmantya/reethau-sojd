import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";

export interface SuggestedExcelMapping {
  employeeCode: string;
  fullName: string;
  positionName: string;
  positionCode: string;
  departmentName: string;
  unitType: string;
  grade: string;
  parentPositionName: string;
  workLocation: string;
}

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === "object") {
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join("").trim();
    }
    if ("text" in val && typeof val.text === "string") {
      return val.text.trim();
    }
    if ("result" in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
  }
  return "";
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function suggestMapping(headers: string[]): SuggestedExcelMapping {
  const pick = (patterns: RegExp[], used: Set<string>): string => {
    for (const pat of patterns) {
      const found = headers.find((h) => !used.has(h) && pat.test(h.trim()));
      if (found) {
        used.add(found);
        return found;
      }
    }
    return "";
  };

  const used = new Set<string>();
  return {
    employeeCode: pick(
      [
        /^(id\s*karyawan|nik|nip|npp|no\.?\s*induk|emp(loyee)?\s*(id|code|no))$/i,
        /(id\s*karyawan|employee\s*id|\bnik\b|\bnip\b)/i,
      ],
      used
    ),
    fullName: pick(
      [
        /^(nama\s*karyawan|nama\s*pegawai|nama\s*pemegang|pemegang(\s*jabatan)?|nama\s*lengkap|full\s*name|employee\s*name|nama)$/i,
        /(nama\s*karyawan|pemegang|full\s*name|karyawan)/i,
      ],
      used
    ),
    positionName: pick(
      [
        /^(nama\s*jabatan|jabatan|posisi|position(\s*name)?|job\s*title|title)$/i,
        /(jabatan|position|posisi|title)/i,
      ],
      used
    ),
    positionCode: pick(
      [/^(kode\s*jabatan|position\s*code|pos\s*code|kd\s*jabatan)$/i, /kode\s*jabatan/i],
      used
    ),
    departmentName: pick(
      [
        /^(unit\s*organisasi|direktorat|divisi|departemen|department|division|unit|bagian)$/i,
        /(divisi|departemen|direktorat|department|division|unit)/i,
      ],
      used
    ),
    unitType: pick(
      [/^(tipe\s*unit|jenis\s*unit|unit\s*type|kategori\s*unit)$/i, /tipe\s*unit/i],
      used
    ),
    grade: pick([/^(grade|golongan|band|pangkat|level)$/i, /(grade|golongan)/i], used),
    parentPositionName: pick(
      [
        /^(atasan\s*langsung|atasan|reports\s*to|parent(\s*position)?|manager|supervisor)$/i,
        /(atasan|reports\s*to|parent)/i,
      ],
      used
    ),
    workLocation: pick(
      [/^(lokasi\s*kerja|lokasi|location|work\s*location|site|kantor)$/i, /(lokasi|location)/i],
      used
    ),
  };
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin();

    const formData = await request.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "File Excel/CSV tidak ditemukan." },
        { status: 400 }
      );
    }

    const fileName = file.name.toLowerCase();
    const arrayBuffer = await file.arrayBuffer();
    let matrix: string[][] = [];

    if (fileName.endsWith(".csv")) {
      const text = new TextDecoder("utf-8").decode(arrayBuffer);
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length > 0) {
        const delimiter =
          (lines[0].match(/;/g)?.length ?? 0) > (lines[0].match(/,/g)?.length ?? 0)
            ? ";"
            : ",";
        matrix = lines.map((l) => parseCsvLine(l, delimiter));
      }
    } else if (fileName.endsWith(".xlsx")) {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);
      const sheet = workbook.worksheets[0];
      if (!sheet) {
        return NextResponse.json(
          { error: "Worksheet pada file Excel kosong." },
          { status: 400 }
        );
      }

      sheet.eachRow({ includeEmpty: false }, (row) => {
        const vals: string[] = [];
        for (let c = 1; c <= row.cellCount; c++) {
          vals.push(cellToString(row.getCell(c).value));
        }
        if (vals.some((v) => v.length > 0)) {
          matrix.push(vals);
        }
      });
    } else {
      return NextResponse.json(
        {
          error:
            "Format file tidak didukung. Gunakan file Excel (.xlsx) atau CSV (.csv).",
        },
        { status: 400 }
      );
    }

    if (matrix.length < 2) {
      return NextResponse.json(
        {
          error:
            "File tidak memiliki cukup baris data (minimal 1 baris header dan 1 baris data).",
        },
        { status: 400 }
      );
    }

    // Locate first header row that has at least 2 non-empty cells
    let headerIdx = 0;
    for (let i = 0; i < Math.min(matrix.length, 10); i++) {
      const nonEmpty = matrix[i].filter((v) => v.length > 0).length;
      if (nonEmpty >= 2) {
        headerIdx = i;
        break;
      }
    }

    const rawHeaders = matrix[headerIdx];
    const seenHeaders = new Map<string, number>();
    const headers = rawHeaders.map((h, idx) => {
      const base = h || `Kolom ${idx + 1}`;
      const count = seenHeaders.get(base) ?? 0;
      seenHeaders.set(base, count + 1);
      return count === 0 ? base : `${base} (${count + 1})`;
    });

    const rows: Record<string, string>[] = [];
    for (let r = headerIdx + 1; r < matrix.length; r++) {
      const rowVals = matrix[r];
      const record: Record<string, string> = {};
      let hasValue = false;
      headers.forEach((header, cIdx) => {
        const val = (rowVals[cIdx] ?? "").trim();
        record[header] = val;
        if (val.length > 0) hasValue = true;
      });
      if (hasValue) {
        rows.push(record);
      }
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "Tidak ditemukan baris data di bawah header." },
        { status: 400 }
      );
    }

    const suggestedMapping = suggestMapping(headers);

    // Archive original uploaded Excel/CSV file in DB so developer/admin can download & inspect it later
    let importLogId: string | null = null;
    try {
      const supabase = await createClient();
      const base64 = Buffer.from(arrayBuffer).toString("base64");
      const mimeType =
        file.type ||
        (fileName.endsWith(".csv")
          ? "text/csv"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      const { data: logRow } = await supabase
        .from("employee_import_logs")
        .insert({
          file_name: file.name,
          mime_type: mimeType,
          file_size: arrayBuffer.byteLength,
          file_base64: base64,
          headers,
          mapping: suggestedMapping,
          row_count: rows.length,
          status: "parsed",
          uploaded_by: admin.id,
        })
        .select("id")
        .single();
      importLogId = logRow?.id ?? null;
    } catch {
      // Non-blocking: parsing still succeeds even if archive log fails
    }

    return NextResponse.json({
      importLogId,
      headers,
      rows: rows.slice(0, 1000),
      totalRows: rows.length,
      suggestedMapping,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Gagal membaca file Excel. Pastikan file .xlsx/.csv valid dan tidak rusak." },
      { status: 500 }
    );
  }
}
