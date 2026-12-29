import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { AuthError, requireAdmin } from "@/lib/auth/guard";

export async function GET() {
  try {
    await requireAdmin();

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "PT Reethau Cipta Energi";
    const sheet = workbook.addWorksheet("Jabatan & Pemegang");

    sheet.columns = [
      { header: "ID Karyawan", key: "employeeCode", width: 16 },
      { header: "Nama Karyawan", key: "fullName", width: 26 },
      { header: "Nama Jabatan", key: "positionName", width: 32 },
      { header: "Kode Jabatan", key: "positionCode", width: 15 },
      { header: "Unit Organisasi", key: "departmentName", width: 24 },
      { header: "Tipe Unit", key: "unitType", width: 14 },
      { header: "Grade", key: "grade", width: 12 },
      { header: "Atasan Langsung", key: "parentPositionName", width: 28 },
      { header: "Lokasi Kerja", key: "workLocation", width: 22 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.height = 24;
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF007941" },
      };
      cell.alignment = { vertical: "middle", horizontal: "center" };
    });

    sheet.addRow({
      employeeCode: "RCE-101",
      fullName: "Budi Santoso",
      positionName: "HR Ops & IR Staff",
      positionCode: "HC-06",
      departmentName: "Human Capital",
      unitType: "Divisi",
      grade: "Grade 2",
      parentPositionName: "HR Ops & IR Manager",
      workLocation: "Head Office Jakarta",
    });

    sheet.addRow({
      employeeCode: "RCE-102",
      fullName: "Siti Rahma",
      positionName: "IR Officer",
      positionCode: "HC-07",
      departmentName: "Human Capital",
      unitType: "Divisi",
      grade: "Grade 3",
      parentPositionName: "HR Ops & IR Manager",
      workLocation: "Head Office Jakarta",
    });

    const buffer = await workbook.xlsx.writeBuffer();
    return new NextResponse(Buffer.from(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition":
          'attachment; filename="template-import-jabatan-pemegang-reethau.xlsx"',
      },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: 403 });
    }
    return NextResponse.json(
      { error: "Gagal membuat template Excel." },
      { status: 500 }
    );
  }
}
