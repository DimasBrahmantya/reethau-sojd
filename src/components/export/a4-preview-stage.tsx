"use client";

import { useMemo } from "react";
import { ReethauLogo } from "@/components/brand/reethau-logo";
import {
  buildOrgChartSvg,
  selectJdOrgChartPositions,
} from "@/lib/export/org-chart-svg";
import type {
  ExportBranding,
  ExportDocumentType,
  ExportPositionDetail,
  ExportRankdir,
} from "@/lib/export/types";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
} from "@/lib/org-chart/types";
import { formatDateId } from "@/lib/utils/format";
import {
  normalizeCompetencies,
  normalizePerformanceIndicators,
} from "@/types/database";

interface A4PreviewStageProps {
  type: ExportDocumentType;
  branding: ExportBranding;
  departments: OrgChartDepartmentItem[];
  orgPositions: OrgChartPositionItem[];
  selectedJdPosition: ExportPositionDetail | null;
  totalActiveJds: number;
  showHolders: boolean;
  includeSignatures: boolean;
  rankdir: ExportRankdir;
  exportedLabel: string;
}

function SignatureBlockPreview({ branding }: { branding: ExportBranding }) {
  const columns = [
    { label: "Dibuat oleh,", name: branding.preparedBy },
    { label: "Diperiksa oleh,", name: branding.reviewedBy },
    { label: "Disetujui oleh,", name: branding.approvedBy },
  ];

  return (
    <div className="mt-4 grid break-inside-avoid grid-cols-3 gap-2.5">
      {columns.map((col) => (
        <div
          key={col.label}
          className="flex min-h-[84px] flex-col justify-between rounded border border-input bg-background px-2.5 py-2 text-center"
        >
          <p className="text-[9.5px] font-bold text-slate-700">{col.label}</p>
          <div className="mt-7">
            <div className="mx-3 border-b border-slate-400" />
            <p className="mt-1 truncate text-[9.5px] font-semibold text-foreground">
              {col.name || "( ................................ )"}
            </p>
            <p className="text-[8px] text-muted-foreground">
              Tanggal: ____ / ____ / ______
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

function A4HeaderPreview({
  branding,
  title,
  metaLine,
  exportedLabel,
}: {
  branding: ExportBranding;
  title: string;
  metaLine: string;
  exportedLabel: string;
}) {
  return (
    <div className="relative overflow-hidden">
      {/* Top accent bar */}
      <div
        className="h-1.5 w-full"
        style={{ backgroundColor: branding.primaryColor }}
      />

      {/* Subtle decorative triangles top-right */}
      <svg
        aria-hidden="true"
        viewBox="0 0 90 42"
        className="pointer-events-none absolute top-1.5 right-0 h-[36px] w-[78px]"
      >
        <polygon
          points="10,0 58,0 34,38"
          fill={branding.accentColor}
          opacity="0.16"
        />
        <polygon
          points="48,0 86,0 67,28"
          fill={branding.secondaryColor}
          opacity="0.12"
        />
      </svg>

      <div className="flex items-center justify-between gap-4 px-5 pt-3 pb-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <ReethauLogo className="h-8 w-7 shrink-0" />
          <div className="min-w-0">
            <p
              className="truncate text-[11px] font-extrabold tracking-tight uppercase"
              style={{ color: branding.primaryDarkColor }}
            >
              {branding.companyName}
            </p>
            <p className="truncate text-[8.5px] text-muted-foreground">
              {branding.address}
            </p>
          </div>
        </div>

        <div className="shrink-0 text-right">
          <p className="text-[10.5px] font-extrabold tracking-tight text-foreground uppercase">
            {title}
          </p>
          <p className="text-[8.5px] text-muted-foreground">
            {metaLine} · Cetak: {exportedLabel}
          </p>
        </div>
      </div>

      <div
        className="mx-5 h-[1.5px]"
        style={{ backgroundColor: branding.primaryColor }}
      />
    </div>
  );
}

export function A4PreviewStage({
  type,
  branding,
  departments,
  orgPositions,
  selectedJdPosition,
  totalActiveJds,
  showHolders,
  includeSignatures,
  rankdir,
  exportedLabel,
}: A4PreviewStageProps) {
  const isLandscape = type === "so" || type === "bundle";

  const orgSvg = useMemo(() => {
    if (!isLandscape) return null;
    return buildOrgChartSvg(orgPositions, departments, {
      showHolders,
      rankdir,
      branding,
    });
  }, [isLandscape, orgPositions, departments, showHolders, rankdir, branding]);

  const miniJdSvg = useMemo(() => {
    if (isLandscape || !selectedJdPosition) return null;
    const subset = selectJdOrgChartPositions(
      selectedJdPosition.positionId,
      orgPositions
    );
    if (subset.length < 2) return null;

    return buildOrgChartSvg(subset, departments, {
      showHolders,
      rankdir: "TB",
      compact: true,
      highlightPositionId: selectedJdPosition.positionId,
      branding,
    });
  }, [isLandscape, selectedJdPosition, orgPositions, departments, showHolders, branding]);

  const filledCount = orgPositions.filter((p) => !p.isVacant).length;
  const vacantCount = orgPositions.length - filledCount;
  const totalHolders = orgPositions.reduce(
    (sum, p) => sum + p.holderNames.length,
    0
  );
  const soVersionPrefix = [
    branding.soVersion,
    branding.soEffectiveDate
      ? `Berlaku ${formatDateId(branding.soEffectiveDate)}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="print-stage flex flex-col items-center rounded-xl border border-input bg-[#E2E8F0] p-4 sm:p-6">
      <div className="no-print mb-3.5 flex w-full flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-bold tracking-wider text-slate-600 uppercase">
          {type === "so"
            ? "PRATINJAU KERTAS A4 · LANDSCAPE (297 × 210 mm)"
            : type === "bundle"
              ? `PRATINJAU PAKET GABUNGAN · SO LANDSCAPE + ${totalActiveJds} JD PORTRAIT`
              : "PRATINJAU KERTAS A4 · PORTRAIT (210 × 297 mm)"}
        </p>
        <span className="rounded-full bg-card px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
          Data Live Database
        </span>
      </div>

      {isLandscape ? (
        /* A4 Landscape Paper Preview */
        <div className="print-sheet flex w-full max-w-[780px] flex-col overflow-hidden rounded border border-input bg-card shadow-xs">
          <A4HeaderPreview
            branding={branding}
            title="STRUKTUR ORGANISASI PERUSAHAAN"
            metaLine={[
              soVersionPrefix,
              `${departments.length} Divisi · ${orgPositions.length} Jabatan (${filledCount} Terisi, ${vacantCount} Kosong · ${totalHolders} Pemegang)`,
            ]
              .filter(Boolean)
              .join(" · ")}
            exportedLabel={exportedLabel}
          />

          <div className="flex flex-1 flex-col px-5 py-3.5">
            <div className="flex min-h-[300px] items-center justify-center overflow-auto rounded border border-border bg-card p-3">
              {orgSvg && orgSvg.nodeCount > 0 ? (
                <div
                  className="flex w-full items-center justify-center [&>svg]:h-auto [&>svg]:max-h-[360px] [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: orgSvg.svg }}
                />
              ) : (
                <p className="text-xs text-muted-foreground">
                  Belum ada data jabatan untuk ditampilkan pada bagan.
                </p>
              )}
            </div>

            {type === "bundle" && (
              <div className="mt-2.5 rounded border border-brand-secondary/40 bg-brand-tint px-3 py-1.5 text-[10px] font-medium text-brand-dark">
                Halaman berikutnya dalam file export akan memuat{" "}
                <span className="font-bold">{totalActiveJds} dokumen Job Description Aktif</span>{" "}
                dalam format A4 Portrait.
              </div>
            )}

            {includeSignatures && <SignatureBlockPreview branding={branding} />}
          </div>

          <div className="flex items-center justify-between border-t border-border px-5 py-2 text-[8.5px] text-muted-foreground">
            <span>{branding.companyName} · Dokumen Terkendali</span>
            <span className="font-semibold text-slate-700">
              {type === "bundle" ? `Halaman 1 / ${1 + totalActiveJds}` : "Halaman 1 / 1"}
            </span>
          </div>
        </div>
      ) : (
        /* A4 Portrait Paper Preview (JD) */
        <div className="print-sheet flex w-full max-w-[560px] flex-col overflow-hidden rounded border border-input bg-card shadow-xs">
          {selectedJdPosition && selectedJdPosition.activeJd ? (
            <>
              <A4HeaderPreview
                branding={branding}
                title="JOB DESCRIPTION (URAIAN JABATAN)"
                metaLine={`${selectedJdPosition.activeJd.document_code || "TANPA KODE"} · v${selectedJdPosition.activeJd.version_number} Aktif`}
                exportedLabel={exportedLabel}
              />

              <div className="flex flex-1 flex-col px-5 py-3.5 text-[10px] leading-[15px] text-slate-700">
                {/* Identity Box */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 rounded border border-input bg-background p-2.5 text-[9.5px]">
                  <div>
                    <span className="font-bold text-brand-dark">Nama Jabatan: </span>
                    <span className="font-semibold text-foreground">
                      {selectedJdPosition.positionName}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-brand-dark">Kode Dokumen: </span>
                    <span>{selectedJdPosition.activeJd.document_code || "-"}</span>
                  </div>
                  <div>
                    <span className="font-bold text-brand-dark">Divisi: </span>
                    <span>{selectedJdPosition.departmentName}</span>
                  </div>
                  <div>
                    <span className="font-bold text-brand-dark">Versi / Berlaku: </span>
                    <span>
                      v{selectedJdPosition.activeJd.version_number} ·{" "}
                      {formatDateId(selectedJdPosition.activeJd.effective_date)}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-brand-dark">Atasan Langsung: </span>
                    <span>
                      {selectedJdPosition.parentPositionName ?? "- (Root Bagan)"}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-brand-dark">Pemegang: </span>
                    <span>
                      {!showHolders
                        ? "—"
                        : selectedJdPosition.holderNames.length > 0
                          ? `${selectedJdPosition.holderNames.join(", ")} (${selectedJdPosition.holderNames.length})`
                          : "Kosong"}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-brand-dark">Bawahan Langsung: </span>
                    <span>
                      {selectedJdPosition.directReportCount > 0
                        ? `${selectedJdPosition.directReportCount} langsung (${selectedJdPosition.totalSubordinateCount} total)`
                        : "Tidak ada"}
                    </span>
                  </div>
                  {(selectedJdPosition.grade || selectedJdPosition.workLocation) && (
                    <div>
                      <span className="font-bold text-brand-dark">Grade / Lokasi: </span>
                      <span>
                        {[selectedJdPosition.grade, selectedJdPosition.workLocation]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </div>
                  )}
                </div>

                {/* Auto 3-Level Mini Org Chart */}
                {miniJdSvg && miniJdSvg.nodeCount > 0 && (
                  <div className="mt-3">
                    <p
                      className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                      style={{
                        backgroundColor: branding.primarySoftColor,
                        color: branding.primaryDarkColor,
                        borderLeft: `3px solid ${branding.primaryColor}`,
                      }}
                    >
                      Posisi dalam Struktur Organisasi
                    </p>
                    <div className="mt-1 flex items-center justify-center rounded border border-border bg-card p-2">
                      <div
                        className="flex w-full items-center justify-center [&>svg]:block [&>svg]:h-auto [&>svg]:max-h-[260px] [&>svg]:w-full"
                        dangerouslySetInnerHTML={{ __html: miniJdSvg.svg }}
                      />
                    </div>
                  </div>
                )}

                {/* 6 JD Sections */}
                <div className="mt-3.5 space-y-2.5">
                  <div>
                    <p
                      className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                      style={{
                        backgroundColor: branding.primarySoftColor,
                        color: branding.primaryDarkColor,
                        borderLeft: `3px solid ${branding.primaryColor}`,
                      }}
                    >
                      1. Tujuan Jabatan
                    </p>
                    <p className="mt-1 whitespace-pre-line px-1">
                      {selectedJdPosition.activeJd.job_purpose}
                    </p>
                  </div>

                  <div>
                    <p
                      className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                      style={{
                        backgroundColor: branding.primarySoftColor,
                        color: branding.primaryDarkColor,
                        borderLeft: `3px solid ${branding.primaryColor}`,
                      }}
                    >
                      2. Tugas &amp; Tanggung Jawab Utama
                    </p>
                    <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                      {selectedJdPosition.activeJd.responsibilities.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p
                        className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                        style={{
                          backgroundColor: branding.primarySoftColor,
                          color: branding.primaryDarkColor,
                          borderLeft: `3px solid ${branding.primaryColor}`,
                        }}
                      >
                        3. Wewenang
                      </p>
                      <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                        {selectedJdPosition.activeJd.authorities.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ol>
                    </div>

                    <div>
                      <p
                        className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                        style={{
                          backgroundColor: branding.primarySoftColor,
                          color: branding.primaryDarkColor,
                          borderLeft: `3px solid ${branding.primaryColor}`,
                        }}
                      >
                        4. Kualifikasi
                      </p>
                      <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                        {selectedJdPosition.activeJd.qualifications.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p
                        className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                        style={{
                          backgroundColor: branding.primarySoftColor,
                          color: branding.primaryDarkColor,
                          borderLeft: `3px solid ${branding.primaryColor}`,
                        }}
                      >
                        5. Hubungan Kerja
                      </p>
                      <div className="mt-1 space-y-1 px-1">
                        <p className="font-semibold text-foreground">Internal:</p>
                        <p className="text-slate-600">
                          {selectedJdPosition.activeJd.work_relationships?.internal
                            ?.join("; ") || "-"}
                        </p>
                        <p className="font-semibold text-foreground">Eksternal:</p>
                        <p className="text-slate-600">
                          {selectedJdPosition.activeJd.work_relationships?.external
                            ?.join("; ") || "-"}
                        </p>
                      </div>
                    </div>

                    {(() => {
                      const kpiList = normalizePerformanceIndicators(
                        selectedJdPosition.activeJd.performance_indicators
                      );
                      if (kpiList.length === 0) return null;
                      return (
                        <div>
                          <p
                            className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                            style={{
                              backgroundColor: branding.primarySoftColor,
                              color: branding.primaryDarkColor,
                              borderLeft: `3px solid ${branding.primaryColor}`,
                            }}
                          >
                            6. Indikator Kinerja (KPI)
                          </p>
                          <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                            {kpiList.map((item, i) => (
                              <li key={i}>
                                {item.indicator}
                                {item.metric ? ` (${item.metric})` : ""}
                              </li>
                            ))}
                          </ol>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Optional: Competencies / HSE / Revision History */}
                  {(() => {
                    const comp = normalizeCompetencies(
                      selectedJdPosition.activeJd.competencies
                    );
                    if (!comp) return null;
                    return (
                      <div>
                        <p
                          className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                          style={{
                            backgroundColor: branding.primarySoftColor,
                            color: branding.primaryDarkColor,
                            borderLeft: `3px solid ${branding.primaryColor}`,
                          }}
                        >
                          Klasifikasi Kompetensi
                        </p>
                        <div className="mt-1 space-y-0.5 px-1 text-[9.5px]">
                          {comp.core.length > 0 && (
                            <p>
                              <span className="font-semibold">Inti:</span>{" "}
                              {comp.core.join(", ")}
                            </p>
                          )}
                          {comp.managerial.length > 0 && (
                            <p>
                              <span className="font-semibold">Manajerial:</span>{" "}
                              {comp.managerial.join(", ")}
                            </p>
                          )}
                          {comp.technical.length > 0 && (
                            <p>
                              <span className="font-semibold">Teknis:</span>{" "}
                              {comp.technical.join(", ")}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })()}

                  {branding.standardHseClause && (
                    <div>
                      <p
                        className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                        style={{
                          backgroundColor: branding.primarySoftColor,
                          color: branding.primaryDarkColor,
                          borderLeft: `3px solid ${branding.primaryColor}`,
                        }}
                      >
                        K3L / HSE &amp; Kepatuhan
                      </p>
                      <p className="mt-1 whitespace-pre-line px-1 text-[9.5px]">
                        {branding.standardHseClause}
                      </p>
                    </div>
                  )}

                  {selectedJdPosition.revisionHistory.length > 0 && (
                    <div>
                      <p
                        className="rounded-r px-2 py-0.5 text-[9.5px] font-bold uppercase"
                        style={{
                          backgroundColor: branding.primarySoftColor,
                          color: branding.primaryDarkColor,
                          borderLeft: `3px solid ${branding.primaryColor}`,
                        }}
                      >
                        Riwayat Revisi Dokumen
                      </p>
                      <div className="mt-1 space-y-0.5 px-1 text-[9px] text-slate-600">
                        {selectedJdPosition.revisionHistory.map((r) => (
                          <p key={r.versionNumber}>
                            <span className="font-semibold text-foreground">
                              v{r.versionNumber}
                            </span>{" "}
                            ({r.status === "active" ? "Aktif" : "Arsip"}) ·{" "}
                            {formatDateId(r.effectiveDate)} ·{" "}
                            {r.changeSummary ||
                              (r.versionNumber === 1
                                ? "Penerbitan awal"
                                : "Pembaruan dokumen")}
                          </p>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {includeSignatures && <SignatureBlockPreview branding={branding} />}
              </div>

              <div className="flex items-center justify-between border-t border-border px-5 py-2 text-[8.5px] text-muted-foreground">
                <span>{branding.companyName} · Dokumen Terkendali</span>
                <span className="font-semibold text-slate-700">Halaman 1 / 1</span>
              </div>
            </>
          ) : (
            <div className="flex min-h-[420px] flex-col items-center justify-center px-8 text-center">
              <p className="font-display text-sm font-bold text-foreground">
                Belum Ada Job Description Aktif
              </p>
              <p className="mt-1.5 max-w-xs text-xs text-muted-foreground">
                Pilih jabatan yang sudah memiliki Job Description berstatus Aktif,
                atau publikasikan draft JD terlebih dahulu pada menu Job Description.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
