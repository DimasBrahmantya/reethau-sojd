import "server-only";

import PDFDocument from "pdfkit";
import {
  normalizeCompetencies,
  normalizePerformanceIndicators,
} from "@/types/database";
import {
  renderMiniPositionChart,
  renderOrgChartImages,
} from "./org-chart-renderer";
import {
  computeDefaultNextReviewDate,
  EXPORT_COLORS,
  EXPORT_PAPER,
  formatExportDate,
  formatExportTimestamp,
  getSignatureColumns,
  loadCompanyLogoPng,
} from "./template-config";
import type {
  ExportBranding,
  ExportRenderOptions,
  ExportSnapshot,
} from "./types";

interface PageLayoutMetrics {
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

function getMetrics(orientation: "portrait" | "landscape"): PageLayoutMetrics {
  const paper =
    orientation === "landscape"
      ? EXPORT_PAPER.a4LandscapePt
      : EXPORT_PAPER.a4PortraitPt;
  const margin =
    orientation === "landscape"
      ? EXPORT_PAPER.marginLandscapePt
      : EXPORT_PAPER.marginPortraitPt;

  return {
    pageWidth: paper.width,
    pageHeight: paper.height,
    marginLeft: margin.left,
    marginRight: margin.right,
    marginTop: margin.top,
    marginBottom: margin.bottom,
    contentWidth: paper.width - margin.left - margin.right,
    contentTopY: margin.top + 56,
    contentBottomY: paper.height - margin.bottom - 22,
  };
}

function drawPageHeader(
  doc: PDFKit.PDFDocument,
  metrics: PageLayoutMetrics,
  branding: ExportBranding,
  logoBuffer: Buffer | null,
  docTitle: string,
  metaLine: string,
  exportedLabel: string
) {
  const { pageWidth, marginLeft, marginRight, marginTop } = metrics;

  // Top brand accent strip
  doc.save();
  doc.rect(0, 0, pageWidth, 6).fill(branding.primaryColor);

  // Subtle decorative triangles in top-right (matching docs/design.md §2.5 & §5.9)
  doc
    .fillOpacity(0.16)
    .polygon(
      [pageWidth - 78, 6],
      [pageWidth - 26, 6],
      [pageWidth - 52, 42]
    )
    .fill(branding.accentColor);
  doc
    .fillOpacity(0.12)
    .polygon(
      [pageWidth - 42, 6],
      [pageWidth - 6, 6],
      [pageWidth - 24, 30]
    )
    .fill(branding.secondaryColor);
  doc.fillOpacity(1);

  const headerY = marginTop - 16;
  let textStartX = marginLeft;

  if (logoBuffer) {
    try {
      doc.image(logoBuffer, marginLeft, headerY, {
        fit: [30, 30],
        valign: "center",
      });
      textStartX = marginLeft + 38;
    } catch {
      textStartX = marginLeft;
    }
  }

  // Company identity (left)
  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(branding.primaryDarkColor)
    .text(branding.companyName.toUpperCase(), textStartX, headerY + 1, {
      width: metrics.contentWidth * 0.56,
      lineBreak: false,
    });

  doc
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(EXPORT_COLORS.muted)
    .text(branding.address, textStartX, headerY + 15, {
      width: metrics.contentWidth * 0.56,
      ellipsis: true,
      lineBreak: false,
    });

  // Document title & metadata (right)
  const rightBoxWidth = metrics.contentWidth * 0.42;
  const rightBoxX = pageWidth - marginRight - rightBoxWidth;

  doc
    .font("Helvetica-Bold")
    .fontSize(10.5)
    .fillColor(EXPORT_COLORS.text)
    .text(docTitle, rightBoxX, headerY + 1, {
      width: rightBoxWidth,
      align: "right",
      lineBreak: false,
    });

  doc
    .font("Helvetica")
    .fontSize(7.5)
    .fillColor(EXPORT_COLORS.muted)
    .text(`${metaLine} · Cetak: ${exportedLabel}`, rightBoxX, headerY + 15, {
      width: rightBoxWidth,
      align: "right",
      lineBreak: false,
    });

  // Bottom header brand rule
  const ruleY = headerY + 38;
  doc
    .moveTo(marginLeft, ruleY)
    .lineTo(pageWidth - marginRight, ruleY)
    .lineWidth(1.5)
    .strokeColor(branding.primaryColor)
    .stroke();

  doc.restore();
}

function drawSignatureBlock(
  doc: PDFKit.PDFDocument,
  metrics: PageLayoutMetrics,
  branding: ExportBranding,
  cursorY: number,
  onNewPage: () => number
): number {
  const blockHeight = 96;
  let y = cursorY;

  // Never split signature block across pages
  if (y + blockHeight > metrics.contentBottomY) {
    y = onNewPage();
  }

  const columns = getSignatureColumns(branding);
  const gap = 12;
  const colWidth = (metrics.contentWidth - gap * 2) / 3;

  doc.save();
  columns.forEach((col, idx) => {
    const x = metrics.marginLeft + idx * (colWidth + gap);

    doc
      .roundedRect(x, y, colWidth, blockHeight, 4)
      .fillAndStroke(EXPORT_COLORS.surfaceMuted, EXPORT_COLORS.border);

    doc
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .fillColor(EXPORT_COLORS.body)
      .text(col.label, x + 8, y + 8, {
        width: colWidth - 16,
        align: "center",
      });

    // Signature line
    const lineY = y + 60;
    doc
      .moveTo(x + 18, lineY)
      .lineTo(x + colWidth - 18, lineY)
      .lineWidth(0.75)
      .strokeColor(EXPORT_COLORS.connector)
      .stroke();

    const displayName = col.name
      ? col.name
      : "( ...................................... )";
    doc
      .font(col.name ? "Helvetica-Bold" : "Helvetica")
      .fontSize(8.5)
      .fillColor(col.name ? EXPORT_COLORS.text : EXPORT_COLORS.muted)
      .text(displayName, x + 8, lineY + 5, {
        width: colWidth - 16,
        align: "center",
        ellipsis: true,
        lineBreak: false,
      });

    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(EXPORT_COLORS.muted)
      .text("Tanggal: ____ / ____ / ______", x + 8, lineY + 18, {
        width: colWidth - 16,
        align: "center",
      });
  });
  doc.restore();

  return y + blockHeight;
}

function renderSoPages(
  doc: PDFKit.PDFDocument,
  snapshot: ExportSnapshot,
  options: ExportRenderOptions,
  logoBuffer: Buffer | null,
  exportedLabel: string,
  isFirstSection: boolean
) {
  const metrics = getMetrics("landscape");
  const chartBundle = renderOrgChartImages(
    snapshot.orgPositions,
    snapshot.departments,
    {
      showHolders: options.showHolders,
      rankdir: options.rankdir,
      branding: snapshot.branding,
    }
  );

  const charts = [chartBundle.overview, ...chartBundle.branchCharts];
  const { headcountSummary, branding } = snapshot;
  const soVersionPrefix = [
    branding.soVersion,
    branding.soEffectiveDate
      ? `Berlaku ${formatExportDate(branding.soEffectiveDate)}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  charts.forEach((chart, idx) => {
    if (!isFirstSection || idx > 0) {
      doc.addPage({
        size: [metrics.pageWidth, metrics.pageHeight],
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
      });
    }

    const baseStats = `${headcountSummary.totalDepartments} Divisi · ${headcountSummary.totalPositions} Jabatan (${headcountSummary.filledPositions} Terisi, ${headcountSummary.vacantPositions} Kosong · ${headcountSummary.totalHolders} Pemegang)`;
    const subtitle =
      idx === 0
        ? [soVersionPrefix, baseStats].filter(Boolean).join(" · ")
        : chart.title ?? "Detail Sub-Struktur";

    drawPageHeader(
      doc,
      metrics,
      snapshot.branding,
      logoBuffer,
      "STRUKTUR ORGANISASI PERUSAHAAN",
      subtitle,
      exportedLabel
    );

    const isLastChart = idx === charts.length - 1;
    const reserveForSignature =
      isLastChart && options.includeSignatures ? 108 : 8;
    const legendBarHeight = idx === 0 ? 18 : 0;

    let currentY = metrics.contentTopY;

    if (idx === 0) {
      // Compact automatic headcount & legend strip
      doc.save();
      doc
        .roundedRect(metrics.marginLeft, currentY, metrics.contentWidth, 14, 3)
        .fillAndStroke(EXPORT_COLORS.surfaceMuted, EXPORT_COLORS.borderLight);
      const deptRecap = headcountSummary.byDepartment
        .slice(0, 5)
        .map((d) => `${d.departmentCode || d.departmentName}: ${d.totalPositions}`)
        .join(" | ");
      const legendText = `Legenda: [Garis Penuh] Struktural  [Garis Putus] Koordinasi  [Kuning] Kosong  |  Rekap Divisi: ${deptRecap}${headcountSummary.byDepartment.length > 5 ? " ..." : ""}`;
      doc
        .font("Helvetica")
        .fontSize(7)
        .fillColor(EXPORT_COLORS.body)
        .text(legendText, metrics.marginLeft + 6, currentY + 3.5, {
          width: metrics.contentWidth - 12,
          ellipsis: true,
          lineBreak: false,
        });
      doc.restore();
      currentY += legendBarHeight;
    } else if (chart.title) {
      doc
        .font("Helvetica-Bold")
        .fontSize(9.5)
        .fillColor(snapshot.branding.primaryDarkColor)
        .text(chart.title, metrics.marginLeft, currentY, {
          width: metrics.contentWidth,
        });
      currentY += 16;
    }

    const availableHeight = Math.max(
      metrics.contentBottomY - currentY - reserveForSignature,
      180
    );

    // Light frame around chart canvas
    doc
      .save()
      .roundedRect(
        metrics.marginLeft,
        currentY,
        metrics.contentWidth,
        availableHeight,
        5
      )
      .fillAndStroke("#FFFFFF", EXPORT_COLORS.borderLight)
      .restore();

    const pad = 8;
    doc.image(chart.pngBuffer, metrics.marginLeft + pad, currentY + pad, {
      fit: [metrics.contentWidth - pad * 2, availableHeight - pad * 2],
      align: "center",
      valign: "center",
    });

    if (isLastChart && options.includeSignatures) {
      const sigY = currentY + availableHeight + 10;
      drawSignatureBlock(
        doc,
        metrics,
        snapshot.branding,
        sigY,
        () => {
          doc.addPage({
            size: [metrics.pageWidth, metrics.pageHeight],
            margins: { top: 0, bottom: 0, left: 0, right: 0 },
          });
          drawPageHeader(
            doc,
            metrics,
            snapshot.branding,
            logoBuffer,
            "STRUKTUR ORGANISASI PERUSAHAAN",
            "Lembar Pengesahan",
            exportedLabel
          );
          return metrics.contentTopY;
        }
      );
    }
  });
}

function renderJdPages(
  doc: PDFKit.PDFDocument,
  snapshot: ExportSnapshot,
  options: ExportRenderOptions,
  logoBuffer: Buffer | null,
  exportedLabel: string,
  isFirstSection: boolean
) {
  const metrics = getMetrics("portrait");

  snapshot.selectedJds.forEach((pos, jdIdx) => {
    const jd = pos.activeJd;
    if (!jd) return;

    const metaLine = `${jd.document_code || "TANPA KODE"} · Versi Aktif v${jd.version_number}`;

    const startNewJdPage = (isFirstPageOfThisJd: boolean): number => {
      if (!isFirstSection || jdIdx > 0 || !isFirstPageOfThisJd) {
        doc.addPage({
          size: [metrics.pageWidth, metrics.pageHeight],
          margins: { top: 0, bottom: 0, left: 0, right: 0 },
        });
      }
      drawPageHeader(
        doc,
        metrics,
        snapshot.branding,
        logoBuffer,
        "JOB DESCRIPTION (URAIAN JABATAN)",
        metaLine,
        exportedLabel
      );
      return metrics.contentTopY;
    };

    let y = startNewJdPage(true);

    // Position Identity Card (auto-populated from master data & hierarchy)
    const holderDisplay = !options.showHolders
      ? "—"
      : pos.holderNames.length > 0
        ? `${pos.holderNames.join(", ")} (${pos.holderNames.length} orang)`
        : "Kosong (Belum Terisi)";

    const directReportsDisplay =
      pos.directReportCount > 0
        ? `${pos.directReports.slice(0, 4).join(", ")}${pos.directReportCount > 4 ? ` (+${pos.directReportCount - 4} lainnya)` : ""} [${pos.directReportCount} langsung / ${pos.totalSubordinateCount} total]`
        : "Tidak ada (Kontributor Individual)";

    const nextReviewStr =
      jd.next_review_date ?? computeDefaultNextReviewDate(jd.effective_date);

    const idRows: Array<[string, string, string, string]> = [
      [
        "Nama Jabatan",
        pos.positionCode
          ? `${pos.positionName} (${pos.positionCode})`
          : pos.positionName,
        "Kode Dokumen",
        jd.document_code || "-",
      ],
      [
        "Divisi",
        pos.departmentName,
        "Versi Aktif",
        `v${jd.version_number} (Aktif)`,
      ],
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
        "Grade / Lokasi",
        [pos.grade, pos.workLocation].filter(Boolean).join(" · ") || "-",
      ],
    ];

    if (pos.functionalParentName) {
      idRows.push([
        "Atasan Koordinasi",
        pos.functionalParentName,
        "Level Hierarki",
        `Level ${pos.level ?? pos.computedDepth}`,
      ]);
    }

    const col1W = 92;
    const col2W = 186;
    const col3W = 88;
    const col4W = metrics.contentWidth - col1W - col2W - col3W;
    const rowPadY = 5;

    doc.save();
    for (const [l1, v1, l2, v2] of idRows) {
      doc.font("Helvetica-Bold").fontSize(8.5);
      const h1 = doc.heightOfString(v1, { width: col2W - 10 });
      const h2 = doc.heightOfString(v2, { width: col4W - 10 });
      const rowH = Math.max(20, Math.max(h1, h2) + rowPadY * 2);

      // Left label cell
      doc
        .rect(metrics.marginLeft, y, col1W, rowH)
        .fillAndStroke(snapshot.branding.primarySoftColor, EXPORT_COLORS.border);
      // Left value cell
      doc
        .rect(metrics.marginLeft + col1W, y, col2W, rowH)
        .fillAndStroke("#FFFFFF", EXPORT_COLORS.border);
      // Right label cell
      doc
        .rect(metrics.marginLeft + col1W + col2W, y, col3W, rowH)
        .fillAndStroke(snapshot.branding.primarySoftColor, EXPORT_COLORS.border);
      // Right value cell
      doc
        .rect(metrics.marginLeft + col1W + col2W + col3W, y, col4W, rowH)
        .fillAndStroke("#FFFFFF", EXPORT_COLORS.border);

      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(snapshot.branding.primaryDarkColor)
        .text(l1, metrics.marginLeft + 6, y + rowPadY, { width: col1W - 10 });

      doc
        .font("Helvetica-Bold")
        .fontSize(8.5)
        .fillColor(EXPORT_COLORS.text)
        .text(v1, metrics.marginLeft + col1W + 6, y + rowPadY, {
          width: col2W - 10,
        });

      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(snapshot.branding.primaryDarkColor)
        .text(l2, metrics.marginLeft + col1W + col2W + 6, y + rowPadY, {
          width: col3W - 10,
        });

      doc
        .font("Helvetica")
        .fontSize(8.5)
        .fillColor(EXPORT_COLORS.body)
        .text(v2, metrics.marginLeft + col1W + col2W + col3W + 6, y + rowPadY, {
          width: col4W - 10,
        });

      y += rowH;
    }
    doc.restore();
    y += 14;

    const ensureSpace = (neededHeight: number) => {
      if (y + neededHeight > metrics.contentBottomY) {
        y = startNewJdPage(false);
      }
    };

    const drawSectionHeading = (title: string, minContentHeight = 28) => {
      // Prevent orphaned heading at bottom of page
      ensureSpace(22 + minContentHeight);

      doc.save();
      doc
        .rect(metrics.marginLeft, y, metrics.contentWidth, 18)
        .fill(snapshot.branding.primarySoftColor);
      doc
        .rect(metrics.marginLeft, y, 3.5, 18)
        .fill(snapshot.branding.primaryColor);
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor(snapshot.branding.primaryDarkColor)
        .text(title, metrics.marginLeft + 10, y + 4.5, {
          width: metrics.contentWidth - 16,
        });
      doc.restore();
      y += 23;
    };

    const drawParagraph = (text: string) => {
      const paragraphs = text.split(/\r?\n/).filter((p) => p.trim().length > 0);
      for (const p of paragraphs) {
        doc.font("Helvetica").fontSize(9);
        const h = doc.heightOfString(p, {
          width: metrics.contentWidth - 8,
          lineGap: 2.5,
        });
        ensureSpace(h + 6);
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor(EXPORT_COLORS.body)
          .text(p, metrics.marginLeft + 4, y, {
            width: metrics.contentWidth - 8,
            lineGap: 2.5,
          });
        y += h + 5;
      }
      y += 6;
    };

    const drawBulletList = (items: string[], emptyFallback = "-") => {
      if (items.length === 0) {
        drawParagraph(emptyFallback);
        return;
      }

      const bulletIndent = 14;
      const textWidth = metrics.contentWidth - bulletIndent - 6;

      items.forEach((item, index) => {
        doc.font("Helvetica").fontSize(9);
        const h = doc.heightOfString(item, { width: textWidth, lineGap: 2 });
        ensureSpace(h + 4);

        doc
          .font("Helvetica-Bold")
          .fontSize(8.5)
          .fillColor(snapshot.branding.primaryColor)
          .text(`${index + 1}.`, metrics.marginLeft + 4, y, {
            width: bulletIndent,
          });

        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor(EXPORT_COLORS.body)
          .text(item, metrics.marginLeft + 4 + bulletIndent, y, {
            width: textWidth,
            lineGap: 2,
          });

        y += h + 4;
      });
      y += 7;
    };

    // Auto-generated 3-Level Mini Org Chart (Structural Context)
    const miniChart = renderMiniPositionChart(
      pos.positionId,
      snapshot.orgPositions,
      snapshot.departments,
      {
        showHolders: options.showHolders,
        branding: snapshot.branding,
      }
    );
    if (miniChart) {
      const innerW = metrics.contentWidth - 12;
      const naturalH =
        miniChart.width > 0
          ? Math.round((miniChart.height / miniChart.width) * innerW)
          : 120;
      const boxH = Math.min(Math.max(naturalH + 12, 96), 190);
      ensureSpace(boxH + 28);
      drawSectionHeading("POSISI DALAM STRUKTUR ORGANISASI", boxH);
      doc
        .save()
        .roundedRect(metrics.marginLeft, y, metrics.contentWidth, boxH, 4)
        .fillAndStroke("#FFFFFF", EXPORT_COLORS.borderLight)
        .restore();
      doc.image(miniChart.pngBuffer, metrics.marginLeft + 6, y + 6, {
        fit: [innerW, boxH - 12],
        align: "center",
        valign: "center",
      });
      y += boxH + 12;
    }

    let secNum = 1;

    // 1. Tujuan Jabatan
    drawSectionHeading(`${secNum++}. TUJUAN JABATAN`, 32);
    drawParagraph(jd.job_purpose || "-");

    // 2. Tugas & Tanggung Jawab Utama
    drawSectionHeading(`${secNum++}. TUGAS & TANGGUNG JAWAB UTAMA`, 32);
    drawBulletList(jd.responsibilities, "Belum ada tugas yang dicatat.");

    // 3. Wewenang
    drawSectionHeading(`${secNum++}. WEWENANG`, 28);
    drawBulletList(jd.authorities, "Belum ada wewenang yang dicatat.");

    // Optional: Dimensi Jabatan
    if (jd.job_dimensions && jd.job_dimensions.length > 0) {
      drawSectionHeading(`${secNum++}. DIMENSI JABATAN`, 28);
      drawBulletList(jd.job_dimensions);
    }

    // 4. Kualifikasi Jabatan
    drawSectionHeading(`${secNum++}. KUALIFIKASI JABATAN`, 28);
    drawBulletList(jd.qualifications, "Belum ada kualifikasi yang dicatat.");

    // Optional: Klasifikasi Kompetensi
    const comp = normalizeCompetencies(jd.competencies);
    if (comp) {
      drawSectionHeading(`${secNum++}. KLASIFIKASI KOMPETENSI`, 36);
      const compLines: string[] = [];
      if (comp.core.length > 0) compLines.push(`Kompetensi Inti (Core): ${comp.core.join(", ")}`);
      if (comp.managerial.length > 0) compLines.push(`Kompetensi Manajerial: ${comp.managerial.join(", ")}`);
      if (comp.technical.length > 0) compLines.push(`Kompetensi Teknis: ${comp.technical.join(", ")}`);
      drawBulletList(compLines);
    }

    // 5. Hubungan Kerja
    drawSectionHeading(`${secNum++}. HUBUNGAN KERJA (INTERNAL & EKSTERNAL)`, 40);
    doc
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .fillColor(EXPORT_COLORS.text)
      .text("a. Hubungan Kerja Internal:", metrics.marginLeft + 4, y);
    y += 13;
    drawBulletList(jd.work_relationships?.internal ?? [], "Tidak ada.");

    ensureSpace(28);
    doc
      .font("Helvetica-Bold")
      .fontSize(8.5)
      .fillColor(EXPORT_COLORS.text)
      .text("b. Hubungan Kerja Eksternal:", metrics.marginLeft + 4, y);
    y += 13;
    drawBulletList(jd.work_relationships?.external ?? [], "Tidak ada.");

    // Conditional: Indikator Kinerja (KPI) — hidden automatically when empty
    const kpiItems = normalizePerformanceIndicators(jd.performance_indicators);
    if (kpiItems.length > 0) {
      drawSectionHeading(`${secNum++}. INDIKATOR KINERJA UTAMA (KPI)`, 28);
      drawBulletList(
        kpiItems.map((k) => (k.metric ? `${k.indicator} (${k.metric})` : k.indicator))
      );
    }

    // Conditional: Standard Company HSE / Compliance Block
    if (snapshot.branding.standardHseClause) {
      drawSectionHeading(
        `${secNum++}. TANGGUNG JAWAB K3L / HSE & KEPATUHAN`,
        32
      );
      drawParagraph(snapshot.branding.standardHseClause);
    }

    // Auto-generated Revision History Table (ISO Document Control)
    if (pos.revisionHistory.length > 0) {
      const revRows = pos.revisionHistory;
      const revTableH = 20 + revRows.length * 18;
      ensureSpace(Math.min(revTableH + 28, 140));
      drawSectionHeading("RIWAYAT REVISI DOKUMEN", 36);

      const rCols = [42, 58, 76, 108, metrics.contentWidth - 284];
      const headers = ["Versi", "Status", "Tgl. Berlaku", "Penyusun", "Catatan Revisi"];

      doc.save();
      let cx = metrics.marginLeft;
      headers.forEach((hText, i) => {
        doc
          .rect(cx, y, rCols[i], 16)
          .fillAndStroke(snapshot.branding.primarySoftColor, EXPORT_COLORS.border);
        doc
          .font("Helvetica-Bold")
          .fontSize(7.5)
          .fillColor(snapshot.branding.primaryDarkColor)
          .text(hText, cx + 4, y + 4, { width: rCols[i] - 8, lineBreak: false });
        cx += rCols[i];
      });
      y += 16;

      for (const rev of revRows) {
        const note = rev.changeSummary || (rev.versionNumber === 1 ? "Penerbitan awal" : "Pembaruan dokumen");
        doc.font("Helvetica").fontSize(7.5);
        const noteH = doc.heightOfString(note, { width: rCols[4] - 8 });
        const rh = Math.max(16, noteH + 6);
        ensureSpace(rh + 4);

        const cells = [
          `v${rev.versionNumber}`,
          rev.status === "active" ? "Aktif" : "Arsip",
          formatExportDate(rev.effectiveDate),
          rev.updatedByName || "-",
          note,
        ];
        cx = metrics.marginLeft;
        cells.forEach((val, i) => {
          doc
            .rect(cx, y, rCols[i], rh)
            .fillAndStroke("#FFFFFF", EXPORT_COLORS.border);
          doc
            .font(i === 0 ? "Helvetica-Bold" : "Helvetica")
            .fontSize(7.5)
            .fillColor(EXPORT_COLORS.body)
            .text(val, cx + 4, y + 3.5, { width: rCols[i] - 8 });
          cx += rCols[i];
        });
        y += rh;
      }
      doc.restore();
      y += 10;
    }

    // 3-Column Signature Block (kept together)
    if (options.includeSignatures) {
      y += 6;
      drawSignatureBlock(doc, metrics, snapshot.branding, y, () =>
        startNewJdPage(false)
      );
    }
  });
}

/**
 * Generates a print-ready A4 PDF document (SO Landscape, JD Portrait, or Combined Bundle).
 */
export async function generatePdfExport(
  snapshot: ExportSnapshot,
  options: ExportRenderOptions
): Promise<Buffer> {
  const firstIsLandscape = options.type === "so" || options.type === "bundle";
  const initialPaper = firstIsLandscape
    ? EXPORT_PAPER.a4LandscapePt
    : EXPORT_PAPER.a4PortraitPt;

  const doc = new PDFDocument({
    size: [initialPaper.width, initialPaper.height],
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
    bufferPages: true,
    info: {
      Title:
        options.type === "so"
          ? `Struktur Organisasi - ${snapshot.branding.companyName}`
          : options.type === "bundle"
            ? `Paket SO & JD - ${snapshot.branding.companyName}`
            : `Job Description - ${snapshot.branding.companyName}`,
      Author: snapshot.branding.companyName,
      Creator: "Aplikasi Manajemen SO & JD PT Reethau Cipta Energi",
    },
  });

  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));

  const completion = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  const logoBuffer = loadCompanyLogoPng(snapshot.branding.logoPath);
  const exportedLabel = formatExportTimestamp(snapshot.exportedAt);

  if (options.type === "so") {
    renderSoPages(doc, snapshot, options, logoBuffer, exportedLabel, true);
  } else if (options.type === "jd") {
    renderJdPages(doc, snapshot, options, logoBuffer, exportedLabel, true);
  } else {
    renderSoPages(doc, snapshot, options, logoBuffer, exportedLabel, true);
    if (snapshot.selectedJds.length > 0) {
      renderJdPages(doc, snapshot, options, logoBuffer, exportedLabel, false);
    }
  }

  // Stamp consistent footers with exact page numbers across all pages
  const range = doc.bufferedPageRange();
  const totalPages = range.count;

  for (let i = 0; i < totalPages; i++) {
    doc.switchToPage(range.start + i);
    const pw = doc.page.width;
    const ph = doc.page.height;
    const isLandscape = pw > ph;
    const marginX = isLandscape
      ? EXPORT_PAPER.marginLandscapePt.left
      : EXPORT_PAPER.marginPortraitPt.left;
    const footerY = ph - 26;

    doc.save();
    doc
      .moveTo(marginX, footerY - 6)
      .lineTo(pw - marginX, footerY - 6)
      .lineWidth(0.75)
      .strokeColor(EXPORT_COLORS.borderLight)
      .stroke();

    doc
      .font("Helvetica")
      .fontSize(7.5)
      .fillColor(EXPORT_COLORS.muted)
      .text(
        `${snapshot.branding.companyName} · Dokumen Terkendali`,
        marginX,
        footerY,
        { width: (pw - marginX * 2) * 0.5, lineBreak: false }
      );

    doc
      .font("Helvetica-Bold")
      .fontSize(7.5)
      .fillColor(EXPORT_COLORS.body)
      .text(
        `Halaman ${i + 1} / ${totalPages}`,
        pw - marginX - 120,
        footerY,
        { width: 120, align: "right", lineBreak: false }
      );
    doc.restore();
  }

  doc.end();
  return completion;
}
