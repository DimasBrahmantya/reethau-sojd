import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { generateDocxExport } from "@/lib/export/docx-generator";
import { renderOrgChartImages } from "@/lib/export/org-chart-renderer";
import { buildOrgChartSvg } from "@/lib/export/org-chart-svg";
import { generatePdfExport } from "@/lib/export/pdf-generator";
import {
  buildExportFilename,
  getSignatureColumns,
  resolveExportBranding,
  sanitizeFilenameSegment,
} from "@/lib/export/template-config";
import type {
  ExportPositionDetail,
  ExportSnapshot,
} from "@/lib/export/types";
import { generateXlsxExport } from "@/lib/export/xlsx-generator";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
} from "@/lib/org-chart/types";
import type { JobDescriptionRow } from "@/types/database";

function countPdfPages(pdfBuffer: Buffer): number {
  const text = pdfBuffer.toString("latin1");
  const matches = text.match(/\/Type\s*\/Page\b(?!s)/g);
  return matches ? matches.length : 0;
}

function makeJd(
  positionId: string,
  code: string,
  longContent: boolean
): JobDescriptionRow {
  const longPurpose = longContent
    ? [
        "Memimpin, merencanakan, mengoordinasikan, dan mengevaluasi seluruh kegiatan operasional serta pemeliharaan fasilitas energi bersih agar target produksi, efisiensi biaya, keselamatan kerja (K3), dan kepatuhan lingkungan tercapai secara berkelanjutan sesuai standar nasional dan internasional.",
        "Bertanggung jawab langsung dalam memastikan keandalan pasokan energi, koordinasi lintas divisi, optimalisasi kapasitas aset pembangkit, serta pengembangan kompetensi tim operasional secara berkala.",
      ].join("\n\n")
    : "Mengelola operasional harian unit kerja secara efektif dan aman.";

  const responsibilities = longContent
    ? Array.from(
        { length: 18 },
        (_, i) =>
          `Tanggung jawab utama ke-${i + 1}: Merencanakan, mengeksekusi, memantau KPI, serta menyusun laporan evaluasi bulanan untuk memastikan standar kualitas dan kepatuhan K3 PT Reethau Cipta Energi terpenuhi tanpa insiden.`
      )
    : ["Menjalankan rencana kerja harian.", "Menyusun laporan berkala."];

  const authorities = longContent
    ? Array.from(
        { length: 8 },
        (_, i) =>
          `Wewenang ke-${i + 1}: Menyetujui prosedur teknis, jadwal pemeliharaan, dan pengeluaran operasional dalam batas kewenangan jabatan.`
      )
    : ["Mengusulkan perbaikan prosedur operasional."];

  const qualifications = longContent
    ? Array.from(
        { length: 8 },
        (_, i) =>
          `Kualifikasi ke-${i + 1}: Pendidikan minimal S1 Teknik/Manajemen, pengalaman minimal 5 tahun di sektor energi bersih, dan memiliki sertifikasi K3.`
      )
    : ["Minimal S1 bidang terkait."];

  return {
    id: `jd-${positionId}`,
    position_id: positionId,
    version_number: 2,
    status: "active",
    job_purpose: longPurpose,
    responsibilities,
    authorities,
    job_dimensions: longContent
      ? ["Mengelola anggaran operasional & 3 unit pembangkit energi bersih"]
      : null,
    key_challenges: longContent
      ? [
          "Menyeimbangkan keandalan pasokan energi dengan efisiensi biaya pemeliharaan.",
        ]
      : null,
    qualifications,
    competencies: longContent
      ? {
          core: ["Integritas", "Keselamatan Kerja (K3L)"],
          managerial: ["Kepemimpinan Strategis"],
          technical: ["Manajemen Operasi Pembangkit"],
        }
      : null,
    work_relationships: {
      internal: longContent
        ? [
            { party: "Direksi", purpose: "Pelaporan kinerja & persetujuan strategis" },
            "Divisi Keuangan & Akuntansi",
            "Divisi HRGA",
            "Divisi Engineering",
          ]
        : ["Direksi"],
      external: longContent
        ? [
            { party: "PLN", purpose: "Koordinasi operasi & perjanjian jual beli listrik" },
            "Kementerian ESDM",
            "Vendor EPC & O&M",
            "Auditor K3 & Lingkungan",
          ]
        : ["Mitra Operasional"],
    },
    performance_indicators: longContent
      ? [
          { indicator: "Availability pembangkit", metric: "Bulanan (%)" },
          { indicator: "Zero Lost Time Injury (LTI)", metric: "Tahunan" },
          { indicator: "Deviasi anggaran operasional", metric: "Kuartalan" },
          { indicator: "Ketepatan pelaporan regulasi", metric: "Bulanan" },
        ]
      : [{ indicator: "Pencapaian rencana kerja unit", metric: null }],
    working_conditions: longContent
      ? "70% kantor (Head Office), 30% kunjungan lapangan ke site pembangkit dengan standar APD K3."
      : null,
    mercer_ipe_profile: longContent
      ? {
          positionClass: "PC 54",
          impact: "Operational / Contributory",
          communication: "Influence — lintas divisi & regulator",
          innovation: "Improve — optimalisasi prosedur pembangkit",
          knowledge: "Specialized Engineering + Management",
          risk: "Moderate — area fasilitas pembangkit",
        }
      : null,
    document_code: code,
    effective_date: "2026-01-15",
    next_review_date: "2027-01-15",
    change_summary: "Penyesuaian uraian jabatan tahunan",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-10T00:00:00Z",
    created_by: null,
    updated_by: null,
  };
}

function createSmallSnapshot(): ExportSnapshot {
  const branding = resolveExportBranding({
    company_name: "PT Reethau Cipta Energi",
    address: "Jl. Darmawangsa Raya No. 8, Kebayoran Baru, Jakarta Selatan 12160",
    primary_color: "#007643",
    prepared_by: "HRGA Manager",
    reviewed_by: "Direktur Operasional",
    approved_by: "Direktur Utama",
  });

  const departments: OrgChartDepartmentItem[] = [
    { id: "d-dir", name: "Direksi" },
  ];

  const jd = makeJd("p-1", "JD-DIR-001", false);
  const orgPositions: OrgChartPositionItem[] = [
    {
      positionId: "p-1",
      positionName: "Direktur Utama",
      departmentId: "d-dir",
      departmentName: "Direksi",
      parentPositionId: null,
      level: 1,
      sortOrder: 0,
      holderNames: [],
      isVacant: true,
      activeJdVersion: 2,
      activeJdCode: "JD-DIR-001",
      draftJdVersion: null,
    },
  ];

  const positions: ExportPositionDetail[] = [
    {
      positionId: "p-1",
      positionCode: "DIR-001",
      positionName: "Direktur Utama",
      departmentId: "d-dir",
      departmentCode: "DIR",
      departmentName: "Direksi",
      parentPositionId: null,
      parentPositionName: null,
      functionalParentId: null,
      functionalParentName: null,
      grade: "Grade 1",
      workLocation: "Head Office",
      nodeType: "structural",
      level: 1,
      computedDepth: 1,
      sortOrder: 0,
      holderNames: [],
      isVacant: true,
      directReports: [],
      directReportCount: 0,
      totalSubordinateCount: 0,
      activeJd: jd,
      revisionHistory: [
        {
          versionNumber: 2,
          status: "active",
          effectiveDate: "2026-01-15",
          updatedAt: "2026-01-10T00:00:00Z",
          updatedByName: "Admin Uji",
          changeSummary: "Penyesuaian uraian jabatan tahunan",
        },
      ],
    },
  ];

  return {
    exportedAt: new Date("2026-12-28T03:00:00Z"),
    exportedByName: "Admin Uji",
    branding,
    departments,
    orgPositions,
    positions,
    selectedJds: positions,
    headcountSummary: {
      totalDepartments: 1,
      totalPositions: 1,
      filledPositions: 0,
      vacantPositions: 1,
      totalHolders: 0,
      byDepartment: [
        {
          departmentId: "d-dir",
          departmentCode: "DIR",
          departmentName: "Direksi",
          totalPositions: 1,
          filledPositions: 0,
          vacantPositions: 1,
          totalHolders: 0,
        },
      ],
    },
  };
}

function createLargeSnapshot(): ExportSnapshot {
  const branding = resolveExportBranding({
    company_name: "PT Reethau Cipta Energi",
    address: "Jl. Darmawangsa Raya No. 8, Kebayoran Baru, Jakarta Selatan 12160",
    primary_color: "#007643",
    prepared_by: "Tim HRGA",
    reviewed_by: "VP Operasional",
    approved_by: "Direktur Utama",
  });

  const departments: OrgChartDepartmentItem[] = [
    { id: "d-dir", name: "Direksi" },
    { id: "d-ops", name: "Operasional & Pembangkit" },
    { id: "d-eng", name: "Engineering & Proyek" },
    { id: "d-fin", name: "Keuangan & Akuntansi" },
    { id: "d-hr", name: "HRGA & Legal" },
    { id: "d-biz", name: "Pengembangan Bisnis" },
  ];

  const positions: ExportPositionDetail[] = [];
  const orgPositions: OrgChartPositionItem[] = [];

  const addPos = (
    id: string,
    name: string,
    deptId: string,
    parentId: string | null,
    level: number,
    sortOrder: number,
    holders: string[],
    withLongJd: boolean
  ) => {
    const deptName = departments.find((d) => d.id === deptId)?.name ?? "-";
    const parentName =
      positions.find((p) => p.positionId === parentId)?.positionName ?? null;
    const jd = withLongJd
      ? makeJd(id, `JD-${deptId.toUpperCase()}-${sortOrder}`, true)
      : null;

    positions.push({
      positionId: id,
      positionCode: null,
      positionName: name,
      departmentId: deptId,
      departmentCode: null,
      departmentName: deptName,
      parentPositionId: parentId,
      parentPositionName: parentName,
      functionalParentId: null,
      functionalParentName: null,
      grade: null,
      workLocation: null,
      nodeType: "structural",
      level,
      computedDepth: level,
      sortOrder,
      holderNames: holders,
      isVacant: holders.length === 0,
      directReports: [],
      directReportCount: 0,
      totalSubordinateCount: 0,
      activeJd: jd,
      revisionHistory: jd
        ? [
            {
              versionNumber: jd.version_number,
              status: "active",
              effectiveDate: jd.effective_date,
              updatedAt: jd.updated_at,
              updatedByName: "Admin Uji",
              changeSummary: jd.change_summary,
            },
          ]
        : [],
    });

    orgPositions.push({
      positionId: id,
      positionName: name,
      departmentId: deptId,
      departmentName: deptName,
      parentPositionId: parentId,
      level,
      sortOrder,
      holderNames: holders,
      isVacant: holders.length === 0,
      activeJdVersion: jd?.version_number ?? null,
      activeJdCode: jd?.document_code ?? null,
      draftJdVersion: null,
    });
  };

  // Root (1)
  addPos("p-root", "Direktur Utama", "d-dir", null, 1, 0, ["Ir. Hendra Kusuma"], true);

  // 5 Division Heads (Level 2) + 4–5 subordinates each (Levels 3 & 4) = 26 positions total
  const branches = [
    { id: "ops", dept: "d-ops", head: "Manajer Operasional" },
    { id: "eng", dept: "d-eng", head: "Manajer Engineering" },
    { id: "fin", dept: "d-fin", head: "Manajer Keuangan" },
    { id: "hr", dept: "d-hr", head: "Manajer HRGA & Legal" },
    { id: "biz", dept: "d-biz", head: "Manajer Pengembangan Bisnis" },
  ];

  branches.forEach((b, bIdx) => {
    const headId = `p-${b.id}-head`;
    addPos(headId, b.head, b.dept, "p-root", 2, bIdx + 1, [`Pemegang ${b.head}`], true);

    for (let s = 1; s <= 2; s++) {
      const spvId = `p-${b.id}-spv-${s}`;
      addPos(
        spvId,
        `Supervisor ${b.id.toUpperCase()} Unit ${s}`,
        b.dept,
        headId,
        3,
        s,
        s === 1 ? [`Supervisor ${b.id} ${s}`] : [],
        false
      );

      for (let st = 1; st <= 1; st++) {
        addPos(
          `p-${b.id}-stf-${s}-${st}`,
          `Staf ${b.id.toUpperCase()} ${s}.${st}`,
          b.dept,
          spvId,
          4,
          st,
          [`Staf ${b.id} ${s}.${st}`, `Asisten ${b.id} ${s}.${st}`],
          false
        );
      }
    }
  });

  const filledPositions = positions.filter((p) => !p.isVacant).length;
  const totalHolders = positions.reduce((acc, p) => acc + p.holderNames.length, 0);

  return {
    exportedAt: new Date("2026-12-28T03:00:00Z"),
    exportedByName: "Admin Uji",
    branding,
    departments,
    orgPositions,
    positions,
    selectedJds: positions.filter((p) => p.activeJd !== null),
    headcountSummary: {
      totalDepartments: departments.length,
      totalPositions: positions.length,
      filledPositions,
      vacantPositions: positions.length - filledPositions,
      totalHolders,
      byDepartment: departments.map((d) => {
        const inDept = positions.filter((p) => p.departmentId === d.id);
        const filled = inDept.filter((p) => !p.isVacant).length;
        return {
          departmentId: d.id,
          departmentCode: d.code ?? null,
          departmentName: d.name,
          totalPositions: inDept.length,
          filledPositions: filled,
          vacantPositions: inDept.length - filled,
          totalHolders: inDept.reduce((acc, p) => acc + p.holderNames.length, 0),
        };
      }),
    },
  };
}

describe("Export Template & Branding Helpers", () => {
  it("resolves branding defaults and derives dark/soft tones for custom primary hex", () => {
    const def = resolveExportBranding(null);
    expect(def.primaryColor).toBe("#007643");
    expect(def.primaryDarkColor).toBe("#004D2B");

    const custom = resolveExportBranding({
      company_name: "PT Energi Nusantara",
      primary_color: "#1D4ED8",
      prepared_by: "Rina",
    });
    expect(custom.companyName).toBe("PT Energi Nusantara");
    expect(custom.primaryDarkColor).not.toBe("#004D2B");
    expect(getSignatureColumns(custom)[0].name).toBe("Rina");
  });

  it("sanitizes filenames safely across types and formats", () => {
    const date = new Date("2026-12-28T00:00:00Z");
    expect(sanitizeFilenameSegment("Manajer Ops / K3 (2026)")).toBe(
      "manajer-ops-k3-2026"
    );
    expect(
      buildExportFilename({ type: "so", format: "pdf", date })
    ).toBe("struktur-organisasi-reethau-20261228.pdf");
    expect(
      buildExportFilename({
        type: "jd",
        format: "docx",
        positionName: "Direktur Utama",
        date,
      })
    ).toBe("jd-direktur-utama-20261228.docx");
    expect(
      buildExportFilename({ type: "bundle", format: "xlsx", date })
    ).toBe("paket-so-jd-reethau-20261228.xlsx");
  });
});

describe("Export Engine — Small Data (1 Position, Vacant, Short JD)", () => {
  const snapshot = createSmallSnapshot();

  it("renders SVG & PNG with and without holder names", () => {
    const svgWithHolders = buildOrgChartSvg(
      snapshot.orgPositions,
      snapshot.departments,
      { showHolders: true, rankdir: "TB", branding: snapshot.branding }
    );
    expect(svgWithHolders.svg).toContain("Kosong");

    const svgNoHolders = buildOrgChartSvg(
      snapshot.orgPositions,
      snapshot.departments,
      { showHolders: false, rankdir: "TB", branding: snapshot.branding }
    );
    expect(svgNoHolders.svg).not.toContain(">Kosong<");

    const bundle = renderOrgChartImages(
      snapshot.orgPositions,
      snapshot.departments,
      { showHolders: true, rankdir: "TB", branding: snapshot.branding }
    );
    // PNG magic signature: 89 50 4E 47
    expect(bundle.overview.pngBuffer.subarray(0, 4)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47])
    );
    expect(bundle.branchCharts).toHaveLength(0);
  });

  it("generates single-page SO PDF and single-page short JD PDF without blank pages", async () => {
    const soPdf = await generatePdfExport(snapshot, {
      type: "so",
      format: "pdf",
      showHolders: true,
      includeSignatures: true,
      rankdir: "TB",
    });
    expect(soPdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(countPdfPages(soPdf)).toBe(1);

    const jdPdf = await generatePdfExport(snapshot, {
      type: "jd",
      format: "pdf",
      showHolders: true,
      includeSignatures: true,
      rankdir: "TB",
    });
    expect(jdPdf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    expect(countPdfPages(jdPdf)).toBe(1);
  });

  it("generates valid DOCX and XLSX with A4 print settings for small data", async () => {
    const docxBuf = await generateDocxExport(snapshot, {
      type: "bundle",
      format: "docx",
      showHolders: true,
      includeSignatures: true,
      rankdir: "TB",
    });
    expect(docxBuf.subarray(0, 2).toString("ascii")).toBe("PK");

    const xlsxBuf = await generateXlsxExport(snapshot, {
      type: "bundle",
      format: "xlsx",
      showHolders: true,
      includeSignatures: true,
      rankdir: "TB",
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsxBuf as unknown as Parameters<ExcelJS.Xlsx["load"]>[0]);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      "Struktur Organisasi",
      "Daftar Jabatan",
      "Job Description",
    ]);
    expect(wb.getWorksheet("Struktur Organisasi")?.pageSetup.paperSize).toBe(9);
    expect(wb.getWorksheet("Job Description")?.pageSetup.orientation).toBe(
      "portrait"
    );
  });
});

describe("Export Engine — Large Org Chart (26 Nodes) & Multi-Page Long JDs", () => {
  const snapshot = createLargeSnapshot();

  it("splits large org chart into overview + readable sub-branch PNGs", () => {
    const bundle = renderOrgChartImages(
      snapshot.orgPositions,
      snapshot.departments,
      { showHolders: true, rankdir: "TB", branding: snapshot.branding }
    );
    expect(bundle.overview.width).toBeGreaterThan(800);
    expect(bundle.branchCharts.length).toBeGreaterThanOrEqual(5);
    for (const branch of bundle.branchCharts) {
      expect(branch.pngBuffer.subarray(0, 4)).toEqual(
        Buffer.from([0x89, 0x50, 0x4e, 0x47])
      );
    }
  });

  it("generates multi-page PDF for large SO, long single JD, and full bundle", async () => {
    const soPdf = await generatePdfExport(snapshot, {
      type: "so",
      format: "pdf",
      showHolders: true,
      includeSignatures: true,
      rankdir: "TB",
    });
    // 1 overview page + 5 branch detail pages = 6 pages
    expect(countPdfPages(soPdf)).toBeGreaterThanOrEqual(6);

    const singleLongJdSnapshot: ExportSnapshot = {
      ...snapshot,
      selectedJds: [snapshot.selectedJds[0]],
    };
    const longJdPdf = await generatePdfExport(singleLongJdSnapshot, {
      type: "jd",
      format: "pdf",
      showHolders: true,
      includeSignatures: true,
      rankdir: "TB",
    });
    // 18 responsibilities + long purpose + 8 authorities + 8 qualifications + KPIs + signature spans >= 2 pages
    expect(countPdfPages(longJdPdf)).toBeGreaterThanOrEqual(2);

    const bundlePdf = await generatePdfExport(snapshot, {
      type: "bundle",
      format: "pdf",
      showHolders: true,
      includeSignatures: true,
      rankdir: "TB",
    });
    expect(countPdfPages(bundlePdf)).toBeGreaterThanOrEqual(12);
  });

  it("generates valid multi-section DOCX and multi-page XLSX with dynamic row heights", async () => {
    const bundleDocx = await generateDocxExport(snapshot, {
      type: "bundle",
      format: "docx",
      showHolders: true,
      includeSignatures: true,
      rankdir: "TB",
    });
    expect(bundleDocx.subarray(0, 2).toString("ascii")).toBe("PK");
    expect(bundleDocx.byteLength).toBeGreaterThan(40_000);

    const bundleXlsx = await generateXlsxExport(snapshot, {
      type: "bundle",
      format: "xlsx",
      showHolders: true,
      includeSignatures: true,
      rankdir: "TB",
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(bundleXlsx as unknown as Parameters<ExcelJS.Xlsx["load"]>[0]);

    const posSheet = wb.getWorksheet("Daftar Jabatan")!;
    expect(posSheet.pageSetup.fitToWidth).toBe(1);
    expect(posSheet.pageSetup.fitToHeight).toBe(0);
    expect(posSheet.pageSetup.printTitlesRow).toBe("1:5");

    const jdSheet = wb.getWorksheet("Job Description")!;
    expect(jdSheet.pageSetup.paperSize).toBe(9);
    expect(jdSheet.pageSetup.orientation).toBe("portrait");
    expect(jdSheet.pageSetup.fitToWidth).toBe(1);
    expect(jdSheet.pageSetup.fitToHeight).toBe(0);

    // Ensure long responsibilities row received expanded height (> 100pt) so text is not clipped
    let maxRowHeight = 0;
    jdSheet.eachRow((row) => {
      if ((row.height ?? 0) > maxRowHeight) {
        maxRowHeight = row.height ?? 0;
      }
    });
    expect(maxRowHeight).toBeGreaterThan(100);
  });
});
