import "server-only";

import ExcelJS from "exceljs";
import {
  EXPORT_COLORS,
  EXPORT_PAPER,
  formatExportDate,
  formatExportTimestamp,
  getSignatureColumns,
  loadCompanyLogoPng,
  stripHash,
} from "@/lib/export/template-config";
import type { ExportBranding } from "@/lib/export/types";
import { ACTIVITY_STATUS_LABELS } from "@/lib/hc/activity-rules";
import {
  CORRECTIVE_ACTION_STATUS_LABELS,
  CORRECTIVE_ACTION_TYPE_LABELS,
  getQuarterMonths,
  PERFORMANCE_STATUS_LABELS,
} from "@/lib/hc/kpi-status";
import {
  KPI_FREQUENCY_LABELS,
  MONTH_FULL_LABELS_ID,
  MONTH_SHORT_LABELS_ID,
  OBJECTIVE_PRIORITY_LABELS,
  PLANNING_YEAR_STATUS_LABELS,
  PROGRAM_APPROVAL_STATUS_LABELS,
} from "@/lib/hc/planning-rules";
import type { HcPerformanceStatus } from "@/types/database";
import {
  computeWorkPlanTotals,
  evaluateSnapshotKpisForMonth,
} from "./hc-report-helpers";
import type { HcExportOptions, HcExportSnapshot } from "./hc-types";

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: `FF${stripHash(EXPORT_COLORS.border)}` } },
  left: { style: "thin", color: { argb: `FF${stripHash(EXPORT_COLORS.border)}` } },
  bottom: { style: "thin", color: { argb: `FF${stripHash(EXPORT_COLORS.border)}` } },
  right: { style: "thin", color: { argb: `FF${stripHash(EXPORT_COLORS.border)}` } },
};

function argb(hex: string): string {
  return `FF${stripHash(hex)}`;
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

function applyBrandingHeader(
  sheet: ExcelJS.Worksheet,
  branding: ExportBranding,
  logoImageId: number | null,
  docTitle: string,
  metaLine: string,
  exportedLabel: string,
  totalCols: number
): number {
  const lastCol = columnLetter(totalCols);
  const colAWidth = sheet.getColumn(1).width ?? 10;
  const spanTwo = logoImageId !== null && colAWidth < 12 && totalCols >= 3;
  const startCol = logoImageId === null ? "A" : spanTwo ? "C" : "B";

  sheet.mergeCells(`${startCol}1:${lastCol}1`);
  sheet.mergeCells(`${startCol}2:${lastCol}2`);
  sheet.mergeCells(`A3:${lastCol}3`);

  if (logoImageId !== null) {
    sheet.mergeCells(spanTwo ? "A1:B2" : "A1:A2");
    sheet.addImage(logoImageId, {
      tl: { col: 0.12, row: 0.12 },
      ext: { width: 68, height: 32 },
    });
  }

  sheet.getRow(1).height = 24;
  const c1 = sheet.getCell(`${startCol}1`);
  c1.value = branding.companyName.toUpperCase();
  c1.font = {
    name: "Calibri",
    size: 13,
    bold: true,
    color: { argb: argb(branding.primaryDarkColor) },
  };
  c1.alignment = { vertical: "middle", horizontal: "left" };

  sheet.getRow(2).height = 17;
  const c2 = sheet.getCell(`${startCol}2`);
  c2.value = branding.address;
  c2.font = {
    name: "Calibri",
    size: 9,
    color: { argb: argb(EXPORT_COLORS.muted) },
  };
  c2.alignment = { vertical: "middle", horizontal: "left" };

  sheet.getRow(3).height = 22;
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

  sheet.getRow(4).height = 8;
  return 5;
}

function configureLandscapeSheet(sheet: ExcelJS.Worksheet) {
  sheet.views = [{ showGridLines: true }];
  sheet.pageSetup = {
    paperSize: 9, // A4
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: EXPORT_PAPER.marginExcelLandscape,
  };
}

function addSectionHeader(
  sheet: ExcelJS.Worksheet,
  rowNum: number,
  title: string,
  totalCols: number,
  branding: ExportBranding
): number {
  const lastCol = columnLetter(totalCols);
  sheet.mergeCells(`A${rowNum}:${lastCol}${rowNum}`);
  const row = sheet.getRow(rowNum);
  row.height = 22;
  const cell = sheet.getCell(`A${rowNum}`);
  cell.value = title;
  cell.font = {
    name: "Calibri",
    size: 10.5,
    bold: true,
    color: { argb: argb(branding.primaryDarkColor) },
  };
  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: argb(branding.primarySoftColor) },
  };
  cell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
  cell.border = THIN_BORDER;
  return rowNum + 1;
}

function styleTableHeaderRow(
  row: ExcelJS.Row,
  totalCols: number,
  branding: ExportBranding
) {
  row.height = 22;
  for (let c = 1; c <= totalCols; c += 1) {
    const cell = row.getCell(c);
    cell.font = {
      name: "Calibri",
      size: 9.5,
      bold: true,
      color: { argb: "FFFFFFFF" },
    };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argb(branding.primaryDarkColor) },
    };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function styleDataRow(row: ExcelJS.Row, totalCols: number, striped: boolean) {
  row.height = 20;
  for (let c = 1; c <= totalCols; c += 1) {
    const cell = row.getCell(c);
    cell.font = {
      name: "Calibri",
      size: 9.5,
      color: { argb: argb(EXPORT_COLORS.body) },
    };
    if (striped) {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: argb(EXPORT_COLORS.surfaceMuted) },
      };
    }
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = THIN_BORDER;
  }
}

function applyStatusCellStyle(
  cell: ExcelJS.Cell,
  status: HcPerformanceStatus
) {
  const palette =
    status === "on_track"
      ? { bg: "FFE6F4EC", text: "FF005A30" }
      : status === "at_risk"
        ? { bg: "FFFEF3C7", text: "FF92400E" }
        : { bg: "FFFEE2E2", text: "FF991B1B" };

  cell.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: palette.bg },
  };
  cell.font = {
    name: "Calibri",
    size: 9.5,
    bold: true,
    color: { argb: palette.text },
  };
  cell.alignment = { vertical: "middle", horizontal: "center" };
}

function appendSignatureBlock(
  sheet: ExcelJS.Worksheet,
  branding: ExportBranding,
  startRow: number,
  totalCols: number
) {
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
  sheet.getRow(spaceRow).height = 42;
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
    lCell.font = {
      name: "Calibri",
      size: 9.5,
      bold: true,
      color: { argb: argb(EXPORT_COLORS.body) },
    };
    lCell.alignment = { horizontal: "center", vertical: "middle" };

    const nCell = sheet.getCell(`${startL}${nameRow}`);
    nCell.value = col.name || "( .................................... )";
    nCell.font = {
      name: "Calibri",
      size: 9.5,
      bold: Boolean(col.name),
      color: {
        argb: argb(col.name ? EXPORT_COLORS.text : EXPORT_COLORS.muted),
      },
    };
    nCell.alignment = { horizontal: "center", vertical: "middle" };

    const dCell = sheet.getCell(`${startL}${dateRow}`);
    dCell.value = "Tanggal: .... / .... / ........";
    dCell.font = {
      name: "Calibri",
      size: 8.5,
      color: { argb: argb(EXPORT_COLORS.muted) },
    };
    dCell.alignment = { horizontal: "center", vertical: "middle" };

    for (const r of [labelRow, spaceRow, nameRow, dateRow]) {
      for (let c = cStart; c <= cEnd; c += 1) {
        const cell = sheet.getRow(r).getCell(c);
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: argb(EXPORT_COLORS.surfaceMuted) },
        };
        cell.border = THIN_BORDER;
      }
    }
  });
}

function buildAnnualWorkPlanSheets(
  workbook: ExcelJS.Workbook,
  snapshot: HcExportSnapshot,
  logoImageId: number | null,
  exportedLabel: string
) {
  const { branding, planningYear, objectives, workstreams, programs } = snapshot;
  const totals = computeWorkPlanTotals(programs);
  const docTitle = `ANNUAL WORK PLAN HC ${planningYear.year}`;
  const metaLine = `${planningYear.title} (${PLANNING_YEAR_STATUS_LABELS[planningYear.status]})`;

  // Sheet 1: Ringkasan & Strategi
  const s1 = workbook.addWorksheet("Ringkasan & Strategi");
  configureLandscapeSheet(s1);
  s1.columns = [
    { width: 14 },
    { width: 32 },
    { width: 22 },
    { width: 34 },
    { width: 18 },
    { width: 22 },
  ];
  let r = applyBrandingHeader(
    s1,
    branding,
    logoImageId,
    docTitle,
    metaLine,
    exportedLabel,
    6
  );

  r = addSectionHeader(s1, r, "Ringkasan Eksekutif", 6, branding);
  const summaryPairs: Array<[string, string | number, string, string | number]> = [
    [
      "Tahun Perencanaan",
      `${planningYear.year} — ${planningYear.title}`,
      "Status Baseline",
      PLANNING_YEAR_STATUS_LABELS[planningYear.status],
    ],
    [
      "Jumlah Workstream",
      workstreams.length,
      "Jumlah Program",
      `${totals.totalPrograms} (${totals.approvedLockedPrograms} terkunci)`,
    ],
    [
      "Jumlah KPI / Aktivitas",
      `${totals.totalKpis} KPI / ${totals.totalActivities} Aktivitas`,
      "Rata-rata Progres",
      `${totals.avgProgressPct}%`,
    ],
    [
      "Total Budget Plan (IDR)",
      totals.totalBudgetPlan,
      "Total Budget Actual (IDR)",
      totals.totalBudgetActual,
    ],
    [
      "Threshold On Track / At Risk",
      `>= ${planningYear.on_track_min_pct}% / >= ${planningYear.at_risk_min_pct}%`,
      "Serapan Budget",
      `${totals.budgetAbsorptionPct}%`,
    ],
  ];

  summaryPairs.forEach(([k1, v1, k2, v2], idx) => {
    const row = s1.getRow(r);
    row.getCell(1).value = k1;
    s1.mergeCells(`B${r}:C${r}`);
    row.getCell(2).value = v1;
    row.getCell(4).value = k2;
    s1.mergeCells(`E${r}:F${r}`);
    row.getCell(5).value = v2;
    styleDataRow(row, 6, idx % 2 === 1);
    row.getCell(1).font = { name: "Calibri", size: 9.5, bold: true };
    row.getCell(4).font = { name: "Calibri", size: 9.5, bold: true };
    if (typeof v1 === "number" && k1.includes("IDR")) {
      row.getCell(2).numFmt = "#,##0";
    }
    if (typeof v2 === "number" && k2.includes("IDR")) {
      row.getCell(5).numFmt = "#,##0";
    }
    r += 1;
  });

  if (planningYear.strategy_summary) {
    r += 1;
    r = addSectionHeader(
      s1,
      r,
      `Strategi & Arah Kebijakan HC ${planningYear.year}`,
      6,
      branding
    );
    s1.mergeCells(`A${r}:F${r}`);
    const sRow = s1.getRow(r);
    sRow.getCell(1).value = planningYear.strategy_summary;
    styleDataRow(sRow, 6, false);
    sRow.height = 48;
    r += 1;
  }

  r += 1;
  r = addSectionHeader(s1, r, "HC Objectives & Priorities", 6, branding);
  const objHeader = s1.getRow(r);
  objHeader.values = ["Kode", "Objective", "Prioritas", "Deskripsi", "", ""];
  s1.mergeCells(`D${r}:F${r}`);
  styleTableHeaderRow(objHeader, 6, branding);
  r += 1;

  objectives.forEach((obj, idx) => {
    const row = s1.getRow(r);
    row.getCell(1).value = obj.code || "-";
    row.getCell(2).value = obj.title;
    row.getCell(3).value = OBJECTIVE_PRIORITY_LABELS[obj.priority];
    s1.mergeCells(`D${r}:F${r}`);
    row.getCell(4).value = obj.description || "-";
    styleDataRow(row, 6, idx % 2 === 1);
    row.getCell(3).alignment = { vertical: "middle", horizontal: "center" };
    r += 1;
  });

  r += 1;
  r = addSectionHeader(s1, r, "Daftar Workstream HC", 6, branding);
  const wsHeader = s1.getRow(r);
  wsHeader.values = [
    "Kode",
    "Nama Workstream",
    "Objective Terkait",
    "Deskripsi",
    "Jml Program",
    "Total Budget Plan (IDR)",
  ];
  styleTableHeaderRow(wsHeader, 6, branding);
  r += 1;

  workstreams.forEach((ws, idx) => {
    const row = s1.getRow(r);
    row.values = [
      ws.code || "-",
      ws.name,
      ws.objectiveTitle || "-",
      ws.description || "-",
      ws.programCount,
      ws.budgetPlanTotal,
    ];
    styleDataRow(row, 6, idx % 2 === 1);
    row.getCell(5).alignment = { vertical: "middle", horizontal: "center" };
    row.getCell(6).numFmt = "#,##0";
    row.getCell(6).alignment = { vertical: "middle", horizontal: "right" };
    r += 1;
  });

  r += 2;
  appendSignatureBlock(s1, branding, r, 6);

  // Sheet 2: Program & KPI
  const s2 = workbook.addWorksheet("Program & KPI");
  configureLandscapeSheet(s2);
  s2.columns = [
    { width: 18 },
    { width: 12 },
    { width: 28 },
    { width: 18 },
    { width: 16 },
    { width: 28 },
    { width: 12 },
    { width: 14 },
    { width: 14 },
    { width: 12 },
    { width: 14 },
  ];
  let r2 = applyBrandingHeader(
    s2,
    branding,
    logoImageId,
    docTitle,
    "Rincian Program & KPI Tahunan / Bulanan",
    exportedLabel,
    11
  );

  const pHeader = s2.getRow(r2);
  pHeader.values = [
    "Workstream",
    "Kode Prog.",
    "Nama Program",
    "Jadwal",
    "Status Approval",
    "Nama KPI",
    "Frekuensi",
    "Target",
    "Aktual",
    "Capaian (%)",
    "Status KPI",
  ];
  styleTableHeaderRow(pHeader, 11, branding);
  r2 += 1;

  let kpiRowIdx = 0;
  programs.forEach((prog) => {
    const schedule = `${formatExportDate(prog.start_date)} – ${formatExportDate(prog.end_date)}`;
    const approval = PROGRAM_APPROVAL_STATUS_LABELS[prog.approval_status];

    if (prog.kpis.length === 0) {
      const row = s2.getRow(r2);
      row.values = [
        prog.workstreamName,
        prog.code || "-",
        prog.title,
        schedule,
        approval,
        "(Belum ada KPI)",
        "-",
        "-",
        "-",
        "-",
        "-",
      ];
      styleDataRow(row, 11, kpiRowIdx % 2 === 1);
      r2 += 1;
      kpiRowIdx += 1;
      return;
    }

    prog.kpis.forEach((kpi) => {
      const row = s2.getRow(r2);
      row.values = [
        prog.workstreamName,
        prog.code || "-",
        prog.title,
        schedule,
        approval,
        `${kpi.name} (${kpi.unit})`,
        KPI_FREQUENCY_LABELS[kpi.tracking_frequency],
        Number(kpi.target_value),
        Number(kpi.actual_value),
        Number(kpi.achievement_pct),
        PERFORMANCE_STATUS_LABELS[kpi.performance_status],
      ];
      styleDataRow(row, 11, kpiRowIdx % 2 === 1);
      row.getCell(8).numFmt = "#,##0.##";
      row.getCell(9).numFmt = "#,##0.##";
      row.getCell(10).numFmt = '0.00"%"';
      applyStatusCellStyle(row.getCell(11), kpi.performance_status);
      r2 += 1;
      kpiRowIdx += 1;
    });
  });

  // Sheet 3: Aktivitas & Budget
  const s3 = workbook.addWorksheet("Aktivitas & Budget");
  configureLandscapeSheet(s3);
  s3.columns = [
    { width: 18 },
    { width: 26 },
    { width: 28 },
    { width: 18 },
    { width: 20 },
    { width: 10 },
    { width: 12 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
    { width: 18 },
  ];
  let r3 = applyBrandingHeader(
    s3,
    branding,
    logoImageId,
    docTitle,
    "Rincian Aktivitas, PIC & Budget per Aktivitas",
    exportedLabel,
    11
  );

  const aHeader = s3.getRow(r3);
  aHeader.values = [
    "Workstream",
    "Program",
    "Nama Aktivitas",
    "PIC",
    "Jadwal",
    "Bobot",
    "Progres (%)",
    "Status",
    "Budget Plan (IDR)",
    "Budget Actual (IDR)",
    "Selisih (IDR)",
  ];
  styleTableHeaderRow(aHeader, 11, branding);
  r3 += 1;

  let actRowIdx = 0;
  let sumPlan = 0;
  let sumActual = 0;
  programs.forEach((prog) => {
    prog.activities.forEach((act) => {
      const plan = Number(act.budget_plan || 0);
      const actual = Number(act.budget_actual || 0);
      sumPlan += plan;
      sumActual += actual;

      const row = s3.getRow(r3);
      row.values = [
        prog.workstreamName,
        `${prog.code ? `[${prog.code}] ` : ""}${prog.title}`,
        act.title,
        act.picName || "-",
        `${formatExportDate(act.start_date)} – ${formatExportDate(act.due_date)}`,
        Number(act.weight),
        Number(act.progress_pct),
        ACTIVITY_STATUS_LABELS[act.status],
        plan,
        actual,
        actual - plan,
      ];
      styleDataRow(row, 11, actRowIdx % 2 === 1);
      row.getCell(6).numFmt = "0.##";
      row.getCell(7).numFmt = '0.00"%"';
      row.getCell(9).numFmt = "#,##0";
      row.getCell(10).numFmt = "#,##0";
      row.getCell(11).numFmt = "#,##0";
      r3 += 1;
      actRowIdx += 1;
    });
  });

  // Total row
  const totalRow = s3.getRow(r3);
  s3.mergeCells(`A${r3}:H${r3}`);
  totalRow.getCell(1).value = "TOTAL ANGGARAN SELURUH AKTIVITAS";
  totalRow.getCell(9).value = sumPlan;
  totalRow.getCell(10).value = sumActual;
  totalRow.getCell(11).value = sumActual - sumPlan;
  styleDataRow(totalRow, 11, false);
  for (let c = 1; c <= 11; c += 1) {
    totalRow.getCell(c).font = {
      name: "Calibri",
      size: 10,
      bold: true,
      color: { argb: argb(branding.primaryDarkColor) },
    };
    totalRow.getCell(c).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: argb(branding.primarySoftColor) },
    };
  }
  totalRow.getCell(9).numFmt = "#,##0";
  totalRow.getCell(10).numFmt = "#,##0";
  totalRow.getCell(11).numFmt = "#,##0";
}

function appendCorrectiveActionsSheet(
  workbook: ExcelJS.Workbook,
  snapshot: HcExportSnapshot,
  logoImageId: number | null,
  docTitle: string,
  exportedLabel: string
) {
  const { branding, correctiveActions } = snapshot;
  const sheet = workbook.addWorksheet("Corrective Actions");
  configureLandscapeSheet(sheet);
  sheet.columns = [
    { width: 20 },
    { width: 12 },
    { width: 24 },
    { width: 22 },
    { width: 28 },
    { width: 28 },
    { width: 18 },
    { width: 14 },
    { width: 18 },
    { width: 14 },
    { width: 24 },
  ];

  let r = applyBrandingHeader(
    sheet,
    branding,
    logoImageId,
    docTitle,
    "Rekap Recovery Action & Escalation to HC Head",
    exportedLabel,
    11
  );

  const header = sheet.getRow(r);
  header.values = [
    "Tipe Aksi",
    "Trigger",
    "Program",
    "KPI Terkait",
    "Deskripsi Isu",
    "Rencana Aksi",
    "Owner",
    "Deadline",
    "Status",
    "Eskalasi HC Head",
    "Catatan Resolusi",
  ];
  styleTableHeaderRow(header, 11, branding);
  r += 1;

  correctiveActions.forEach((ca, idx) => {
    const row = sheet.getRow(r);
    row.values = [
      CORRECTIVE_ACTION_TYPE_LABELS[ca.action_type],
      ca.trigger_status === "critical" ? "Critical" : "At Risk",
      `${ca.programCode ? `[${ca.programCode}] ` : ""}${ca.programTitle || "-"}`,
      ca.kpiName || "-",
      ca.issue_description,
      ca.action_plan,
      ca.ownerName,
      formatExportDate(ca.deadline),
      CORRECTIVE_ACTION_STATUS_LABELS[ca.status],
      ca.escalated_to_hc_head ? "Ya" : "Tidak",
      ca.resolution_note || "-",
    ];
    styleDataRow(row, 11, idx % 2 === 1);
    row.getCell(8).alignment = { vertical: "middle", horizontal: "center" };
    row.getCell(10).alignment = { vertical: "middle", horizontal: "center" };
    r += 1;
  });
}

function buildReviewKpiSheet(
  workbook: ExcelJS.Workbook,
  snapshot: HcExportSnapshot,
  logoImageId: number | null,
  docTitle: string,
  metaLine: string,
  exportedLabel: string,
  sheetName: string,
  month: number
) {
  const { branding, planningYear, kpis } = snapshot;
  const period = evaluateSnapshotKpisForMonth(kpis, month, {
    onTrackMinPct: planningYear.on_track_min_pct,
    atRiskMinPct: planningYear.at_risk_min_pct,
  });

  const sheet = workbook.addWorksheet(sheetName);
  configureLandscapeSheet(sheet);
  sheet.columns = [
    { width: 20 },
    { width: 26 },
    { width: 28 },
    { width: 12 },
    { width: 10 },
    { width: 14 },
    { width: 16 },
    { width: 14 },
    { width: 13 },
    { width: 14 },
    { width: 14 },
  ];

  let r = applyBrandingHeader(
    sheet,
    branding,
    logoImageId,
    docTitle,
    metaLine,
    exportedLabel,
    11
  );

  const header = sheet.getRow(r);
  header.values = [
    "Workstream",
    "Program",
    "Nama KPI",
    "Frekuensi",
    "Satuan",
    "Target",
    "Target Pro-Rata YTD",
    "Aktual",
    "Capaian (%)",
    "Deviasi",
    "Status KPI",
  ];
  styleTableHeaderRow(header, 11, branding);
  r += 1;

  period.rows.forEach((rowData, idx) => {
    const row = sheet.getRow(r);
    row.values = [
      rowData.workstreamName,
      `${rowData.programCode ? `[${rowData.programCode}] ` : ""}${rowData.programTitle}`,
      rowData.kpiName,
      KPI_FREQUENCY_LABELS[rowData.trackingFrequency],
      rowData.unit,
      rowData.targetValue,
      rowData.proRataTargetValue ?? "-",
      rowData.actualValue,
      rowData.achievementPct,
      rowData.deviationValue,
      PERFORMANCE_STATUS_LABELS[rowData.status],
    ];
    styleDataRow(row, 11, idx % 2 === 1);
    row.getCell(6).numFmt = "#,##0.##";
    if (typeof rowData.proRataTargetValue === "number") {
      row.getCell(7).numFmt = "#,##0.##";
    }
    row.getCell(8).numFmt = "#,##0.##";
    row.getCell(9).numFmt = '0.00"%"';
    row.getCell(10).numFmt = "#,##0.##";
    applyStatusCellStyle(row.getCell(11), rowData.status);
    r += 1;
  });

  return period;
}

function buildMonthlyReviewSheets(
  workbook: ExcelJS.Workbook,
  snapshot: HcExportSnapshot,
  logoImageId: number | null,
  exportedLabel: string,
  month: number
) {
  const { branding, planningYear, kpis, monthlyReviews, correctiveActions } =
    snapshot;
  const monthLabel = MONTH_FULL_LABELS_ID[month - 1] ?? `Bulan ${month}`;
  const docTitle = `LAPORAN MONTHLY REVIEW HC — ${monthLabel.toUpperCase()} ${planningYear.year}`;
  const reviewRecord = monthlyReviews.find((r) => r.month === month);

  const period = evaluateSnapshotKpisForMonth(kpis, month, {
    onTrackMinPct: planningYear.on_track_min_pct,
    atRiskMinPct: planningYear.at_risk_min_pct,
  });

  // Sheet 1: Ringkasan Review
  const s1 = workbook.addWorksheet("Ringkasan Review");
  configureLandscapeSheet(s1);
  s1.columns = [
    { width: 22 },
    { width: 28 },
    { width: 22 },
    { width: 28 },
    { width: 18 },
    { width: 18 },
  ];

  let r = applyBrandingHeader(
    s1,
    branding,
    logoImageId,
    docTitle,
    planningYear.title,
    exportedLabel,
    6
  );

  r = addSectionHeader(s1, r, "Ringkasan Status KPI & Review Bulanan", 6, branding);
  const openCa = correctiveActions.filter((a) => a.status !== "closed").length;
  const rows: Array<[string, string | number, string, string | number]> = [
    [
      "Periode Review",
      `${monthLabel} ${planningYear.year}`,
      "Status Keseluruhan",
      PERFORMANCE_STATUS_LABELS[period.overallStatus],
    ],
    [
      "Total KPI",
      period.summary.total,
      "KPI On Track",
      period.summary.onTrack,
    ],
    [
      "KPI At Risk",
      period.summary.atRisk,
      "KPI Critical",
      period.summary.critical,
    ],
    [
      "Corrective Action Terbuka",
      openCa,
      "Direview Oleh",
      reviewRecord?.reviewedByName ?? "-",
    ],
  ];

  rows.forEach(([k1, v1, k2, v2], idx) => {
    const row = s1.getRow(r);
    row.getCell(1).value = k1;
    s1.mergeCells(`B${r}:C${r}`);
    row.getCell(2).value = v1;
    row.getCell(4).value = k2;
    s1.mergeCells(`E${r}:F${r}`);
    row.getCell(5).value = v2;
    styleDataRow(row, 6, idx % 2 === 1);
    row.getCell(1).font = { name: "Calibri", size: 9.5, bold: true };
    row.getCell(4).font = { name: "Calibri", size: 9.5, bold: true };
    r += 1;
  });

  r += 1;
  r = addSectionHeader(s1, r, "Ringkasan Eksekutif Bulanan", 6, branding);
  s1.mergeCells(`A${r}:F${r}`);
  const sumRow = s1.getRow(r);
  sumRow.getCell(1).value = reviewRecord?.summary || "-";
  styleDataRow(sumRow, 6, false);
  sumRow.height = 48;
  r += 1;

  r += 1;
  r = addSectionHeader(s1, r, "Catatan Deviasi & Risiko", 6, branding);
  s1.mergeCells(`A${r}:F${r}`);
  const devRow = s1.getRow(r);
  devRow.getCell(1).value = reviewRecord?.deviations_notes || "-";
  styleDataRow(devRow, 6, false);
  devRow.height = 48;
  r += 2;

  appendSignatureBlock(s1, branding, r, 6);

  // Sheet 2: Rekap KPI
  buildReviewKpiSheet(
    workbook,
    snapshot,
    logoImageId,
    docTitle,
    `Rekap KPI Periode ${monthLabel} ${planningYear.year}`,
    exportedLabel,
    "Rekap KPI",
    month
  );

  // Sheet 3: Corrective Actions
  appendCorrectiveActionsSheet(
    workbook,
    snapshot,
    logoImageId,
    docTitle,
    exportedLabel
  );
}

function buildQuarterlyReviewSheets(
  workbook: ExcelJS.Workbook,
  snapshot: HcExportSnapshot,
  logoImageId: number | null,
  exportedLabel: string,
  quarter: 1 | 2 | 3 | 4
) {
  const { branding, planningYear, programs, quarterlyReviews, correctiveActions } =
    snapshot;
  const [m1, , m3] = getQuarterMonths(quarter);
  const rangeLabel = `${MONTH_SHORT_LABELS_ID[m1 - 1]} – ${MONTH_SHORT_LABELS_ID[m3 - 1]} ${planningYear.year}`;
  const docTitle = `LAPORAN QUARTERLY STRATEGIC REVIEW HC — Q${quarter} ${planningYear.year}`;
  const qRecord = quarterlyReviews.find((r) => r.quarter === quarter);
  const totals = computeWorkPlanTotals(programs);

  const s1 = workbook.addWorksheet(`Strategic Review Q${quarter}`);
  configureLandscapeSheet(s1);
  s1.columns = [
    { width: 22 },
    { width: 28 },
    { width: 22 },
    { width: 28 },
    { width: 18 },
    { width: 18 },
  ];

  let r = applyBrandingHeader(
    s1,
    branding,
    logoImageId,
    docTitle,
    `Periode ${rangeLabel}`,
    exportedLabel,
    6
  );

  const period = buildReviewKpiSheet(
    workbook,
    snapshot,
    logoImageId,
    docTitle,
    `Rekap KPI Posisi Akhir Q${quarter} (${MONTH_FULL_LABELS_ID[m3 - 1]} ${planningYear.year})`,
    exportedLabel,
    `Rekap KPI Q${quarter}`,
    m3
  );

  r = addSectionHeader(s1, r, `Ringkasan Kuartal Q${quarter}`, 6, branding);
  const openCa = correctiveActions.filter((a) => a.status !== "closed").length;
  const rows: Array<[string, string | number, string, string | number]> = [
    [
      "Periode Kuartal",
      `Q${quarter} (${rangeLabel})`,
      "Status KPI Akhir Kuartal",
      PERFORMANCE_STATUS_LABELS[period.overallStatus],
    ],
    [
      "Rata-rata Progres Program",
      `${totals.avgProgressPct}%`,
      "Serapan Budget",
      `${totals.budgetAbsorptionPct}%`,
    ],
    [
      "Distribusi KPI",
      `${period.summary.onTrack} On Track · ${period.summary.atRisk} At Risk · ${period.summary.critical} Critical`,
      "Corrective Action Terbuka",
      openCa,
    ],
    [
      "Direview Oleh",
      qRecord?.reviewedByName ?? "-",
      "Tanggal Review",
      formatExportDate(qRecord?.reviewed_at),
    ],
  ];

  rows.forEach(([k1, v1, k2, v2], idx) => {
    const row = s1.getRow(r);
    row.getCell(1).value = k1;
    s1.mergeCells(`B${r}:C${r}`);
    row.getCell(2).value = v1;
    row.getCell(4).value = k2;
    s1.mergeCells(`E${r}:F${r}`);
    row.getCell(5).value = v2;
    styleDataRow(row, 6, idx % 2 === 1);
    row.getCell(1).font = { name: "Calibri", size: 9.5, bold: true };
    row.getCell(4).font = { name: "Calibri", size: 9.5, bold: true };
    r += 1;
  });

  const sections: Array<[string, string]> = [
    ["Ringkasan Strategis Kuartalan", qRecord?.strategic_summary || "-"],
    [
      "Penyesuaian Prioritas (Update Priorities if Required)",
      qRecord?.priority_updates || "-",
    ],
    [
      "Catatan untuk Siklus Perencanaan Berikutnya",
      qRecord?.next_cycle_notes || "-",
    ],
  ];

  for (const [title, body] of sections) {
    r += 1;
    r = addSectionHeader(s1, r, title, 6, branding);
    s1.mergeCells(`A${r}:F${r}`);
    const row = s1.getRow(r);
    row.getCell(1).value = body;
    styleDataRow(row, 6, false);
    row.height = 48;
    r += 1;
  }

  r += 2;
  appendSignatureBlock(s1, branding, r, 6);

  appendCorrectiveActionsSheet(
    workbook,
    snapshot,
    logoImageId,
    docTitle,
    exportedLabel
  );
}

export async function generateHcXlsxExport(
  snapshot: HcExportSnapshot,
  options: HcExportOptions
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = snapshot.branding.companyName;
  workbook.created = snapshot.exportedAt;
  workbook.modified = snapshot.exportedAt;

  const logoBuffer = loadCompanyLogoPng(snapshot.branding.logoPath);
  const logoImageId = logoBuffer
    ? workbook.addImage({
        base64: `data:image/png;base64,${logoBuffer.toString("base64")}`,
        extension: "png",
      })
    : null;

  const exportedLabel = formatExportTimestamp(snapshot.exportedAt);

  if (options.type === "annual_work_plan") {
    buildAnnualWorkPlanSheets(workbook, snapshot, logoImageId, exportedLabel);
  } else if (options.type === "monthly_review") {
    buildMonthlyReviewSheets(
      workbook,
      snapshot,
      logoImageId,
      exportedLabel,
      options.month ?? 1
    );
  } else {
    buildQuarterlyReviewSheets(
      workbook,
      snapshot,
      logoImageId,
      exportedLabel,
      options.quarter ?? 1
    );
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
