import "server-only";

import ExcelJS from "exceljs";
import {
  formatResponsibilityText,
  formatWorkRelationshipText,
  normalizeCompetencies,
  normalizeMercerIpeProfile,
  normalizePerformanceIndicators,
  normalizeResponsibilities,
  normalizeWorkRelationships,
} from "@/types/database";
import { renderOrgChartImages } from "./org-chart-renderer";
import {
  computeDefaultNextReviewDate,
  EXPORT_COLORS,
  EXPORT_PAPER,
  formatExportDate,
  formatExportTimestamp,
  getSignatureColumns,
  loadCompanyLogoPng,
  stripHash,
} from "./template-config";
import type {
  ExportBranding,
  ExportRenderOptions,
  ExportSnapshot,
} from "./types";

const THIN_BORDER_STYLE: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: `FF${stripHash(EXPORT_COLORS.border)}` } },
  left: { style: "thin", color: { argb: `FF${stripHash(EXPORT_COLORS.border)}` } },
  bottom: { style: "thin", color: { argb: `FF${stripHash(EXPORT_COLORS.border)}` } },
  right: { style: "thin", color: { argb: `FF${stripHash(EXPORT_COLORS.border)}` } },
};

function argb(hex: string): string {
  return `FF${stripHash(hex)}`;
}

function estimateRowHeight(text: string, colChars: number, minHeight = 20): number {
  if (!text) return minHeight;
  const paragraphs = text.split(/\r?\n/);
  let totalLines = 0;
  for (const p of paragraphs) {
    totalLines += Math.max(1, Math.ceil(p.length / Math.max(colChars, 12)));
  }
  return Math.max(minHeight, totalLines * 15 + 8);
}

function columnLetter(colIndex: number): string {
  let letter = "";
  let n = colIndex;
  while (n > 0) {
    const mod = (n - 1) % 26;
    letter = String.fromCharCode(65 + mod) + letter;
    n = Math.floor((n - mod) / 26);
  }
  return letter;
}

function applyCompanyHeaderRows(
  sheet: ExcelJS.Worksheet,
  workbook: ExcelJS.Workbook,
  branding: ExportBranding,
  logoImageId: number | null,
  docTitle: string,
  metaLine: string,
  exportedLabel: string,
  totalCols: number
): number {
  const lastCol = columnLetter(totalCols);
  const colAWidth = sheet.getColumn(1).width ?? 8.43;
  const spanTwoColsForLogo =
    logoImageId !== null && colAWidth < 12 && totalCols >= 3;
  const titleStartCol =
    logoImageId === null ? "A" : spanTwoColsForLogo ? "C" : "B";

  sheet.mergeCells(`${titleStartCol}1:${lastCol}1`);
  sheet.mergeCells(`${titleStartCol}2:${lastCol}2`);
  sheet.mergeCells(`A3:${lastCol}3`);

  if (logoImageId !== null) {
    sheet.mergeCells(spanTwoColsForLogo ? "A1:B2" : "A1:A2");
    sheet.addImage(logoImageId, {
      tl: { col: 0.12, row: 0.12 },
      ext: { width: 68, height: 32 },
    });
  }

  const r1 = sheet.getRow(1);
  r1.height = 24;
  const c1 = sheet.getCell(`${titleStartCol}1`);
  c1.value = branding.companyName.toUpperCase();
  c1.font = {
    name: "Calibri",
    size: 13,
    bold: true,
    color: { argb: argb(branding.primaryDarkColor) },
  };
  c1.alignment = { vertical: "middle", horizontal: "left" };

  const r2 = sheet.getRow(2);
  r2.height = 17;
  const c2 = sheet.getCell(`${titleStartCol}2`);
  c2.value = branding.address;
  c2.font = {
    name: "Calibri",
    size: 9,
    color: { argb: argb(EXPORT_COLORS.muted) },
  };
  c2.alignment = { vertical: "middle", horizontal: "left" };

  const r3 = sheet.getRow(3);
  r3.height = 22;
  const c3 = sheet.getCell("A3");
  c3.value = `${docTitle}  |  ${metaLine}  |  Cetak: ${exportedLabel}`;
  c3.font = {
    name: "Calibri",
    size: 10,
    bold: true,
    color: { argb: "FFFFFFFF" },
  };
  c3.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: argb(branding.primaryColor) },
  };
  c3.alignment = { vertical: "middle", horizontal: "left", indent: 1 };

  // Spacer row
  sheet.getRow(4).height = 8;

  // Keep workbook reference used (satisfies lint)
  void workbook;
  return 5;
}

function appendSignatureBlock(
  sheet: ExcelJS.Worksheet,
  branding: ExportBranding,
  startRow: number,
  totalCols: number
): number {
  const columns = getSignatureColumns(branding);
  const perCol = Math.max(1, Math.floor(totalCols / 3));
  const ranges: Array<[number, number]> = [
    [1, perCol],
    [perCol + 1, perCol * 2],
    [perCol * 2 + 1, totalCols],
  ];

  const labelRow = startRow;
  const spaceRow = startRow + 1;
  const nameRow = startRow + 2;
  const dateRow = startRow + 3;

  sheet.getRow(labelRow).height = 20;
  sheet.getRow(spaceRow).height = 46;
  sheet.getRow(nameRow).height = 20;
  sheet.getRow(dateRow).height = 18;

  columns.forEach((col, idx) => {
    const [cStart, cEnd] = ranges[idx];
    const startL = columnLetter(cStart);
    const endL = columnLetter(cEnd);

    if (cEnd > cStart) {
      sheet.mergeCells(`${startL}${labelRow}:${endL}${labelRow}`);
      sheet.mergeCells(`${startL}${spaceRow}:${endL}${spaceRow}`);
      sheet.mergeCells(`${startL}${nameRow}:${endL}${nameRow}`);
      sheet.mergeCells(`${startL}${dateRow}:${endL}${dateRow}`);
    }

    const lCell = sheet.getCell(`${startL}${labelRow}`);
    lCell.value = col.label;
    lCell.font = { name: "Calibri", size: 9.5, bold: true, color: { argb: argb(EXPORT_COLORS.body) } };
    lCell.alignment = { horizontal: "center", vertical: "middle" };
    lCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argb(EXPORT_COLORS.surfaceMuted) },
    };

    const sCell = sheet.getCell(`${startL}${spaceRow}`);
    sCell.value = "";
    sCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argb(EXPORT_COLORS.surfaceMuted) },
    };

    const nCell = sheet.getCell(`${startL}${nameRow}`);
    nCell.value = col.name ? col.name : "( .................................... )";
    nCell.font = {
      name: "Calibri",
      size: 9.5,
      bold: Boolean(col.name),
      color: { argb: argb(col.name ? EXPORT_COLORS.text : EXPORT_COLORS.muted) },
    };
    nCell.alignment = { horizontal: "center", vertical: "middle" };
    nCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argb(EXPORT_COLORS.surfaceMuted) },
    };

    const dCell = sheet.getCell(`${startL}${dateRow}`);
    dCell.value = "Tanggal: ____ / ____ / ______";
    dCell.font = { name: "Calibri", size: 8.5, color: { argb: argb(EXPORT_COLORS.muted) } };
    dCell.alignment = { horizontal: "center", vertical: "middle" };
    dCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argb(EXPORT_COLORS.surfaceMuted) },
    };

    // Apply clean outer borders around each signature box
    for (let c = cStart; c <= cEnd; c++) {
      const borderColor = { argb: argb(EXPORT_COLORS.border) };
      sheet.getCell(labelRow, c).border = {
        top: { style: "thin", color: borderColor },
        left: c === cStart ? { style: "thin", color: borderColor } : undefined,
        right: c === cEnd ? { style: "thin", color: borderColor } : undefined,
      };
      sheet.getCell(spaceRow, c).border = {
        left: c === cStart ? { style: "thin", color: borderColor } : undefined,
        right: c === cEnd ? { style: "thin", color: borderColor } : undefined,
      };
      sheet.getCell(nameRow, c).border = {
        left: c === cStart ? { style: "thin", color: borderColor } : undefined,
        right: c === cEnd ? { style: "thin", color: borderColor } : undefined,
      };
      sheet.getCell(dateRow, c).border = {
        bottom: { style: "thin", color: borderColor },
        left: c === cStart ? { style: "thin", color: borderColor } : undefined,
        right: c === cEnd ? { style: "thin", color: borderColor } : undefined,
      };
    }
  });

  return dateRow;
}

function buildOrgChartSheet(
  workbook: ExcelJS.Workbook,
  snapshot: ExportSnapshot,
  options: ExportRenderOptions,
  logoImageId: number | null,
  exportedLabel: string
) {
  void logoImageId;
  const sheet = workbook.addWorksheet("Struktur Organisasi", {
    views: [{ showGridLines: false }],
  });

  const totalCols = 10;
  for (let i = 1; i <= totalCols; i++) {
    sheet.getColumn(i).width = 16;
  }

  const { branding } = snapshot;

  const chartBundle = renderOrgChartImages(
    snapshot.orgPositions,
    snapshot.departments,
    {
      showHolders: options.showHolders,
      rankdir: options.rankdir,
      branding,
      logoPath: branding.logoPath,
      sheetFrame: {
        title: "STRUKTUR ORGANISASI",
        documentNumber: branding.soVersion,
        effectiveDateLabel: branding.soEffectiveDate
          ? formatExportDate(branding.soEffectiveDate)
          : exportedLabel,
        includeSignatures: options.includeSignatures,
      },
    }
  );

  const chartImgId = workbook.addImage({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    buffer: chartBundle.overview.pngBuffer as any,
    extension: "png",
  });

  // Fit official framed Reethau SO sheet into A4 Landscape image area
  const maxW = 1040;
  const maxH = 620;
  const scale = Math.min(
    maxW / Math.max(chartBundle.overview.width, 1),
    maxH / Math.max(chartBundle.overview.height, 1)
  );
  const imgW = Math.max(320, Math.round(chartBundle.overview.width * scale));
  const imgH = Math.max(200, Math.round(chartBundle.overview.height * scale));

  const imgRows = Math.max(24, Math.ceil(imgH / 20));
  for (let r = 1; r <= imgRows; r++) {
    sheet.getRow(r).height = 15;
  }

  sheet.addImage(chartImgId, {
    tl: { col: 0.1, row: 0.1 },
    ext: { width: imgW, height: imgH },
  });

  sheet.pageSetup = {
    paperSize: 9, // A4
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    horizontalCentered: true,
    pageOrder: "downThenOver",
    margins: {
      top: 0.25,
      right: 0.25,
      bottom: 0.35,
      left: 0.25,
      header: 0.15,
      footer: 0.2,
    },
    printArea: `A1:${columnLetter(totalCols)}${imgRows}`,
  };

  sheet.headerFooter = {
    oddFooter: `&L${snapshot.branding.companyName} · Dokumen Terkendali&RHalaman &P / &N`,
  };
}

function buildPositionsListSheet(
  workbook: ExcelJS.Workbook,
  snapshot: ExportSnapshot,
  options: ExportRenderOptions,
  logoImageId: number | null,
  exportedLabel: string
) {
  const sheet = workbook.addWorksheet("Daftar Jabatan", {
    views: [{ state: "frozen", ySplit: 5, showGridLines: true }],
  });

  const colDefs = [
    { header: "No", width: 6 },
    { header: "Kode Jabatan", width: 15 },
    { header: "Jabatan", width: 26 },
    { header: "Divisi", width: 20 },
    { header: "Grade", width: 12 },
    { header: "Lokasi Kerja", width: 15 },
    { header: "Level", width: 8 },
    { header: "Atasan Langsung", width: 24 },
    { header: "Atasan Koordinasi", width: 20 },
    { header: "Bawahan", width: 12 },
    { header: "Pemegang Jabatan", width: 26 },
    { header: "Status JD", width: 14 },
    { header: "Kode Dok. JD", width: 18 },
  ];

  colDefs.forEach((def, idx) => {
    sheet.getColumn(idx + 1).width = def.width;
  });

  const totalCols = colDefs.length;
  const headerRowIdx = applyCompanyHeaderRows(
    sheet,
    workbook,
    snapshot.branding,
    logoImageId,
    "DAFTAR JABATAN & PEMEGANG",
    `${snapshot.departments.length} Divisi · ${snapshot.positions.length} Jabatan`,
    exportedLabel,
    totalCols
  );

  const headerRow = sheet.getRow(headerRowIdx);
  headerRow.height = 24;
  colDefs.forEach((def, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = def.header;
    cell.font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: argb(snapshot.branding.primaryDarkColor) },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argb(snapshot.branding.primarySoftColor) },
    };
    cell.alignment = {
      vertical: "middle",
      horizontal: idx === 0 ? "center" : "left",
      wrapText: true,
    };
    cell.border = THIN_BORDER_STYLE;
  });

  let rowIdx = headerRowIdx + 1;
  snapshot.positions.forEach((pos, idx) => {
    const holderText = !options.showHolders
      ? "—"
      : pos.holderNames.length > 0
        ? pos.holderNames.join(", ")
        : "Kosong";

    const jdStatus = pos.activeJd
      ? `Aktif (v${pos.activeJd.version_number})`
      : "Belum Aktif";
    const jdCode = pos.activeJd?.document_code || "-";

    const values = [
      idx + 1,
      pos.positionCode || "-",
      pos.positionName,
      pos.departmentName,
      pos.grade || "-",
      pos.workLocation || "-",
      pos.level ?? pos.computedDepth,
      pos.parentPositionName ?? "- (Root Bagan)",
      pos.functionalParentName ?? "-",
      pos.directReportCount > 0
        ? `${pos.directReportCount} (${pos.totalSubordinateCount} total)`
        : "0",
      holderText,
      jdStatus,
      jdCode,
    ];

    const row = sheet.getRow(rowIdx);
    let maxHeight = 20;

    values.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = val;
      cell.font = {
        name: "Calibri",
        size: 9.5,
        bold: colIdx === 2,
        color: {
          argb:
            colIdx === 10 && options.showHolders && pos.isVacant
              ? argb(EXPORT_COLORS.warningText)
              : argb(EXPORT_COLORS.body),
        },
      };
      cell.alignment = {
        vertical: "top",
        horizontal: colIdx === 0 || colIdx === 6 ? "center" : "left",
        wrapText: true,
      };
      cell.border = THIN_BORDER_STYLE;

      if (colIdx === 10 && options.showHolders && pos.isVacant) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: argb(EXPORT_COLORS.warningBg) },
        };
      }

      const h = estimateRowHeight(String(val), colDefs[colIdx].width - 2, 20);
      if (h > maxHeight) maxHeight = h;
    });

    row.height = maxHeight;
    rowIdx++;
  });

  let lastRow = rowIdx - 1;
  if (options.includeSignatures) {
    sheet.getRow(lastRow + 1).height = 12;
    lastRow = appendSignatureBlock(sheet, snapshot.branding, lastRow + 2, totalCols);
  }

  sheet.pageSetup = {
    paperSize: 9, // A4
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0, // Multi-page height so text stays readable
    horizontalCentered: true,
    pageOrder: "downThenOver",
    printTitlesRow: `1:${headerRowIdx}`,
    margins: EXPORT_PAPER.marginExcelLandscape,
    printArea: `A1:${columnLetter(totalCols)}${lastRow}`,
  };

  sheet.headerFooter = {
    oddFooter: `&L${snapshot.branding.companyName} · Daftar Jabatan&RHalaman &P / &N`,
  };
}

function buildJobDescriptionsSheet(
  workbook: ExcelJS.Workbook,
  snapshot: ExportSnapshot,
  options: ExportRenderOptions,
  logoImageId: number | null,
  exportedLabel: string
) {
  const sheet = workbook.addWorksheet("Job Description", {
    views: [{ state: "frozen", ySplit: 4, showGridLines: true }],
  });

  // 6 columns tuned for A4 Portrait (~96 char total width)
  const colWidths = [18, 22, 14, 16, 14, 16];
  colWidths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  const totalCols = 6;
  const lastCol = columnLetter(totalCols);

  const metaLine =
    snapshot.selectedJds.length === 1 && snapshot.selectedJds[0].activeJd
      ? `${snapshot.selectedJds[0].activeJd.document_code || "TANPA KODE"} · Versi Aktif v${snapshot.selectedJds[0].activeJd.version_number}`
      : `${snapshot.selectedJds.length} Job Description Aktif`;

  let rowIdx = applyCompanyHeaderRows(
    sheet,
    workbook,
    snapshot.branding,
    logoImageId,
    "JOB DESCRIPTION (URAIAN JABATAN)",
    metaLine,
    exportedLabel,
    totalCols
  );

  const formatNumbered = (items: string[], fallback = "-"): string => {
    if (items.length === 0) return fallback;
    return items.map((item, idx) => `${idx + 1}. ${item}`).join("\n");
  };

  snapshot.selectedJds.forEach((pos, jdIdx) => {
    const jd = pos.activeJd;
    if (!jd) return;

    if (jdIdx > 0) {
      // Clean page break before each subsequent JD
      sheet.getRow(rowIdx - 1).addPageBreak();
    }

    // Banner row for position
    sheet.mergeCells(`A${rowIdx}:${lastCol}${rowIdx}`);
    const bannerCell = sheet.getCell(`A${rowIdx}`);
    bannerCell.value = `JABATAN: ${pos.positionName.toUpperCase()}  (${jd.document_code || "Tanpa Kode"} · v${jd.version_number} Aktif)`;
    bannerCell.font = {
      name: "Calibri",
      size: 11,
      bold: true,
      color: { argb: argb(snapshot.branding.primaryDarkColor) },
    };
    bannerCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argb(snapshot.branding.primarySoftColor) },
    };
    bannerCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    bannerCell.border = THIN_BORDER_STYLE;
    sheet.getRow(rowIdx).height = 24;
    rowIdx++;

    const holderDisplay = !options.showHolders
      ? "—"
      : pos.holderNames.length > 0
        ? `${pos.holderNames.join(", ")} (${pos.holderNames.length} orang)`
        : "Kosong";

    const directReportsDisplay =
      pos.directReportCount > 0
        ? `${pos.directReports.join(", ")} (${pos.directReportCount} langsung / ${pos.totalSubordinateCount} total)`
        : "Tidak ada";

    const nextReviewStr =
      jd.next_review_date ?? computeDefaultNextReviewDate(jd.effective_date);

    const ipeProfile = normalizeMercerIpeProfile(jd.mercer_ipe_profile);

    // Identity rows (2 pairs per row)
    const idPairs: Array<[string, string, string, string]> = [
      ["Divisi", pos.departmentName, "Kode Dokumen", jd.document_code || "-"],
      [
        "Atasan Langsung",
        pos.parentPositionName ?? "- (Root Bagan)",
        "Tanggal Berlaku",
        formatExportDate(jd.effective_date),
      ],
      [
        "Pemegang Jabatan",
        holderDisplay,
        "Review Berikutnya",
        formatExportDate(nextReviewStr),
      ],
      [
        "Bawahan Langsung",
        directReportsDisplay,
        "Grade / PC / Lokasi",
        [pos.grade, ipeProfile?.positionClass, pos.workLocation]
          .filter(Boolean)
          .join(" · ") || "-",
      ],
    ];
    if (pos.functionalParentName) {
      idPairs.push([
        "Atasan Koordinasi",
        pos.functionalParentName,
        "Versi Aktif",
        `v${jd.version_number} (Aktif)`,
      ]);
    }

    for (const [l1, v1, l2, v2] of idPairs) {
      sheet.mergeCells(`B${rowIdx}:C${rowIdx}`);
      sheet.mergeCells(`E${rowIdx}:F${rowIdx}`);

      const cL1 = sheet.getCell(`A${rowIdx}`);
      const cV1 = sheet.getCell(`B${rowIdx}`);
      const cL2 = sheet.getCell(`D${rowIdx}`);
      const cV2 = sheet.getCell(`E${rowIdx}`);

      cL1.value = l1;
      cV1.value = v1;
      cL2.value = l2;
      cV2.value = v2;

      for (const labelCell of [cL1, cL2]) {
        labelCell.font = {
          name: "Calibri",
          size: 9.5,
          bold: true,
          color: { argb: argb(snapshot.branding.primaryDarkColor) },
        };
        labelCell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: argb(EXPORT_COLORS.surfaceMuted) },
        };
        labelCell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
      }

      for (const valCell of [cV1, cV2]) {
        valCell.font = { name: "Calibri", size: 9.5, color: { argb: argb(EXPORT_COLORS.text) } };
        valCell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
      }

      for (let c = 1; c <= totalCols; c++) {
        sheet.getCell(rowIdx, c).border = THIN_BORDER_STYLE;
      }

      sheet.getRow(rowIdx).height = Math.max(
        20,
        estimateRowHeight(v1, 32, 20),
        estimateRowHeight(v2, 26, 20)
      );
      rowIdx++;
    }

    // Mercer IPE JD sections
    const workRels = normalizeWorkRelationships(jd.work_relationships);
    const workRelText = [
      "Internal:",
      formatNumbered(
        workRels.internal.map(formatWorkRelationshipText),
        "Tidak ada."
      ),
      "",
      "Eksternal:",
      formatNumbered(
        workRels.external.map(formatWorkRelationshipText),
        "Tidak ada."
      ),
    ].join("\n");

    let secNum = 1;
    const sections: Array<[string, string]> = [
      [`${secNum++}. Tujuan Jabatan (Position Purpose)`, jd.job_purpose || "-"],
    ];

    if (jd.job_dimensions && jd.job_dimensions.length > 0) {
      sections.push([
        `${secNum++}. Dimensi Jabatan (Job Dimensions)`,
        formatNumbered(jd.job_dimensions),
      ]);
    }

    sections.push(
      [
        `${secNum++}. Tanggung Jawab Utama (Key Accountabilities)`,
        formatNumbered(
          normalizeResponsibilities(jd.responsibilities).map(
            formatResponsibilityText
          ),
          "Belum ada tugas yang dicatat."
        ),
      ],
      [
        `${secNum++}. Wewenang (Authority)`,
        formatNumbered(jd.authorities, "Belum ada wewenang yang dicatat."),
      ]
    );

    if (jd.key_challenges && jd.key_challenges.length > 0) {
      sections.push([
        `${secNum++}. Tantangan Utama (Key Challenges)`,
        formatNumbered(jd.key_challenges),
      ]);
    }

    sections.push([`${secNum++}. Hubungan Kerja (Relationships)`, workRelText]);

    sections.push([
      `${secNum++}. Kualifikasi & Spesifikasi (Specifications)`,
      formatNumbered(jd.qualifications, "Belum ada kualifikasi yang dicatat."),
    ]);

    const comp = normalizeCompetencies(jd.competencies);
    if (comp) {
      const lines: string[] = [];
      if (comp.core.length > 0) lines.push(`Inti (Core): ${comp.core.join(", ")}`);
      if (comp.managerial.length > 0) lines.push(`Manajerial: ${comp.managerial.join(", ")}`);
      if (comp.technical.length > 0) lines.push(`Teknis: ${comp.technical.join(", ")}`);
      sections.push([`${secNum++}. Klasifikasi Kompetensi`, lines.join("\n")]);
    }

    const kpiItems = normalizePerformanceIndicators(jd.performance_indicators);
    if (kpiItems.length > 0) {
      sections.push([
        `${secNum++}. Indikator Kinerja (KPI)`,
        formatNumbered(
          kpiItems.map((k) =>
            k.metric ? `${k.indicator} (${k.metric})` : k.indicator
          )
        ),
      ]);
    }

    if (jd.working_conditions) {
      sections.push([
        `${secNum++}. Kondisi Kerja & Risiko`,
        jd.working_conditions,
      ]);
    }

    if (snapshot.branding.standardHseClause) {
      sections.push([
        `${secNum++}. K3L / HSE & Kepatuhan`,
        snapshot.branding.standardHseClause,
      ]);
    }

    if (options.includeMercerIpe !== false && ipeProfile) {
      const ipeLines: string[] = [];
      if (ipeProfile.positionClass)
        ipeLines.push(`Position Class (PC): ${ipeProfile.positionClass}`);
      if (ipeProfile.impact) ipeLines.push(`Impact: ${ipeProfile.impact}`);
      if (ipeProfile.communication)
        ipeLines.push(`Communication: ${ipeProfile.communication}`);
      if (ipeProfile.innovation)
        ipeLines.push(`Innovation: ${ipeProfile.innovation}`);
      if (ipeProfile.knowledge)
        ipeLines.push(`Knowledge: ${ipeProfile.knowledge}`);
      if (ipeProfile.risk) ipeLines.push(`Risk: ${ipeProfile.risk}`);
      if (ipeLines.length > 0) {
        sections.push(["Profil Evaluasi Mercer IPE", ipeLines.join("\n")]);
      }
    }

    if (pos.revisionHistory.length > 0) {
      const revLines = pos.revisionHistory.map(
        (r) =>
          `v${r.versionNumber} (${r.status === "active" ? "Aktif" : "Arsip"}) · Berlaku ${formatExportDate(r.effectiveDate)} · ${r.updatedByName || "-"} — ${r.changeSummary || (r.versionNumber === 1 ? "Penerbitan awal" : "Pembaruan dokumen")}`
      );
      sections.push(["Riwayat Revisi Dokumen", revLines.join("\n")]);
    }

    for (const [secTitle, secBody] of sections) {
      sheet.mergeCells(`B${rowIdx}:${lastCol}${rowIdx}`);

      const titleCell = sheet.getCell(`A${rowIdx}`);
      titleCell.value = secTitle;
      titleCell.font = {
        name: "Calibri",
        size: 9.5,
        bold: true,
        color: { argb: argb(snapshot.branding.primaryDarkColor) },
      };
      titleCell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: argb(EXPORT_COLORS.surfaceMuted) },
      };
      titleCell.alignment = { vertical: "top", horizontal: "left", wrapText: true };

      const bodyCell = sheet.getCell(`B${rowIdx}`);
      bodyCell.value = secBody;
      bodyCell.font = {
        name: "Calibri",
        size: 9.5,
        color: { argb: argb(EXPORT_COLORS.body) },
      };
      bodyCell.alignment = { vertical: "top", horizontal: "left", wrapText: true };

      for (let c = 1; c <= totalCols; c++) {
        sheet.getCell(rowIdx, c).border = THIN_BORDER_STYLE;
      }

      sheet.getRow(rowIdx).height = Math.max(
        24,
        estimateRowHeight(secTitle, 16, 24),
        estimateRowHeight(secBody, 72, 24)
      );
      rowIdx++;
    }

    if (options.includeSignatures) {
      sheet.getRow(rowIdx).height = 10;
      rowIdx = appendSignatureBlock(sheet, snapshot.branding, rowIdx + 1, totalCols) + 1;
    }

    // Trailing spacer before potential page break
    sheet.getRow(rowIdx).height = 10;
    rowIdx++;
  });

  const lastRow = Math.max(rowIdx - 1, 5);

  sheet.pageSetup = {
    paperSize: 9, // A4
    orientation: "portrait",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0, // Multi-page height for readability
    horizontalCentered: true,
    pageOrder: "downThenOver",
    printTitlesRow: "1:3",
    margins: EXPORT_PAPER.marginExcelPortrait,
    printArea: `A1:${lastCol}${lastRow}`,
  };

  sheet.headerFooter = {
    oddFooter: `&L${snapshot.branding.companyName} · Job Description&RHalaman &P / &N`,
  };
}

/**
 * Generates a print-ready XLSX workbook using ExcelJS with full A4 print settings,
 * print areas, print titles, wrap text, row heights, embedded org chart PNG, and signature blocks.
 */
export async function generateXlsxExport(
  snapshot: ExportSnapshot,
  options: ExportRenderOptions
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = snapshot.branding.companyName;
  workbook.created = snapshot.exportedAt;
  workbook.modified = snapshot.exportedAt;

  const logoBuffer = loadCompanyLogoPng(snapshot.branding.logoPath);
  const logoImageId = logoBuffer
    ? workbook.addImage({
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        buffer: logoBuffer as any,
        extension: "png",
      })
    : null;

  const exportedLabel = formatExportTimestamp(snapshot.exportedAt);

  if (options.type === "so" || options.type === "bundle") {
    buildOrgChartSheet(workbook, snapshot, options, logoImageId, exportedLabel);
    buildPositionsListSheet(workbook, snapshot, options, logoImageId, exportedLabel);
  }

  if (
    (options.type === "jd" || options.type === "bundle") &&
    snapshot.selectedJds.length > 0
  ) {
    buildJobDescriptionsSheet(
      workbook,
      snapshot,
      options,
      logoImageId,
      exportedLabel
    );
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
