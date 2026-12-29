import "server-only";

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type ISectionOptions,
} from "docx";
import {
  formatResponsibilityText,
  formatWorkRelationshipText,
  normalizeCompetencies,
  normalizeMercerIpeProfile,
  normalizePerformanceIndicators,
  normalizeResponsibilities,
  normalizeWorkRelationships,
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
  stripHash,
} from "./template-config";
import type {
  ExportBranding,
  ExportPositionDetail,
  ExportRenderOptions,
  ExportSnapshot,
} from "./types";

const FONT_FAMILY = "Calibri";

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: stripHash(EXPORT_COLORS.border),
};

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: "FFFFFF",
};

function buildDocumentHeader(
  branding: ExportBranding,
  logoBuffer: Buffer | null,
  docTitle: string,
  metaLine: string,
  exportedLabel: string,
  usableWidthTwip: number
): Header {
  const brandHex = stripHash(branding.primaryColor);
  const darkHex = stripHash(branding.primaryDarkColor);
  const leftWidth = Math.round(usableWidthTwip * 0.6);
  const rightWidth = usableWidthTwip - leftWidth;

  const leftParagraphs: Paragraph[] = [
    new Paragraph({
      spacing: { after: 20 },
      children: [
        ...(logoBuffer
          ? [
              new ImageRun({
                type: "png",
                data: logoBuffer,
                transformation: { width: 60, height: 28 },
              }),
              new TextRun({ text: "  " }),
            ]
          : []),
        new TextRun({
          text: branding.companyName.toUpperCase(),
          bold: true,
          size: 20,
          color: darkHex,
          font: FONT_FAMILY,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: branding.address,
          size: 15,
          color: stripHash(EXPORT_COLORS.muted),
          font: FONT_FAMILY,
        }),
      ],
    }),
  ];

  const rightParagraphs: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 20 },
      children: [
        new TextRun({
          text: docTitle,
          bold: true,
          size: 19,
          color: stripHash(EXPORT_COLORS.text),
          font: FONT_FAMILY,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: `${metaLine} · Cetak: ${exportedLabel}`,
          size: 15,
          color: stripHash(EXPORT_COLORS.muted),
          font: FONT_FAMILY,
        }),
      ],
    }),
  ];

  return new Header({
    children: [
      new Table({
        width: { size: usableWidthTwip, type: WidthType.DXA },
        columnWidths: [leftWidth, rightWidth],
        borders: {
          top: NO_BORDER,
          left: NO_BORDER,
          right: NO_BORDER,
          insideHorizontal: NO_BORDER,
          insideVertical: NO_BORDER,
          bottom: {
            style: BorderStyle.SINGLE,
            size: 12,
            color: brandHex,
          },
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: leftWidth, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                margins: { bottom: 60 },
                children: leftParagraphs,
              }),
              new TableCell({
                width: { size: rightWidth, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                margins: { bottom: 60 },
                children: rightParagraphs,
              }),
            ],
          }),
        ],
      }),
      new Paragraph({ spacing: { after: 80 }, children: [] }),
    ],
  });
}

function buildDocumentFooter(
  branding: ExportBranding,
  usableWidthTwip: number
): Footer {
  const leftWidth = Math.round(usableWidthTwip * 0.65);
  const rightWidth = usableWidthTwip - leftWidth;

  return new Footer({
    children: [
      new Table({
        width: { size: usableWidthTwip, type: WidthType.DXA },
        columnWidths: [leftWidth, rightWidth],
        borders: {
          top: {
            style: BorderStyle.SINGLE,
            size: 4,
            color: stripHash(EXPORT_COLORS.borderLight),
          },
          bottom: NO_BORDER,
          left: NO_BORDER,
          right: NO_BORDER,
          insideHorizontal: NO_BORDER,
          insideVertical: NO_BORDER,
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: leftWidth, type: WidthType.DXA },
                margins: { top: 60 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: `${branding.companyName} · Dokumen Terkendali`,
                        size: 15,
                        color: stripHash(EXPORT_COLORS.muted),
                        font: FONT_FAMILY,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: rightWidth, type: WidthType.DXA },
                margins: { top: 60 },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: "Halaman ",
                        size: 15,
                        color: stripHash(EXPORT_COLORS.body),
                        font: FONT_FAMILY,
                      }),
                      new TextRun({
                        children: [PageNumber.CURRENT],
                        bold: true,
                        size: 15,
                        color: stripHash(EXPORT_COLORS.body),
                        font: FONT_FAMILY,
                      }),
                      new TextRun({
                        text: " / ",
                        size: 15,
                        color: stripHash(EXPORT_COLORS.body),
                        font: FONT_FAMILY,
                      }),
                      new TextRun({
                        children: [PageNumber.TOTAL_PAGES],
                        bold: true,
                        size: 15,
                        color: stripHash(EXPORT_COLORS.body),
                        font: FONT_FAMILY,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

/**
 * 3-column signature table kept together on one page (cantSplit + keepNext).
 */
function buildSignatureTable(
  branding: ExportBranding,
  usableWidthTwip: number
): Table {
  const columns = getSignatureColumns(branding);
  const colW = Math.floor(usableWidthTwip / 3);

  return new Table({
    width: { size: colW * 3, type: WidthType.DXA },
    columnWidths: [colW, colW, colW],
    borders: {
      top: THIN_BORDER,
      bottom: THIN_BORDER,
      left: THIN_BORDER,
      right: THIN_BORDER,
      insideHorizontal: THIN_BORDER,
      insideVertical: THIN_BORDER,
    },
    rows: [
      new TableRow({
        cantSplit: true,
        children: columns.map(
          (col) =>
            new TableCell({
              width: { size: colW, type: WidthType.DXA },
              shading: {
                type: ShadingType.CLEAR,
                fill: stripHash(EXPORT_COLORS.surfaceMuted),
              },
              margins: { top: 100, bottom: 100, left: 120, right: 120 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  keepNext: true,
                  spacing: { after: 560 },
                  children: [
                    new TextRun({
                      text: col.label,
                      bold: true,
                      size: 17,
                      color: stripHash(EXPORT_COLORS.body),
                      font: FONT_FAMILY,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  keepNext: true,
                  spacing: { after: 40 },
                  children: [
                    new TextRun({
                      text: col.name
                        ? col.name
                        : "( ........................................ )",
                      bold: Boolean(col.name),
                      size: 17,
                      color: stripHash(
                        col.name ? EXPORT_COLORS.text : EXPORT_COLORS.muted
                      ),
                      font: FONT_FAMILY,
                    }),
                  ],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [
                    new TextRun({
                      text: "Tanggal: ____ / ____ / ______",
                      size: 15,
                      color: stripHash(EXPORT_COLORS.muted),
                      font: FONT_FAMILY,
                    }),
                  ],
                }),
              ],
            })
        ),
      }),
    ],
  });
}

function fitImageDimensions(
  naturalW: number,
  naturalH: number,
  maxW: number,
  maxH: number
): { width: number; height: number } {
  if (naturalW <= 0 || naturalH <= 0) {
    return { width: maxW, height: Math.round(maxW * 0.55) };
  }
  const scale = Math.min(maxW / naturalW, maxH / naturalH);
  return {
    width: Math.max(120, Math.round(naturalW * scale)),
    height: Math.max(80, Math.round(naturalH * scale)),
  };
}

function buildSoSection(
  snapshot: ExportSnapshot,
  options: ExportRenderOptions,
  logoBuffer: Buffer | null,
  exportedLabel: string
): ISectionOptions {
  const usableWidthTwip =
    EXPORT_PAPER.a4LandscapeTwip.width -
    EXPORT_PAPER.marginLandscapeTwip.left -
    EXPORT_PAPER.marginLandscapeTwip.right;

  const chartBundle = renderOrgChartImages(
    snapshot.orgPositions,
    snapshot.departments,
    {
      showHolders: options.showHolders,
      rankdir: options.rankdir,
      branding: snapshot.branding,
      logoPath: snapshot.branding.logoPath,
      sheetFrame: {
        title: "STRUKTUR ORGANISASI",
        documentNumber: snapshot.branding.soVersion,
        effectiveDateLabel: snapshot.branding.soEffectiveDate
          ? formatExportDate(snapshot.branding.soEffectiveDate)
          : exportedLabel,
        includeSignatures: options.includeSignatures,
      },
    }
  );

  const charts = [chartBundle.overview, ...chartBundle.branchCharts];
  const children: Array<Paragraph | Table> = [];

  charts.forEach((chart, idx) => {
    if (idx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
      if (chart.title) {
        children.push(
          new Paragraph({
            spacing: { after: 100 },
            keepNext: true,
            children: [
              new TextRun({
                text: chart.title,
                bold: true,
                size: 20,
                color: stripHash(snapshot.branding.primaryDarkColor),
                font: FONT_FAMILY,
              }),
            ],
          })
        );
      }
    }

    // A4 landscape printable area in px @ 96dpi (~1040 x 680 with compact margins)
    const maxImgW = 1020;
    const maxImgH = idx === 0 ? 640 : 580;
    const fitted = fitImageDimensions(chart.width, chart.height, maxImgW, maxImgH);

    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 0 },
        children: [
          new ImageRun({
            type: "png",
            data: chart.pngBuffer,
            transformation: fitted,
          }),
        ],
      })
    );
  });

  void logoBuffer;
  return {
    properties: {
      page: {
        size: {
          width: EXPORT_PAPER.a4LandscapeTwip.width,
          height: EXPORT_PAPER.a4LandscapeTwip.height,
          orientation: PageOrientation.LANDSCAPE,
        },
        margin: { top: 360, right: 360, bottom: 360, left: 360 },
      },
    },
    footers: {
      default: buildDocumentFooter(snapshot.branding, usableWidthTwip),
    },
    children,
  };
}

function buildJdSection(
  snapshot: ExportSnapshot,
  options: ExportRenderOptions,
  logoBuffer: Buffer | null,
  exportedLabel: string
): ISectionOptions {
  const usableWidthTwip =
    EXPORT_PAPER.a4PortraitTwip.width -
    EXPORT_PAPER.marginPortraitTwip.left -
    EXPORT_PAPER.marginPortraitTwip.right;

  const softFill = stripHash(snapshot.branding.primarySoftColor);
  const darkHex = stripHash(snapshot.branding.primaryDarkColor);
  const brandHex = stripHash(snapshot.branding.primaryColor);

  const children: Array<Paragraph | Table> = [];

  snapshot.selectedJds.forEach((pos: ExportPositionDetail, jdIdx: number) => {
    const jd = pos.activeJd;
    if (!jd) return;

    if (jdIdx > 0) {
      children.push(new Paragraph({ children: [new PageBreak()] }));
    }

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

    // Position Identity Table (controlled column widths)
    const c1 = Math.round(usableWidthTwip * 0.18);
    const c2 = Math.round(usableWidthTwip * 0.34);
    const c3 = Math.round(usableWidthTwip * 0.18);
    const c4 = usableWidthTwip - c1 - c2 - c3;

    const ipeProfile = normalizeMercerIpeProfile(jd.mercer_ipe_profile);
    const idRowsData: Array<[string, string, string, string]> = [
      [
        "Nama Jabatan",
        pos.positionCode
          ? `${pos.positionName} (${pos.positionCode})`
          : pos.positionName,
        "Kode Dokumen",
        jd.document_code || "-",
      ],
      ["Divisi", pos.departmentName, "Versi Aktif", `v${jd.version_number} (Aktif)`],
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
      idRowsData.push([
        "Atasan Koordinasi",
        pos.functionalParentName,
        "Level Hierarki",
        `Level ${pos.level ?? pos.computedDepth}`,
      ]);
    }

    children.push(
      new Table({
        width: { size: usableWidthTwip, type: WidthType.DXA },
        columnWidths: [c1, c2, c3, c4],
        borders: {
          top: THIN_BORDER,
          bottom: THIN_BORDER,
          left: THIN_BORDER,
          right: THIN_BORDER,
          insideHorizontal: THIN_BORDER,
          insideVertical: THIN_BORDER,
        },
        rows: idRowsData.map(
          ([l1, v1, l2, v2]) =>
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({
                  width: { size: c1, type: WidthType.DXA },
                  shading: { type: ShadingType.CLEAR, fill: softFill },
                  margins: { top: 70, bottom: 70, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: l1,
                          bold: true,
                          size: 17,
                          color: darkHex,
                          font: FONT_FAMILY,
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: c2, type: WidthType.DXA },
                  margins: { top: 70, bottom: 70, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: v1,
                          bold: true,
                          size: 18,
                          color: stripHash(EXPORT_COLORS.text),
                          font: FONT_FAMILY,
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: c3, type: WidthType.DXA },
                  shading: { type: ShadingType.CLEAR, fill: softFill },
                  margins: { top: 70, bottom: 70, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: l2,
                          bold: true,
                          size: 17,
                          color: darkHex,
                          font: FONT_FAMILY,
                        }),
                      ],
                    }),
                  ],
                }),
                new TableCell({
                  width: { size: c4, type: WidthType.DXA },
                  margins: { top: 70, bottom: 70, left: 100, right: 100 },
                  children: [
                    new Paragraph({
                      children: [
                        new TextRun({
                          text: v2,
                          size: 17,
                          color: stripHash(EXPORT_COLORS.body),
                          font: FONT_FAMILY,
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            })
        ),
      })
    );

    children.push(new Paragraph({ spacing: { after: 120 }, children: [] }));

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
      const fittedMini = fitImageDimensions(
        miniChart.width,
        miniChart.height,
        595,
        235
      );
      children.push(
        new Paragraph({
          spacing: { after: 40 },
          keepNext: true,
          children: [
            new TextRun({
              text: "POSISI DALAM STRUKTUR ORGANISASI",
              bold: true,
              size: 17,
              color: darkHex,
              font: FONT_FAMILY,
            }),
          ],
        }),
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 140 },
          children: [
            new ImageRun({
              type: "png",
              data: miniChart.pngBuffer,
              transformation: fittedMini,
            }),
          ],
        })
      );
    }

    // Structured JD Content Table with repeating header
    const noColW = Math.round(usableWidthTwip * 0.24);
    const valColW = usableWidthTwip - noColW;

    const makeListParagraphs = (items: string[], fallback = "-"): Paragraph[] => {
      if (items.length === 0) {
        return [
          new Paragraph({
            children: [
              new TextRun({
                text: fallback,
                size: 18,
                color: stripHash(EXPORT_COLORS.muted),
                font: FONT_FAMILY,
              }),
            ],
          }),
        ];
      }
      return items.map(
        (item, idx) =>
          new Paragraph({
            spacing: { after: idx === items.length - 1 ? 0 : 60 },
            children: [
              new TextRun({
                text: `${idx + 1}. `,
                bold: true,
                size: 18,
                color: brandHex,
                font: FONT_FAMILY,
              }),
              new TextRun({
                text: item,
                size: 18,
                color: stripHash(EXPORT_COLORS.body),
                font: FONT_FAMILY,
              }),
            ],
          })
      );
    };

    const workRels = normalizeWorkRelationships(jd.work_relationships);
    const workRelParagraphs: Paragraph[] = [
      new Paragraph({
        spacing: { after: 40 },
        children: [
          new TextRun({
            text: "Internal:",
            bold: true,
            size: 18,
            color: stripHash(EXPORT_COLORS.text),
            font: FONT_FAMILY,
          }),
        ],
      }),
      ...makeListParagraphs(
        workRels.internal.map(formatWorkRelationshipText),
        "Tidak ada."
      ),
      new Paragraph({
        spacing: { before: 100, after: 40 },
        children: [
          new TextRun({
            text: "Eksternal:",
            bold: true,
            size: 18,
            color: stripHash(EXPORT_COLORS.text),
            font: FONT_FAMILY,
          }),
        ],
      }),
      ...makeListParagraphs(
        workRels.external.map(formatWorkRelationshipText),
        "Tidak ada."
      ),
    ];

    let secNum = 1;
    const sectionRows: Array<{ label: string; content: Paragraph[] }> = [
      {
        label: `${secNum++}. Tujuan Jabatan (Position Purpose)`,
        content: [
          new Paragraph({
            children: [
              new TextRun({
                text: jd.job_purpose || "-",
                size: 18,
                color: stripHash(EXPORT_COLORS.body),
                font: FONT_FAMILY,
              }),
            ],
          }),
        ],
      },
    ];

    if (jd.job_dimensions && jd.job_dimensions.length > 0) {
      sectionRows.push({
        label: `${secNum++}. Dimensi Jabatan (Job Dimensions)`,
        content: makeListParagraphs(jd.job_dimensions),
      });
    }

    sectionRows.push(
      {
        label: `${secNum++}. Tanggung Jawab Utama (Key Accountabilities)`,
        content: makeListParagraphs(
          normalizeResponsibilities(jd.responsibilities).map(
            formatResponsibilityText
          ),
          "Belum ada tugas yang dicatat."
        ),
      },
      {
        label: `${secNum++}. Wewenang (Authority)`,
        content: makeListParagraphs(
          jd.authorities,
          "Belum ada wewenang yang dicatat."
        ),
      }
    );

    if (jd.key_challenges && jd.key_challenges.length > 0) {
      sectionRows.push({
        label: `${secNum++}. Tantangan Utama (Key Challenges)`,
        content: makeListParagraphs(jd.key_challenges),
      });
    }

    sectionRows.push({
      label: `${secNum++}. Hubungan Kerja (Working Relationships)`,
      content: workRelParagraphs,
    });

    sectionRows.push({
      label: `${secNum++}. Kualifikasi & Spesifikasi (Specifications)`,
      content: makeListParagraphs(
        jd.qualifications,
        "Belum ada kualifikasi yang dicatat."
      ),
    });

    const comp = normalizeCompetencies(jd.competencies);
    if (comp) {
      const compLines: string[] = [];
      if (comp.core.length > 0)
        compLines.push(`Kompetensi Inti (Core): ${comp.core.join(", ")}`);
      if (comp.managerial.length > 0)
        compLines.push(`Kompetensi Manajerial: ${comp.managerial.join(", ")}`);
      if (comp.technical.length > 0)
        compLines.push(`Kompetensi Teknis: ${comp.technical.join(", ")}`);
      sectionRows.push({
        label: `${secNum++}. Klasifikasi Kompetensi (Competencies)`,
        content: makeListParagraphs(compLines),
      });
    }

    const kpiItems = normalizePerformanceIndicators(jd.performance_indicators);
    if (kpiItems.length > 0) {
      sectionRows.push({
        label: `${secNum++}. Indikator Kinerja (KPI)`,
        content: makeListParagraphs(
          kpiItems.map((k) =>
            k.metric ? `${k.indicator} (${k.metric})` : k.indicator
          )
        ),
      });
    }

    if (jd.working_conditions) {
      sectionRows.push({
        label: `${secNum++}. Kondisi Kerja & Risiko (Working Conditions)`,
        content: [
          new Paragraph({
            children: [
              new TextRun({
                text: jd.working_conditions,
                size: 18,
                color: stripHash(EXPORT_COLORS.body),
                font: FONT_FAMILY,
              }),
            ],
          }),
        ],
      });
    }

    if (snapshot.branding.standardHseClause) {
      sectionRows.push({
        label: `${secNum++}. K3L / HSE & Kepatuhan`,
        content: [
          new Paragraph({
            children: [
              new TextRun({
                text: snapshot.branding.standardHseClause,
                size: 18,
                color: stripHash(EXPORT_COLORS.body),
                font: FONT_FAMILY,
              }),
            ],
          }),
        ],
      });
    }

    if (options.includeMercerIpe !== false && ipeProfile) {
      const ipeLines: string[] = [];
      if (ipeProfile.positionClass)
        ipeLines.push(`Position Class (PC): ${ipeProfile.positionClass}`);
      if (ipeProfile.impact) ipeLines.push(`Impact (Dampak): ${ipeProfile.impact}`);
      if (ipeProfile.communication)
        ipeLines.push(`Communication (Komunikasi): ${ipeProfile.communication}`);
      if (ipeProfile.innovation)
        ipeLines.push(`Innovation (Inovasi): ${ipeProfile.innovation}`);
      if (ipeProfile.knowledge)
        ipeLines.push(`Knowledge (Pengetahuan): ${ipeProfile.knowledge}`);
      if (ipeProfile.risk)
        ipeLines.push(`Risk / Environment (Risiko): ${ipeProfile.risk}`);
      if (ipeLines.length > 0) {
        sectionRows.push({
          label: "Profil Evaluasi Mercer IPE",
          content: makeListParagraphs(ipeLines),
        });
      }
    }

    children.push(
      new Table({
        width: { size: usableWidthTwip, type: WidthType.DXA },
        columnWidths: [noColW, valColW],
        borders: {
          top: THIN_BORDER,
          bottom: THIN_BORDER,
          left: THIN_BORDER,
          right: THIN_BORDER,
          insideHorizontal: THIN_BORDER,
          insideVertical: THIN_BORDER,
        },
        rows: [
          // Repeating header row
          new TableRow({
            tableHeader: true,
            cantSplit: true,
            children: [
              new TableCell({
                width: { size: noColW, type: WidthType.DXA },
                shading: { type: ShadingType.CLEAR, fill: brandHex },
                margins: { top: 80, bottom: 80, left: 100, right: 100 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: "BAGIAN",
                        bold: true,
                        size: 17,
                        color: "FFFFFF",
                        font: FONT_FAMILY,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: valColW, type: WidthType.DXA },
                shading: { type: ShadingType.CLEAR, fill: brandHex },
                margins: { top: 80, bottom: 80, left: 100, right: 100 },
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: "URAIAN JOB DESCRIPTION",
                        bold: true,
                        size: 17,
                        color: "FFFFFF",
                        font: FONT_FAMILY,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
          ...sectionRows.map(
            (row) =>
              new TableRow({
                cantSplit: true,
                children: [
                  new TableCell({
                    width: { size: noColW, type: WidthType.DXA },
                    shading: {
                      type: ShadingType.CLEAR,
                      fill: stripHash(EXPORT_COLORS.surfaceMuted),
                    },
                    margins: { top: 90, bottom: 90, left: 100, right: 100 },
                    children: [
                      new Paragraph({
                        keepNext: true,
                        children: [
                          new TextRun({
                            text: row.label,
                            bold: true,
                            size: 18,
                            color: darkHex,
                            font: FONT_FAMILY,
                          }),
                        ],
                      }),
                    ],
                  }),
                  new TableCell({
                    width: { size: valColW, type: WidthType.DXA },
                    margins: { top: 90, bottom: 90, left: 110, right: 110 },
                    children: row.content,
                  }),
                ],
              })
          ),
        ],
      })
    );

    // Auto-generated Revision History Table (ISO Document Control)
    if (pos.revisionHistory.length > 0) {
      const rw1 = Math.round(usableWidthTwip * 0.1);
      const rw2 = Math.round(usableWidthTwip * 0.12);
      const rw3 = Math.round(usableWidthTwip * 0.16);
      const rw4 = Math.round(usableWidthTwip * 0.22);
      const rw5 = usableWidthTwip - rw1 - rw2 - rw3 - rw4;

      children.push(
        new Paragraph({
          spacing: { before: 160, after: 60 },
          keepNext: true,
          children: [
            new TextRun({
              text: "RIWAYAT REVISI DOKUMEN",
              bold: true,
              size: 17,
              color: darkHex,
              font: FONT_FAMILY,
            }),
          ],
        }),
        new Table({
          width: { size: usableWidthTwip, type: WidthType.DXA },
          columnWidths: [rw1, rw2, rw3, rw4, rw5],
          borders: {
            top: THIN_BORDER,
            bottom: THIN_BORDER,
            left: THIN_BORDER,
            right: THIN_BORDER,
            insideHorizontal: THIN_BORDER,
            insideVertical: THIN_BORDER,
          },
          rows: [
            new TableRow({
              tableHeader: true,
              cantSplit: true,
              children: [
                ["Versi", rw1],
                ["Status", rw2],
                ["Tgl. Berlaku", rw3],
                ["Penyusun", rw4],
                ["Catatan Revisi", rw5],
              ].map(
                ([title, w]) =>
                  new TableCell({
                    width: { size: w as number, type: WidthType.DXA },
                    shading: { type: ShadingType.CLEAR, fill: softFill },
                    margins: { top: 60, bottom: 60, left: 80, right: 80 },
                    children: [
                      new Paragraph({
                        children: [
                          new TextRun({
                            text: title as string,
                            bold: true,
                            size: 16,
                            color: darkHex,
                            font: FONT_FAMILY,
                          }),
                        ],
                      }),
                    ],
                  })
              ),
            }),
            ...pos.revisionHistory.map(
              (rev) =>
                new TableRow({
                  cantSplit: true,
                  children: [
                    [`v${rev.versionNumber}`, rw1],
                    [rev.status === "active" ? "Aktif" : "Arsip", rw2],
                    [formatExportDate(rev.effectiveDate), rw3],
                    [rev.updatedByName || "-", rw4],
                    [
                      rev.changeSummary ||
                        (rev.versionNumber === 1
                          ? "Penerbitan awal"
                          : "Pembaruan dokumen"),
                      rw5,
                    ],
                  ].map(
                    ([val, w], idx) =>
                      new TableCell({
                        width: { size: w as number, type: WidthType.DXA },
                        margins: { top: 55, bottom: 55, left: 80, right: 80 },
                        children: [
                          new Paragraph({
                            children: [
                              new TextRun({
                                text: val as string,
                                bold: idx === 0,
                                size: 16,
                                color: stripHash(EXPORT_COLORS.body),
                                font: FONT_FAMILY,
                              }),
                            ],
                          }),
                        ],
                      })
                  ),
                })
            ),
          ],
        })
      );
    }

    if (options.includeSignatures) {
      children.push(new Paragraph({ spacing: { before: 180 }, children: [] }));
      children.push(buildSignatureTable(snapshot.branding, usableWidthTwip));
    }
  });

  const firstJd = snapshot.selectedJds[0]?.activeJd;
  const headerMeta =
    snapshot.selectedJds.length === 1 && firstJd
      ? `${firstJd.document_code || "TANPA KODE"} · Versi Aktif v${firstJd.version_number}`
      : `${snapshot.selectedJds.length} Job Description Aktif`;

  return {
    properties: {
      page: {
        size: {
          width: EXPORT_PAPER.a4PortraitTwip.width,
          height: EXPORT_PAPER.a4PortraitTwip.height,
          orientation: PageOrientation.PORTRAIT,
        },
        margin: EXPORT_PAPER.marginPortraitTwip,
      },
    },
    headers: {
      default: buildDocumentHeader(
        snapshot.branding,
        logoBuffer,
        "JOB DESCRIPTION (URAIAN JABATAN)",
        headerMeta,
        exportedLabel,
        usableWidthTwip
      ),
    },
    footers: {
      default: buildDocumentFooter(snapshot.branding, usableWidthTwip),
    },
    children,
  };
}

/**
 * Generates a print-ready DOCX document with proper A4 page setup, headers, footers,
 * repeating table headers, embedded org chart PNG, and non-splitting signature blocks.
 */
export async function generateDocxExport(
  snapshot: ExportSnapshot,
  options: ExportRenderOptions
): Promise<Buffer> {
  const logoBuffer = loadCompanyLogoPng(snapshot.branding.logoPath);
  const exportedLabel = formatExportTimestamp(snapshot.exportedAt);

  const sections: ISectionOptions[] = [];

  if (options.type === "so" || options.type === "bundle") {
    sections.push(
      buildSoSection(snapshot, options, logoBuffer, exportedLabel)
    );
  }

  if (
    (options.type === "jd" || options.type === "bundle") &&
    snapshot.selectedJds.length > 0
  ) {
    sections.push(
      buildJdSection(snapshot, options, logoBuffer, exportedLabel)
    );
  }

  const doc = new Document({
    creator: snapshot.branding.companyName,
    title:
      options.type === "so"
        ? `Struktur Organisasi - ${snapshot.branding.companyName}`
        : options.type === "bundle"
          ? `Paket SO & JD - ${snapshot.branding.companyName}`
          : `Job Description - ${snapshot.branding.companyName}`,
    sections,
  });

  const buffer = await Packer.toBuffer(doc);
  return Buffer.from(buffer);
}
