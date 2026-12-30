"use client";

import { useState } from "react";
import { FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HcExportFormat, HcExportType } from "@/lib/export/hc-types";

interface HcExportButtonsProps {
  type: HcExportType;
  planningYearId: string;
  month?: number;
  quarter?: 1 | 2 | 3 | 4;
  pdfLabel?: string;
  xlsxLabel?: string;
  onError?: (message: string) => void;
  onSuccess?: (message: string) => void;
}

export function HcExportButtons({
  type,
  planningYearId,
  month,
  quarter,
  pdfLabel = "Export PDF",
  xlsxLabel = "Export Excel",
  onError,
  onSuccess,
}: HcExportButtonsProps) {
  const [downloadingFormat, setDownloadingFormat] =
    useState<HcExportFormat | null>(null);

  async function triggerExport(format: HcExportFormat) {
    setDownloadingFormat(format);
    try {
      const response = await fetch("/api/hc/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          format,
          planningYearId,
          ...(type === "monthly_review" && month ? { month } : {}),
          ...(type === "quarterly_review" && quarter ? { quarter } : {}),
        }),
      });

      if (!response.ok) {
        let errorMessage = "Gagal mengunduh laporan HC.";
        try {
          const payload = (await response.json()) as { error?: string };
          if (payload?.error) errorMessage = payload.error;
        } catch {
          // ignore JSON parse errors
        }
        onError?.(errorMessage);
        return;
      }

      const blob = await response.blob();
      const filename =
        response.headers.get("X-Export-Filename") ??
        `hc-report.${format}`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);

      onSuccess?.(`Laporan ${filename} berhasil diunduh.`);
    } catch (err) {
      onError?.(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan jaringan saat mengunduh laporan HC."
      );
    } finally {
      setDownloadingFormat(null);
    }
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-1.5">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={downloadingFormat !== null}
        onClick={() => triggerExport("pdf")}
      >
        {downloadingFormat === "pdf" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <FileText className="h-3.5 w-3.5" />
        )}
        {pdfLabel}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={downloadingFormat !== null}
        onClick={() => triggerExport("xlsx")}
      >
        {downloadingFormat === "xlsx" ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <FileSpreadsheet className="h-3.5 w-3.5" />
        )}
        {xlsxLabel}
      </Button>
    </div>
  );
}
