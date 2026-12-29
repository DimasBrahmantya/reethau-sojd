"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  GitFork,
  Layers,
  Loader2,
  Palette,
  Printer,
  X,
} from "lucide-react";
import { A4PreviewStage } from "@/components/export/a4-preview-stage";
import { BrandingSettingsDialog } from "@/components/export/branding-settings-dialog";
import { PageTopbar } from "@/components/layout/page-topbar";
import { Button } from "@/components/ui/button";
import type {
  ExportBranding,
  ExportDocumentType,
  ExportFormat,
  ExportPositionDetail,
  ExportRankdir,
} from "@/lib/export/types";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
} from "@/lib/org-chart/types";
import { cn } from "@/lib/utils/cn";

interface ExportStudioProps {
  isAdmin: boolean;
  branding: ExportBranding;
  departments: OrgChartDepartmentItem[];
  orgPositions: OrgChartPositionItem[];
  positions: ExportPositionDetail[];
  exportedLabel: string;
  initialType?: ExportDocumentType;
  initialFormat?: ExportFormat;
  initialPositionId?: string;
}

const FORMAT_OPTIONS: Array<{
  value: ExportFormat;
  label: string;
  badge: string;
}> = [
  { value: "pdf", label: "PDF", badge: "Final" },
  { value: "docx", label: "Word", badge: ".docx" },
  { value: "xlsx", label: "Excel", badge: ".xlsx" },
];

export function ExportStudio({
  isAdmin,
  branding,
  departments,
  orgPositions,
  positions,
  exportedLabel,
  initialType = "so",
  initialFormat = "pdf",
  initialPositionId,
}: ExportStudioProps) {
  const activeJdPositions = useMemo(
    () => positions.filter((p) => p.activeJd !== null),
    [positions]
  );

  const [docType, setDocType] = useState<ExportDocumentType>(initialType);
  const [format, setFormat] = useState<ExportFormat>(initialFormat);
  const [selectedPositionId, setSelectedPositionId] = useState<string>(() => {
    if (
      initialPositionId &&
      activeJdPositions.some((p) => p.positionId === initialPositionId)
    ) {
      return initialPositionId;
    }
    return activeJdPositions[0]?.positionId ?? "all";
  });
  const [showHolders, setShowHolders] = useState(true);
  const [includeSignatures, setIncludeSignatures] = useState(true);
  const [includeMercerIpe, setIncludeMercerIpe] = useState(true);
  const [rankdir, setRankdir] = useState<ExportRankdir>("TB");

  const [brandingDialogOpen, setBrandingDialogOpen] = useState(false);

  // Loading & progress state per docs/design.md §7
  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressStage, setProgressStage] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    title: string;
    description: string;
  } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const previewJdPosition = useMemo(() => {
    if (selectedPositionId === "all") {
      return activeJdPositions[0] ?? null;
    }
    return (
      activeJdPositions.find((p) => p.positionId === selectedPositionId) ??
      activeJdPositions[0] ??
      null
    );
  }, [activeJdPositions, selectedPositionId]);

  const canExport = useMemo(() => {
    if (docType === "so" || docType === "bundle") {
      return positions.length > 0;
    }
    return activeJdPositions.length > 0;
  }, [docType, positions.length, activeJdPositions.length]);

  const downloadButtonLabel = useMemo(() => {
    const fmt = format.toUpperCase();
    if (docType === "so") return `Unduh SO (${fmt}) Siap Cetak`;
    if (docType === "bundle") return `Unduh Paket SO + JD (${fmt})`;
    return `Unduh JD (${fmt}) Siap Cetak`;
  }, [docType, format]);

  async function handleDownloadExport() {
    setErrorMessage(null);
    setIsExporting(true);
    setProgress(20);
    setProgressStage("Mengambil snapshot data terbaru dari database...");

    const stageTimer1 = setTimeout(() => {
      setProgress(55);
      setProgressStage(
        docType === "jd"
          ? "Menyusun tata letak dokumen A4 siap cetak..."
          : "Merender bagan hierarki (dagre → PNG) & menyusun halaman A4..."
      );
    }, 450);

    const stageTimer2 = setTimeout(() => {
      setProgress(82);
      setProgressStage("Memverifikasi hasil dokumen sebelum pengunduhan...");
    }, 1200);

    try {
      const response = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: docType,
          format,
          positionId: docType === "jd" ? selectedPositionId : undefined,
          showHolders,
          includeSignatures,
          includeMercerIpe,
          rankdir,
        }),
      });

      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);

      if (!response.ok) {
        let message = "Gagal menghasilkan dokumen export.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload.error) message = payload.error;
        } catch {
          // keep default
        }
        setErrorMessage(message);
        setIsExporting(false);
        setProgress(0);
        return;
      }

      setProgress(95);
      setProgressStage("Menyiapkan unduhan file...");

      const blob = await response.blob();
      const headerFilename =
        response.headers.get("X-Export-Filename") ||
        `dokumen-reethau.${format}`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = headerFilename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

      setProgress(100);
      setToast({
        title: "Dokumen Berhasil Diunduh",
        description: `${headerFilename} dihasilkan langsung dari data terbaru database.`,
      });
    } catch {
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      setErrorMessage(
        "Koneksi terputus saat menghubungi server export. Silakan coba lagi."
      );
    } finally {
      setTimeout(() => {
        setIsExporting(false);
        setProgress(0);
      }, 250);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="no-print">
        <PageTopbar
          title="Export Dokumen Siap Cetak"
          subtitle="Hasilkan dokumen PDF, Word (.docx), dan Excel (.xlsx) langsung dari data terbaru Supabase dengan format A4 siap cetak."
          actions={
            <div className="flex items-center gap-2">
              {isAdmin && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5"
                  onClick={() => setBrandingDialogOpen(true)}
                >
                  <Palette className="h-4 w-4 text-primary" />
                  Branding &amp; Tanda Tangan
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 gap-1.5"
                onClick={() => window.print()}
              >
                <Printer className="h-4 w-4" />
                Print Preview
              </Button>
            </div>
          }
        />
      </div>

      <div className="mx-auto w-full max-w-[1188px] flex-1 space-y-4 px-6 py-6 xl:px-8">
        {errorMessage && (
          <div
            role="alert"
            className="no-print flex items-start justify-between gap-3 rounded-xl border border-danger-border bg-danger-soft px-4 py-3 text-danger-title"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
              <div>
                <p className="text-[13px] font-bold">Export Tidak Dapat Diproses</p>
                <p className="mt-0.5 text-xs">{errorMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              aria-label="Tutup pesan error"
              className="cursor-pointer rounded p-1 hover:bg-danger-circle/60"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="grid items-start gap-5 lg:grid-cols-[316px_minmax(0,1fr)]">
          {/* Left: Export Config Panel (316px per docs/design.md §5.9) */}
          <aside className="no-print space-y-5 rounded-xl border border-border bg-card p-5">
            {/* 1. Document Type */}
            <div className="space-y-2">
              <p className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                1. Pilih Jenis Dokumen
              </p>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setDocType("so");
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                    docType === "so"
                      ? "border-primary bg-brand-soft"
                      : "border-input bg-card hover:bg-background"
                  )}
                >
                  <GitFork className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-[13px] font-bold text-foreground">
                      Struktur Organisasi (SO)
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      A4 Landscape · Bagan hierarki ({positions.length} jabatan)
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDocType("jd");
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                    docType === "jd"
                      ? "border-primary bg-brand-soft"
                      : "border-input bg-card hover:bg-background"
                  )}
                >
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-[13px] font-bold text-foreground">
                      Job Description (JD)
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      A4 Portrait · {activeJdPositions.length} JD Aktif tersedia
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDocType("bundle");
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-3 rounded-lg border p-3 text-left transition-colors",
                    docType === "bundle"
                      ? "border-primary bg-brand-soft"
                      : "border-input bg-card hover:bg-background"
                  )}
                >
                  <Layers className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-[13px] font-bold text-foreground">
                      Paket Gabungan (SO + JD)
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      1 file lengkap: Bagan SO + seluruh JD aktif
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* 2. Position Selector (JD mode only) */}
            {docType === "jd" && (
              <div className="space-y-2 border-t border-border pt-4">
                <label
                  htmlFor="export-jd-position"
                  className="block text-[11px] font-bold tracking-wider text-muted-foreground uppercase"
                >
                  2. Pilih Jabatan (JD Aktif)
                </label>
                {activeJdPositions.length === 0 ? (
                  <p className="rounded-lg border border-warning-border bg-warning-surface px-3 py-2 text-xs text-warning-foreground">
                    Belum ada Job Description berstatus Aktif.
                  </p>
                ) : (
                  <select
                    id="export-jd-position"
                    value={selectedPositionId}
                    onChange={(e) => setSelectedPositionId(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-card px-2.5 text-[13px] font-medium text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="all">
                      Semua JD Aktif ({activeJdPositions.length} Jabatan)
                    </option>
                    {activeJdPositions.map((pos) => (
                      <option key={pos.positionId} value={pos.positionId}>
                        {pos.positionName} — {pos.departmentName} (v
                        {pos.activeJd?.version_number})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Format Output */}
            <div className="space-y-2 border-t border-border pt-4">
              <p className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                {docType === "jd" ? "3. Format Output" : "2. Format Output"}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {FORMAT_OPTIONS.map((opt) => {
                  const active = format === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFormat(opt.value)}
                      className={cn(
                        "flex h-11 cursor-pointer flex-col items-center justify-center rounded-lg border text-xs font-semibold transition-colors",
                        active
                          ? "border-primary bg-primary text-white"
                          : "border-input bg-card text-slate-700 hover:bg-secondary"
                      )}
                    >
                      <span>{opt.label}</span>
                      <span
                        className={cn(
                          "text-[10px] font-medium",
                          active ? "text-brand-soft" : "text-muted-foreground"
                        )}
                      >
                        {opt.badge}
                      </span>
                    </button>
                  );
                })}
              </div>
              {format === "xlsx" && (
                <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                  <FileSpreadsheet className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                  <span>
                    Workbook ExcelJS siap cetak (A4, print area, fit-to-width,
                    print titles, wrap text).
                  </span>
                </p>
              )}
            </div>

            {/* Print Options */}
            <div className="space-y-2.5 border-t border-border pt-4">
              <p className="text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
                {docType === "jd"
                  ? "4. Opsi Tampilan Cetak"
                  : "3. Opsi Tampilan Cetak"}
              </p>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={showHolders}
                  onChange={(e) => setShowHolders(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Tampilkan Nama Pemegang Jabatan</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  checked={includeSignatures}
                  onChange={(e) => setIncludeSignatures(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Sertakan Blok Tanda Tangan (3 Kolom)</span>
              </label>

              {(docType === "jd" || docType === "bundle") && (
                <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border bg-background px-3 py-2.5 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={includeMercerIpe}
                    onChange={(e) => setIncludeMercerIpe(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>Sertakan Profil Evaluasi Mercer IPE</span>
                </label>
              )}

              {(docType === "so" || docType === "bundle") && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-[11px] font-semibold text-slate-600">
                    Arah Bagan Organisasi
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setRankdir("TB")}
                      className={cn(
                        "h-8 cursor-pointer rounded-md border text-xs font-medium transition-colors",
                        rankdir === "TB"
                          ? "border-primary bg-brand-soft text-brand-dark"
                          : "border-input bg-card text-slate-600 hover:bg-secondary"
                      )}
                    >
                      Atas → Bawah
                    </button>
                    <button
                      type="button"
                      onClick={() => setRankdir("LR")}
                      className={cn(
                        "h-8 cursor-pointer rounded-md border text-xs font-medium transition-colors",
                        rankdir === "LR"
                          ? "border-primary bg-brand-soft text-brand-dark"
                          : "border-input bg-card text-slate-600 hover:bg-secondary"
                      )}
                    >
                      Kiri → Kanan
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Download CTA */}
            <div className="border-t border-border pt-4">
              <Button
                type="button"
                onClick={handleDownloadExport}
                disabled={isExporting || !canExport}
                className="h-11 w-full gap-2 text-[13px] font-semibold"
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {isExporting ? "Menyusun Dokumen..." : downloadButtonLabel}
              </Button>
              <p className="mt-2 text-center text-[11px] text-muted-foreground">
                PDF direkomendasikan sebagai acuan hasil cetak final paling
                konsisten.
              </p>
            </div>
          </aside>

          {/* Right: Live A4 Preview Stage */}
          <A4PreviewStage
            type={docType}
            branding={branding}
            departments={departments}
            orgPositions={orgPositions}
            selectedJdPosition={previewJdPosition}
            totalActiveJds={activeJdPositions.length}
            showHolders={showHolders}
            includeSignatures={includeSignatures}
            includeMercerIpe={includeMercerIpe}
            rankdir={rankdir}
            exportedLabel={exportedLabel}
          />
        </div>
      </div>

      {/* Loading / Progress Modal Overlay per docs/design.md §7 */}
      {isExporting && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
        >
          <div className="flex w-full max-w-[420px] flex-col items-center rounded-2xl border border-border bg-card px-7 py-7 text-center shadow-lg">
            <svg
              aria-hidden="true"
              viewBox="0 0 28 24"
              className="h-6 w-7 animate-pulse"
            >
              <polygon points="0,0 28,0 14,24" fill="var(--brand-accent)" />
            </svg>
            <h2 className="mt-3 font-display text-[17px] font-bold text-foreground">
              Menyiapkan Dokumen {format.toUpperCase()}...
            </h2>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {progressStage}
            </p>
            <div className="mt-5 h-2 w-full overflow-hidden rounded-full bg-brand-soft">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] font-semibold text-primary tabular-nums">
              {progress}%
            </p>
          </div>
        </div>
      )}

      {/* Admin Branding & Signatory Dialog */}
      {isAdmin && (
        <BrandingSettingsDialog
          open={brandingDialogOpen}
          onOpenChange={setBrandingDialogOpen}
          branding={branding}
          onSaved={(msg) =>
            setToast({ title: "Branding Diperbarui", description: msg })
          }
        />
      )}

      {/* Bottom-Right Toast Export per docs/design.md §7 */}
      {toast && (
        <div
          role="status"
          className="no-print fixed right-6 bottom-6 z-50 flex w-full max-w-[392px] items-start gap-3 overflow-hidden rounded-lg border border-primary bg-card py-3.5 pr-4 pl-5 shadow-md"
        >
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-1.5 bg-primary"
          />
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-bold text-foreground">
              {toast.title}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {toast.description}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Tutup notifikasi"
            className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
