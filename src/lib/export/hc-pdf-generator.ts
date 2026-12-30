import "server-only";

import PDFDocument from "pdfkit";
import {
  EXPORT_COLORS,
  EXPORT_PAPER,
  formatExportDate,
  formatExportTimestamp,
  getSignatureColumns,
  loadCompanyLogoPng,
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
  formatIdr,
  formatNumberId,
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

interface PageMetrics {
  pageWidth: number;
  pageHeight: number;
  marginLeft: number;
  marginRight: number;
  marginTop: number;
  marginBottom: number;
  contentWidth: number;
  contentTopY: number;
  contentBottomY: number;
}

const LANDSCAPE_METRICS: PageMetrics = {
  pageWidth: EXPORT_PAPER.a4LandscapePt.width,
  pageHeight: EXPORT_PAPER.a4LandscapePt.height,
  marginLeft: EXPORT_PAPER.marginLandscapePt.left,
  marginRight: EXPORT_PAPER.marginLandscapePt.right,
  marginTop: EXPORT_PAPER.marginLandscapePt.top,
  marginBottom: EXPORT_PAPER.marginLandscapePt.bottom,
  contentWidth:
    EXPORT_PAPER.a4LandscapePt.width -
    EXPORT_PAPER.marginLandscapePt.left -
    EXPORT_PAPER.marginLandscapePt.right,
  contentTopY: EXPORT_PAPER.marginLandscapePt.top + 54,
  contentBottomY:
    EXPORT_PAPER.a4LandscapePt.height - EXPORT_PAPER.marginLandscapePt.bottom - 20,
};

interface TableColumn {
  header: string;
  width: number;
  align?: "left" | "center" | "right";
}

function statusColors(status: HcPerformanceStatus): {
  bg: string;
  text: string;
} {
  if (status === "on_track") return { bg: "#E6F4EC", text: "#005A30" };
  if (status === "at_risk") return { bg: "#FEF3C7", text: "#92400E" };
  return { bg: "#FEE2E2", text: "#991B1B" };
}

function drawHeader(
  doc: PDFKit.PDFDocument,
  branding: ExportBranding,
  logoBuffer: Buffer | null,
  docTitle: string,
  metaLine: string,
  exportedLabel: string
) {
  const m = LANDSCAPE_METRICS;
  doc.save();
  doc.rect(0, 0, m.pageWidth, 6).fill(branding.primaryColor);

  doc
    .fillOpacity(0.16)
    .polygon(
      [m.pageWidth - 78, 6],
      [m.pageWidth - 26, 6],
      [m.pageWidth - 52, 42]
    )
    .fill(branding.accentColor);
  doc
    .fillOpacity(0.12)
    .polygon(
      [m.pageWidth - 42, 6],
      [m.pageWidth - 6, 6],
      [m.pageWidth - 24, 30]
    )
    .fill(branding.secondaryColor);
  doc.fillOpacity(1);

  const headerY = m.marginTop - 16;
  let textStartX = m.marginLeft;

  if (logoBuffer) {
    try {
      doc.image(logoBuffer, m.marginLeft, headerY, {
        fit: [64, 30],
        valign: "center",
      });
      textStartX = m.marginLeft + 74;
    } catch {
      textStartX = m.marginLeft;
    }
  }

  const leftWidth = Math.max(140, m.contentWidth * 0.52 - (textStartX - m.marginLeft));
  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(branding.primaryDarkColor)
    .text(branding.companyName.toUpperCase(), textStartX, headerY + 1, {
      width: leftWidth,
      lineBreak: false,
    });

  doc
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(EXPORT_COLORS.muted)
    .text(branding.address, textStartX, headerY + 15, {
      width: leftWidth,
      ellipsis: true,
      lineBreak: false,
    });

  const rightWidth = m.contentWidth * 0.45;
  const rightX = m.pageWidth - m.marginRight - rightWidth;
  doc
    .font("Helvetica-Bold")
    .fontSize(10.5)
    .fillColor(EXPORT_COLORS.text)
    .text(docTitle, rightX, headerY + 1, {
      width: rightWidth,
      align: "right",
      lineBreak: false,
    });

  doc
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(EXPORT_COLORS.muted)
    .text(`${metaLine} · Cetak: ${exportedLabel}`, rightX, headerY + 15, {
      width: rightWidth,
      align: "right",
      lineBreak: false,
    });

  const ruleY = headerY + 38;
  doc
    .moveTo(m.marginLeft, ruleY)
    .lineTo(m.pageWidth - m.marginRight, ruleY)
    .lineWidth(1.5)
    .strokeColor(branding.primaryColor)
    .stroke();
  doc.restore();
}

function drawFooterAllPages(
  doc: PDFKit.PDFDocument,
  branding: ExportBranding,
  exportedByName: string
) {
  const m = LANDSCAPE_METRICS;
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    const footerY = m.pageHeight - m.marginBottom - 10;

    doc.save();
    doc
      .moveTo(m.marginLeft, footerY - 4)
      .lineTo(m.pageWidth - m.marginRight, footerY - 4)
      .lineWidth(0.6)
      .strokeColor(EXPORT_COLORS.border)
      .stroke();

    doc
      .font("Helvetica")
      .fontSize(7.2)
      .fillColor(EXPORT_COLORS.muted)
      .text(
        `${branding.companyName} — Dokumen Internal Human Capital · Diekspor oleh: ${exportedByName}`,
        m.marginLeft,
        footerY,
        { width: m.contentWidth * 0.72, lineBreak: false }
      );

    doc
      .font("Helvetica-Bold")
      .fontSize(7.2)
      .fillColor(EXPORT_COLORS.body)
      .text(
        `Halaman ${i + 1} dari ${range.count}`,
        m.marginLeft + m.contentWidth * 0.72,
        footerY,
        { width: m.contentWidth * 0.28, align: "right", lineBreak: false }
      );
    doc.restore();
  }
}

class HcPdfCanvas {
  readonly doc: PDFKit.PDFDocument;
  readonly branding: ExportBranding;
  readonly logoBuffer: Buffer | null;
  readonly docTitle: string;
  readonly metaLine: string;
  readonly exportedLabel: string;
  cursorY: number;

  constructor(
    doc: PDFKit.PDFDocument,
    branding: ExportBranding,
    logoBuffer: Buffer | null,
    docTitle: string,
    metaLine: string,
    exportedLabel: string
  ) {
    this.doc = doc;
    this.branding = branding;
    this.logoBuffer = logoBuffer;
    this.docTitle = docTitle;
    this.metaLine = metaLine;
    this.exportedLabel = exportedLabel;
    this.cursorY = LANDSCAPE_METRICS.contentTopY;
    drawHeader(doc, branding, logoBuffer, docTitle, metaLine, exportedLabel);
  }

  newPage(): number {
    this.doc.addPage({
      size: [LANDSCAPE_METRICS.pageWidth, LANDSCAPE_METRICS.pageHeight],
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });
    drawHeader(
      this.doc,
      this.branding,
      this.logoBuffer,
      this.docTitle,
      this.metaLine,
      this.exportedLabel
    );
    this.cursorY = LANDSCAPE_METRICS.contentTopY;
    return this.cursorY;
  }

  ensureSpace(requiredHeight: number): number {
    if (this.cursorY + requiredHeight > LANDSCAPE_METRICS.contentBottomY) {
      return this.newPage();
    }
    return this.cursorY;
  }

  drawSectionTitle(title: string, subtitle?: string) {
    this.ensureSpace(subtitle ? 32 : 22);
    const m = LANDSCAPE_METRICS;
    const y = this.cursorY;

    this.doc.save();
    this.doc
      .rect(m.marginLeft, y, 3.5, subtitle ? 22 : 14)
      .fill(this.branding.primaryColor);

    this.doc
      .font("Helvetica-Bold")
      .fontSize(10)
      .fillColor(this.branding.primaryDarkColor)
      .text(title, m.marginLeft + 9, y, { width: m.contentWidth - 10 });

    if (subtitle) {
      this.doc
        .font("Helvetica")
        .fontSize(7.8)
        .fillColor(EXPORT_COLORS.muted)
        .text(subtitle, m.marginLeft + 9, y + 13, { width: m.contentWidth - 10 });
    }
    this.doc.restore();
    this.cursorY = y + (subtitle ? 29 : 19);
  }

  drawSummaryCards(
    cards: Array<{ label: string; value: string; sub?: string; accent?: string }>
  ) {
    const m = LANDSCAPE_METRICS;
    const gap = 8;
    const cardHeight = 46;
    this.ensureSpace(cardHeight + 8);

    const cardWidth = (m.contentWidth - gap * (cards.length - 1)) / cards.length;
    const y = this.cursorY;

    this.doc.save();
    cards.forEach((card, idx) => {
      const x = m.marginLeft + idx * (cardWidth + gap);
      this.doc
        .roundedRect(x, y, cardWidth, cardHeight, 4)
        .fillAndStroke(EXPORT_COLORS.surfaceMuted, EXPORT_COLORS.border);

      this.doc
        .rect(x, y, cardWidth, 2.5)
        .fill(card.accent ?? this.branding.primaryColor);

      this.doc
        .font("Helvetica-Bold")
        .fontSize(6.8)
        .fillColor(EXPORT_COLORS.muted)
        .text(card.label.toUpperCase(), x + 8, y + 7, {
          width: cardWidth - 16,
          lineBreak: false,
          ellipsis: true,
        });

      this.doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(EXPORT_COLORS.text)
        .text(card.value, x + 8, y + 18, {
          width: cardWidth - 16,
          lineBreak: false,
          ellipsis: true,
        });

      if (card.sub) {
        this.doc
          .font("Helvetica")
          .fontSize(6.8)
          .fillColor(EXPORT_COLORS.muted)
          .text(card.sub, x + 8, y + 33, {
            width: cardWidth - 16,
            lineBreak: false,
            ellipsis: true,
          });
      }
    });
    this.doc.restore();
    this.cursorY = y + cardHeight + 10;
  }

  drawInfoBox(title: string, content: string) {
    const m = LANDSCAPE_METRICS;
    const text = content.trim() || "-";
    this.doc.font("Helvetica").fontSize(8.2);
    const textHeight = this.doc.heightOfString(text, {
      width: m.contentWidth - 20,
    });
    const boxHeight = Math.max(36, textHeight + 26);
    this.ensureSpace(boxHeight + 8);

    const y = this.cursorY;
    this.doc.save();
    this.doc
      .roundedRect(m.marginLeft, y, m.contentWidth, boxHeight, 4)
      .fillAndStroke(EXPORT_COLORS.surfaceMuted, EXPORT_COLORS.border);

    this.doc
      .font("Helvetica-Bold")
      .fontSize(8)
      .fillColor(this.branding.primaryDarkColor)
      .text(title, m.marginLeft + 10, y + 7, { width: m.contentWidth - 20 });

    this.doc
      .font("Helvetica")
      .fontSize(8.2)
      .fillColor(EXPORT_COLORS.body)
      .text(text, m.marginLeft + 10, y + 19, { width: m.contentWidth - 20 });
    this.doc.restore();

    this.cursorY = y + boxHeight + 8;
  }

  drawTable(
    columns: TableColumn[],
    rows: Array<
      Array<
        | string
        | { text: string; bg?: string; color?: string; bold?: boolean }
      >
    >,
    emptyMessage = "Belum ada data."
  ) {
    const m = LANDSCAPE_METRICS;
    const headerHeight = 20;
    const padX = 5;
    const padY = 4;

    const drawTableHeader = () => {
      this.ensureSpace(headerHeight + 20);
      const y = this.cursorY;
      this.doc.save();
      this.doc
        .rect(m.marginLeft, y, m.contentWidth, headerHeight)
        .fill(this.branding.primaryDarkColor);

      let x = m.marginLeft;
      columns.forEach((col) => {
        this.doc
          .font("Helvetica-Bold")
          .fontSize(7.3)
          .fillColor("#FFFFFF")
          .text(col.header, x + padX, y + 6, {
            width: col.width - padX * 2,
            align: col.align ?? "left",
            lineBreak: false,
            ellipsis: true,
          });
        x += col.width;
      });
      this.doc.restore();
      this.cursorY = y + headerHeight;
    };

    drawTableHeader();

    if (rows.length === 0) {
      const y = this.cursorY;
      this.doc.save();
      this.doc
        .rect(m.marginLeft, y, m.contentWidth, 22)
        .fillAndStroke("#FFFFFF", EXPORT_COLORS.border);
      this.doc
        .font("Helvetica-Oblique")
        .fontSize(7.8)
        .fillColor(EXPORT_COLORS.muted)
        .text(emptyMessage, m.marginLeft + 8, y + 7, {
          width: m.contentWidth - 16,
        });
      this.doc.restore();
      this.cursorY = y + 28;
      return;
    }

    rows.forEach((row, rowIdx) => {
      // Calculate row height
      let maxCellHeight = 14;
      row.forEach((cell, colIdx) => {
        const col = columns[colIdx];
        if (!col) return;
        const text = typeof cell === "string" ? cell : cell.text;
        const isBold = typeof cell !== "string" && Boolean(cell.bold);
        this.doc.font(isBold ? "Helvetica-Bold" : "Helvetica").fontSize(7.4);
        const h = this.doc.heightOfString(text || "-", {
          width: Math.max(20, col.width - padX * 2),
        });
        if (h > maxCellHeight) maxCellHeight = h;
      });

      const rowHeight = Math.min(140, maxCellHeight + padY * 2);

      if (this.cursorY + rowHeight > m.contentBottomY) {
        this.newPage();
        drawTableHeader();
      }

      const y = this.cursorY;
      const defaultBg = rowIdx % 2 === 1 ? EXPORT_COLORS.surfaceMuted : "#FFFFFF";

      this.doc.save();
      this.doc
        .rect(m.marginLeft, y, m.contentWidth, rowHeight)
        .fill(defaultBg);

      let x = m.marginLeft;
      row.forEach((cell, colIdx) => {
        const col = columns[colIdx];
        if (!col) return;
        const isObj = typeof cell !== "string";
        const text = isObj ? cell.text : cell;
        const cellBg = isObj ? cell.bg : undefined;
        const cellColor = isObj && cell.color ? cell.color : EXPORT_COLORS.body;
        const isBold = isObj && Boolean(cell.bold);

        if (cellBg) {
          this.doc.rect(x, y, col.width, rowHeight).fill(cellBg);
        }

        this.doc
          .font(isBold ? "Helvetica-Bold" : "Helvetica")
          .fontSize(7.4)
          .fillColor(cellColor)
          .text(text || "-", x + padX, y + padY, {
            width: Math.max(20, col.width - padX * 2),
            align: col.align ?? "left",
          });

        x += col.width;
      });

      // Row outer & bottom border
      this.doc
        .rect(m.marginLeft, y, m.contentWidth, rowHeight)
        .lineWidth(0.4)
        .strokeColor(EXPORT_COLORS.border)
        .stroke();

      this.doc.restore();
      this.cursorY = y + rowHeight;
    });

    this.cursorY += 10;
  }

  drawSignatureBlock() {
    const m = LANDSCAPE_METRICS;
    const blockHeight = 88;
    this.ensureSpace(blockHeight + 6);

    const columns = getSignatureColumns(this.branding);
    const gap = 14;
    const colWidth = (m.contentWidth - gap * 2) / 3;
    const y = this.cursorY + 4;

    this.doc.save();
    columns.forEach((col, idx) => {
      const x = m.marginLeft + idx * (colWidth + gap);
      this.doc
        .roundedRect(x, y, colWidth, blockHeight, 4)
        .fillAndStroke(EXPORT_COLORS.surfaceMuted, EXPORT_COLORS.border);

      this.doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(EXPORT_COLORS.body)
        .text(col.label, x + 8, y + 8, {
          width: colWidth - 16,
          align: "center",
        });

      this.doc
        .moveTo(x + 24, y + 58)
        .lineTo(x + colWidth - 24, y + 58)
        .lineWidth(0.6)
        .strokeColor(EXPORT_COLORS.border)
        .stroke();

      this.doc
        .font(col.name ? "Helvetica-Bold" : "Helvetica")
        .fontSize(8)
        .fillColor(col.name ? EXPORT_COLORS.text : EXPORT_COLORS.muted)
        .text(col.name || "( .................................... )", x + 8, y + 63, {
          width: colWidth - 16,
          align: "center",
        });

      this.doc
        .font("Helvetica")
        .fontSize(6.8)
        .fillColor(EXPORT_COLORS.muted)
        .text("Tanggal: .... / .... / ........", x + 8, y + 75, {
          width: colWidth - 16,
          align: "center",
        });
    });
    this.doc.restore();
    this.cursorY = y + blockHeight + 8;
  }
}

function renderAnnualWorkPlanPdf(canvas: HcPdfCanvas, snapshot: HcExportSnapshot) {
  const { planningYear, objectives, workstreams, programs } = snapshot;
  const totals = computeWorkPlanTotals(programs);
  const w = LANDSCAPE_METRICS.contentWidth;

  canvas.drawSummaryCards([
    {
      label: "Status Baseline",
      value: PLANNING_YEAR_STATUS_LABELS[planningYear.status],
      sub: `Threshold: >=${planningYear.on_track_min_pct}% / >=${planningYear.at_risk_min_pct}%`,
    },
    {
      label: "Workstream & Program",
      value: `${workstreams.length} WS · ${totals.totalPrograms} Prog`,
      sub: `${totals.approvedLockedPrograms} disetujui & terkunci`,
    },
    {
      label: "KPI & Aktivitas",
      value: `${totals.totalKpis} KPI · ${totals.totalActivities} Akt`,
      sub: `Rata-rata progres: ${formatNumberId(totals.avgProgressPct)}%`,
    },
    {
      label: "Total Budget Plan",
      value: formatIdr(totals.totalBudgetPlan),
      sub: `Realisasi: ${formatIdr(totals.totalBudgetActual)} (${formatNumberId(totals.budgetAbsorptionPct)}%)`,
    },
  ]);

  if (planningYear.strategy_summary) {
    canvas.drawInfoBox(
      `Strategi & Arah Kebijakan HC ${planningYear.year}`,
      planningYear.strategy_summary
    );
  }

  // 1. HC Objectives & Priorities
  canvas.drawSectionTitle(
    "1. HC Objectives & Priorities",
    "Sasaran strategis Human Capital dan tingkat prioritas tahunan"
  );
  canvas.drawTable(
    [
      { header: "Kode", width: w * 0.1 },
      { header: "Objective", width: w * 0.34 },
      { header: "Prioritas", width: w * 0.12, align: "center" },
      { header: "Deskripsi", width: w * 0.44 },
    ],
    objectives.map((obj) => [
      obj.code || "-",
      { text: obj.title, bold: true },
      OBJECTIVE_PRIORITY_LABELS[obj.priority],
      obj.description || "-",
    ]),
    "Belum ada HC Objectives yang ditetapkan."
  );

  // 2. Workstreams Summary
  canvas.drawSectionTitle(
    "2. Daftar Workstream HC",
    "Pengelompokan program kerja berdasarkan workstream dan total anggaran rencana"
  );
  canvas.drawTable(
    [
      { header: "Kode", width: w * 0.1 },
      { header: "Nama Workstream", width: w * 0.28 },
      { header: "HC Objective Terkait", width: w * 0.3 },
      { header: "Jml Program", width: w * 0.12, align: "center" },
      { header: "Total Budget Plan", width: w * 0.2, align: "right" },
    ],
    workstreams.map((ws) => [
      ws.code || "-",
      { text: ws.name, bold: true },
      ws.objectiveTitle
        ? `${ws.objectiveCode ? `[${ws.objectiveCode}] ` : ""}${ws.objectiveTitle}`
        : "-",
      String(ws.programCount),
      formatIdr(ws.budgetPlanTotal),
    ]),
    "Belum ada workstream pada tahun perencanaan ini."
  );

  // 3. Detailed Programs, KPIs & Activities with Budget Breakdown
  canvas.drawSectionTitle(
    "3. Rincian Program, KPI & Budget per Aktivitas",
    "Detail seluruh program kerja, indikator kinerja (bulanan/tahunan), dan rincian anggaran per aktivitas"
  );

  if (programs.length === 0) {
    canvas.drawInfoBox("Program Kerja", "Belum ada program kerja yang terdaftar.");
  } else {
    programs.forEach((prog, index) => {
      canvas.ensureSpace(90);
      const m = LANDSCAPE_METRICS;
      const y = canvas.cursorY;

      // Program header banner
      canvas.doc.save();
      canvas.doc
        .roundedRect(m.marginLeft, y, w, 34, 4)
        .fillAndStroke(canvas.branding.primarySoftColor, canvas.branding.primaryColor);

      const progLabel = `${index + 1}. ${prog.code ? `[${prog.code}] ` : ""}${prog.title}`;
      canvas.doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(canvas.branding.primaryDarkColor)
        .text(progLabel, m.marginLeft + 8, y + 5, {
          width: w * 0.68,
          lineBreak: false,
          ellipsis: true,
        });

      canvas.doc
        .font("Helvetica")
        .fontSize(7.4)
        .fillColor(EXPORT_COLORS.body)
        .text(
          `Workstream: ${prog.workstreamName} · Jadwal: ${formatExportDate(prog.start_date)} – ${formatExportDate(prog.end_date)} · Status: ${PROGRAM_APPROVAL_STATUS_LABELS[prog.approval_status]}`,
          m.marginLeft + 8,
          y + 19,
          { width: w * 0.68, lineBreak: false, ellipsis: true }
        );

      canvas.doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(EXPORT_COLORS.text)
        .text(
          `Progres: ${formatNumberId(prog.progress_pct)}%`,
          m.marginLeft + w * 0.7,
          y + 6,
          { width: w * 0.28, align: "right", lineBreak: false }
        );

      canvas.doc
        .font("Helvetica")
        .fontSize(7.4)
        .fillColor(EXPORT_COLORS.body)
        .text(
          `Plan: ${formatIdr(prog.budget_plan_total)} | Actual: ${formatIdr(prog.budget_actual_total)}`,
          m.marginLeft + w * 0.7,
          y + 19,
          { width: w * 0.28, align: "right", lineBreak: false }
        );
      canvas.doc.restore();
      canvas.cursorY = y + 40;

      if (prog.deliverables && prog.deliverables.length > 0) {
        canvas.ensureSpace(16);
        canvas.doc
          .font("Helvetica")
          .fontSize(7.5)
          .fillColor(EXPORT_COLORS.muted)
          .text(
            `Deliverables: ${prog.deliverables.join(" · ")}`,
            m.marginLeft + 2,
            canvas.cursorY,
            { width: w - 4 }
          );
        canvas.cursorY = canvas.doc.y + 5;
      }

      // KPIs table for this program
      canvas.drawTable(
        [
          { header: "KPI Program", width: w * 0.34 },
          { header: "Frekuensi", width: w * 0.12, align: "center" },
          { header: "Target", width: w * 0.14, align: "right" },
          { header: "Aktual", width: w * 0.14, align: "right" },
          { header: "Capaian", width: w * 0.12, align: "right" },
          { header: "Status", width: w * 0.14, align: "center" },
        ],
        prog.kpis.map((kpi) => {
          const sc = statusColors(kpi.performance_status);
          return [
            kpi.name,
            KPI_FREQUENCY_LABELS[kpi.tracking_frequency],
            `${formatNumberId(kpi.target_value)} ${kpi.unit}`,
            `${formatNumberId(kpi.actual_value)} ${kpi.unit}`,
            `${formatNumberId(kpi.achievement_pct)}%`,
            {
              text: PERFORMANCE_STATUS_LABELS[kpi.performance_status],
              bg: sc.bg,
              color: sc.text,
              bold: true,
            },
          ];
        }),
        "Belum ada KPI untuk program ini."
      );

      // Activities & budget breakdown table
      canvas.drawTable(
        [
          { header: "Aktivitas", width: w * 0.25 },
          { header: "PIC", width: w * 0.13 },
          { header: "Jadwal", width: w * 0.15 },
          { header: "Bobot", width: w * 0.06, align: "right" },
          { header: "Progres", width: w * 0.07, align: "right" },
          { header: "Budget Plan", width: w * 0.12, align: "right" },
          { header: "Budget Actual", width: w * 0.12, align: "right" },
          { header: "Status", width: w * 0.1, align: "center" },
        ],
        prog.activities.map((act) => [
          act.title,
          act.picName || "-",
          `${formatExportDate(act.start_date)} – ${formatExportDate(act.due_date)}`,
          formatNumberId(act.weight),
          `${formatNumberId(act.progress_pct)}%`,
          formatIdr(act.budget_plan),
          formatIdr(act.budget_actual),
          ACTIVITY_STATUS_LABELS[act.status],
        ]),
        "Belum ada rincian aktivitas untuk program ini."
      );
    });
  }

  canvas.drawSignatureBlock();
}

function renderCorrectiveActionsSection(
  canvas: HcPdfCanvas,
  snapshot: HcExportSnapshot,
  sectionNumber: string
) {
  const w = LANDSCAPE_METRICS.contentWidth;
  canvas.drawSectionTitle(
    `${sectionNumber}. Status Corrective & Recovery Actions`,
    "Daftar Recovery Action (At Risk) dan Escalation to HC Head (Critical) beserta owner dan tenggat"
  );

  canvas.drawTable(
    [
      { header: "Tipe & Trigger", width: w * 0.13 },
      { header: "Program / KPI", width: w * 0.18 },
      { header: "Deskripsi Isu", width: w * 0.18 },
      { header: "Rencana Aksi", width: w * 0.18 },
      { header: "Owner", width: w * 0.11 },
      { header: "Deadline", width: w * 0.09, align: "center" },
      { header: "Status", width: w * 0.13, align: "center" },
    ],
    snapshot.correctiveActions.map((ca) => {
      const statusCell =
        ca.status === "closed"
          ? {
              text: CORRECTIVE_ACTION_STATUS_LABELS[ca.status],
              bg: "#E6F4EC",
              color: "#005A30",
              bold: true,
            }
          : ca.status === "escalated" || ca.escalated_to_hc_head
            ? {
                text: CORRECTIVE_ACTION_STATUS_LABELS[ca.status],
                bg: "#FEE2E2",
                color: "#991B1B",
                bold: true,
              }
            : {
                text: CORRECTIVE_ACTION_STATUS_LABELS[ca.status],
                bg: "#FEF3C7",
                color: "#92400E",
                bold: true,
              };

      return [
        `${CORRECTIVE_ACTION_TYPE_LABELS[ca.action_type]} (${ca.trigger_status === "critical" ? "Critical" : "At Risk"})`,
        `${ca.programCode ? `[${ca.programCode}] ` : ""}${ca.programTitle || "-"}${ca.kpiName ? `\nKPI: ${ca.kpiName}` : ""}`,
        ca.issue_description,
        ca.action_plan,
        ca.ownerName,
        formatExportDate(ca.deadline),
        statusCell,
      ];
    }),
    "Tidak ada Corrective Action yang tercatat pada tahun perencanaan ini."
  );
}

function renderMonthlyReviewPdf(
  canvas: HcPdfCanvas,
  snapshot: HcExportSnapshot,
  month: number
) {
  const { planningYear, kpis, monthlyReviews, correctiveActions } = snapshot;
  const w = LANDSCAPE_METRICS.contentWidth;
  const monthLabel = MONTH_FULL_LABELS_ID[month - 1] ?? `Bulan ${month}`;

  const period = evaluateSnapshotKpisForMonth(kpis, month, {
    onTrackMinPct: planningYear.on_track_min_pct,
    atRiskMinPct: planningYear.at_risk_min_pct,
  });

  const reviewRecord = monthlyReviews.find((r) => r.month === month);
  const openCa = correctiveActions.filter((a) => a.status !== "closed").length;
  const escalatedCa = correctiveActions.filter(
    (a) => a.status === "escalated" || a.escalated_to_hc_head
  ).length;

  canvas.drawSummaryCards([
    {
      label: "Periode Review",
      value: `${monthLabel} ${planningYear.year}`,
      sub: `Status: ${PERFORMANCE_STATUS_LABELS[period.overallStatus]}`,
      accent:
        period.overallStatus === "on_track"
          ? "#007941"
          : period.overallStatus === "at_risk"
            ? "#D97706"
            : "#DC2626",
    },
    {
      label: "KPI On Track",
      value: `${period.summary.onTrack} / ${period.summary.total}`,
      sub: `Threshold >= ${planningYear.on_track_min_pct}%`,
      accent: "#007941",
    },
    {
      label: "KPI At Risk / Critical",
      value: `${period.summary.atRisk} At Risk · ${period.summary.critical} Critical`,
      sub: `At Risk >= ${planningYear.at_risk_min_pct}%`,
      accent: period.summary.critical > 0 ? "#DC2626" : "#D97706",
    },
    {
      label: "Corrective Actions",
      value: `${openCa} Terbuka · ${correctiveActions.length - openCa} Ditutup`,
      sub: `${escalatedCa} dieskalasi ke HC Head`,
      accent: escalatedCa > 0 ? "#DC2626" : "#007941",
    },
  ]);

  canvas.drawSectionTitle(
    "1. Ringkasan & Catatan Deviasi Monthly Review",
    reviewRecord
      ? `Direview oleh ${reviewRecord.reviewedByName ?? "-"} pada ${formatExportDate(reviewRecord.reviewed_at)}`
      : "Catatan review bulanan belum disimpan; angka KPI dihitung langsung dari data realisasi terbaru"
  );

  canvas.drawInfoBox(
    "Ringkasan Eksekutif Bulanan",
    reviewRecord?.summary || "Belum ada catatan ringkasan bulanan."
  );
  canvas.drawInfoBox(
    "Identifikasi Deviasi & Risiko",
    reviewRecord?.deviations_notes || "Belum ada catatan deviasi dan risiko."
  );

  canvas.drawSectionTitle(
    `2. Konsolidasi Rekap KPI — ${monthLabel} ${planningYear.year}`,
    "Evaluasi KPI Bulanan (target bulan berjalan) dan KPI Tahunan (target pro-rata YTD)"
  );

  canvas.drawTable(
    [
      { header: "Workstream", width: w * 0.14 },
      { header: "Program", width: w * 0.17 },
      { header: "Nama KPI", width: w * 0.2 },
      { header: "Frek.", width: w * 0.08, align: "center" },
      { header: "Target / Pro-Rata", width: w * 0.12, align: "right" },
      { header: "Aktual", width: w * 0.1, align: "right" },
      { header: "Capaian", width: w * 0.09, align: "right" },
      { header: "Status", width: w * 0.1, align: "center" },
    ],
    period.rows.map((row) => {
      const sc = statusColors(row.status);
      const targetText =
        row.trackingFrequency === "annual" && row.proRataTargetValue !== null
          ? `${formatNumberId(row.proRataTargetValue)} ${row.unit}\n(Thn: ${formatNumberId(row.targetValue)})`
          : `${formatNumberId(row.targetValue)} ${row.unit}`;
      return [
        row.workstreamName,
        `${row.programCode ? `[${row.programCode}] ` : ""}${row.programTitle}`,
        row.kpiName,
        KPI_FREQUENCY_LABELS[row.trackingFrequency],
        targetText,
        `${formatNumberId(row.actualValue)} ${row.unit}`,
        `${formatNumberId(row.achievementPct)}%`,
        {
          text: PERFORMANCE_STATUS_LABELS[row.status],
          bg: sc.bg,
          color: sc.text,
          bold: true,
        },
      ];
    }),
    "Belum ada KPI yang terdaftar pada tahun perencanaan ini."
  );

  renderCorrectiveActionsSection(canvas, snapshot, "3");
  canvas.drawSignatureBlock();
}

function renderQuarterlyReviewPdf(
  canvas: HcPdfCanvas,
  snapshot: HcExportSnapshot,
  quarter: 1 | 2 | 3 | 4
) {
  const { planningYear, kpis, programs, quarterlyReviews, correctiveActions } =
    snapshot;
  const w = LANDSCAPE_METRICS.contentWidth;
  const [m1, m2, m3] = getQuarterMonths(quarter);
  const periodRangeLabel = `${MONTH_SHORT_LABELS_ID[m1 - 1]} – ${MONTH_SHORT_LABELS_ID[m3 - 1]} ${planningYear.year}`;

  const endOfQuarterEval = evaluateSnapshotKpisForMonth(kpis, m3, {
    onTrackMinPct: planningYear.on_track_min_pct,
    atRiskMinPct: planningYear.at_risk_min_pct,
  });

  const totals = computeWorkPlanTotals(programs);
  const qRecord = quarterlyReviews.find((r) => r.quarter === quarter);
  const openCa = correctiveActions.filter((a) => a.status !== "closed").length;

  canvas.drawSummaryCards([
    {
      label: `Periode Kuartal Q${quarter}`,
      value: periodRangeLabel,
      sub: `Status Akhir Q${quarter}: ${PERFORMANCE_STATUS_LABELS[endOfQuarterEval.overallStatus]}`,
    },
    {
      label: "Progres Program",
      value: `${formatNumberId(totals.avgProgressPct)}%`,
      sub: `${totals.totalPrograms} program aktif`,
    },
    {
      label: "Serapan Budget",
      value: `${formatNumberId(totals.budgetAbsorptionPct)}%`,
      sub: `${formatIdr(totals.totalBudgetActual)} / ${formatIdr(totals.totalBudgetPlan)}`,
    },
    {
      label: "KPI & Corrective Action",
      value: `${endOfQuarterEval.summary.onTrack} OK · ${endOfQuarterEval.summary.atRisk} Risk · ${endOfQuarterEval.summary.critical} Crit`,
      sub: `${openCa} corrective action masih terbuka`,
    },
  ]);

  canvas.drawSectionTitle(
    `1. Evaluasi Strategis Kuartal Q${quarter} (${periodRangeLabel})`,
    qRecord
      ? `Direview oleh ${qRecord.reviewedByName ?? "-"} pada ${formatExportDate(qRecord.reviewed_at)}`
      : "Catatan evaluasi strategis kuartalan belum disimpan"
  );

  canvas.drawInfoBox(
    "Ringkasan Strategis Kuartalan",
    qRecord?.strategic_summary || "Belum ada ringkasan strategis kuartalan."
  );
  canvas.drawInfoBox(
    "Penyesuaian Prioritas (Update Priorities if Required)",
    qRecord?.priority_updates || "Tidak ada penyesuaian prioritas yang dicatat."
  );
  canvas.drawInfoBox(
    "Masukan untuk Siklus Perencanaan Berikutnya (Next Planning Cycle)",
    qRecord?.next_cycle_notes || "Belum ada catatan untuk siklus perencanaan berikutnya."
  );

  canvas.drawSectionTitle(
    `2. Rekap KPI Akhir Kuartal Q${quarter} (Posisi ${MONTH_FULL_LABELS_ID[m3 - 1]} ${planningYear.year})`,
    `Mencakup capaian bulan ${MONTH_SHORT_LABELS_ID[m1 - 1]}, ${MONTH_SHORT_LABELS_ID[m2 - 1]}, ${MONTH_SHORT_LABELS_ID[m3 - 1]} serta status akhir kuartal`
  );

  canvas.drawTable(
    [
      { header: "Workstream", width: w * 0.14 },
      { header: "Program", width: w * 0.17 },
      { header: "Nama KPI", width: w * 0.2 },
      { header: "Frek.", width: w * 0.08, align: "center" },
      { header: "Target / Pro-Rata", width: w * 0.12, align: "right" },
      { header: "Aktual", width: w * 0.1, align: "right" },
      { header: "Capaian", width: w * 0.09, align: "right" },
      { header: "Status", width: w * 0.1, align: "center" },
    ],
    endOfQuarterEval.rows.map((row) => {
      const sc = statusColors(row.status);
      const targetText =
        row.trackingFrequency === "annual" && row.proRataTargetValue !== null
          ? `${formatNumberId(row.proRataTargetValue)} ${row.unit}\n(Thn: ${formatNumberId(row.targetValue)})`
          : `${formatNumberId(row.targetValue)} ${row.unit}`;
      return [
        row.workstreamName,
        `${row.programCode ? `[${row.programCode}] ` : ""}${row.programTitle}`,
        row.kpiName,
        KPI_FREQUENCY_LABELS[row.trackingFrequency],
        targetText,
        `${formatNumberId(row.actualValue)} ${row.unit}`,
        `${formatNumberId(row.achievementPct)}%`,
        {
          text: PERFORMANCE_STATUS_LABELS[row.status],
          bg: sc.bg,
          color: sc.text,
          bold: true,
        },
      ];
    }),
    "Belum ada KPI yang terdaftar."
  );

  renderCorrectiveActionsSection(canvas, snapshot, "3");
  canvas.drawSignatureBlock();
}

export async function generateHcPdfExport(
  snapshot: HcExportSnapshot,
  options: HcExportOptions
): Promise<Buffer> {
  const logoBuffer = loadCompanyLogoPng(snapshot.branding.logoPath);
  const exportedLabel = formatExportTimestamp(snapshot.exportedAt);

  let docTitle = `ANNUAL WORK PLAN HC ${snapshot.planningYear.year}`;
  let metaLine = `Status: ${PLANNING_YEAR_STATUS_LABELS[snapshot.planningYear.status]}`;

  if (options.type === "monthly_review") {
    const m = options.month ?? 1;
    docTitle = `MONTHLY REVIEW HC — ${(MONTH_FULL_LABELS_ID[m - 1] ?? `BULAN ${m}`).toUpperCase()} ${snapshot.planningYear.year}`;
    metaLine = snapshot.planningYear.title;
  } else if (options.type === "quarterly_review") {
    const q = options.quarter ?? 1;
    docTitle = `QUARTERLY STRATEGIC REVIEW HC — Q${q} ${snapshot.planningYear.year}`;
    metaLine = snapshot.planningYear.title;
  }

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: [LANDSCAPE_METRICS.pageWidth, LANDSCAPE_METRICS.pageHeight],
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
      bufferPages: true,
      info: {
        Title: docTitle,
        Author: snapshot.branding.companyName,
        Subject: "Human Capital Annual Work Plan, Execution & Monitoring",
        Creator: "PT Reethau Cipta Energi — HC Planning Module",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("error", reject);
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    try {
      const canvas = new HcPdfCanvas(
        doc,
        snapshot.branding,
        logoBuffer,
        docTitle,
        metaLine,
        exportedLabel
      );

      if (options.type === "annual_work_plan") {
        renderAnnualWorkPlanPdf(canvas, snapshot);
      } else if (options.type === "monthly_review") {
        renderMonthlyReviewPdf(canvas, snapshot, options.month ?? 1);
      } else {
        renderQuarterlyReviewPdf(canvas, snapshot, options.quarter ?? 1);
      }

      drawFooterAllPages(doc, snapshot.branding, snapshot.exportedByName);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
