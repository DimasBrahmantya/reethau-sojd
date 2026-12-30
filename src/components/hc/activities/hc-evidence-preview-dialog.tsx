"use client";

import { useEffect, useState } from "react";
import {
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatFileSize,
  getEvidenceKind,
  getEvidenceKindLabel,
  isPreviewableEvidence,
} from "@/lib/hc/evidence-rules";
import type { HcEvidenceItem } from "@/lib/queries/hc-activities";
import { formatDateTimeId } from "@/lib/utils/format";

interface HcEvidencePreviewDialogProps {
  evidence: HcEvidenceItem | null;
  onClose: () => void;
}

export function HcEvidencePreviewDialog({
  evidence,
  onClose,
}: HcEvidencePreviewDialogProps) {
  const [previewState, setPreviewState] = useState<{
    evidenceId: string;
    url: string | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    if (!evidence) {
      return;
    }

    const currentId = evidence.id;
    let cancelled = false;

    fetch(`/api/hc/evidences/${currentId}?format=json&mode=preview`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok || !body.url) {
          throw new Error(body.error ?? "Gagal memuat pratinjau file bukti.");
        }
        if (!cancelled) {
          setPreviewState({
            evidenceId: currentId,
            url: body.url as string,
            error: null,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPreviewState({
            evidenceId: currentId,
            url: null,
            error:
              err instanceof Error
                ? err.message
                : "Gagal memuat pratinjau file bukti.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [evidence]);

  const isCurrent = Boolean(evidence && previewState?.evidenceId === evidence.id);
  const loading = Boolean(evidence) && !isCurrent;
  const signedUrl = isCurrent ? (previewState?.url ?? null) : null;
  const error = isCurrent ? (previewState?.error ?? null) : null;

  const kind = evidence ? getEvidenceKind(evidence.file_type) : "image";
  const downloadHref = evidence
    ? `/api/hc/evidences/${evidence.id}?mode=download`
    : "#";

  return (
    <Dialog open={Boolean(evidence)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">
            {evidence?.file_name ?? "Pratinjau File Bukti"}
          </DialogTitle>
          {evidence && (
            <DialogDescription>
              {getEvidenceKindLabel(evidence.file_type)} ·{" "}
              {formatFileSize(evidence.file_size)} · Diunggah oleh{" "}
              {evidence.uploaderName} pada{" "}
              {formatDateTimeId(evidence.created_at)}
            </DialogDescription>
          )}
        </DialogHeader>

        <div className="min-h-[320px] rounded-lg border border-border bg-secondary/30 p-3">
          {loading && (
            <div className="flex h-[320px] flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span>Memuat pratinjau aman (signed URL)...</span>
            </div>
          )}

          {!loading && error && (
            <div className="flex h-[320px] flex-col items-center justify-center gap-2 px-4 text-center text-sm text-danger-title">
              <AlertCircle className="h-6 w-6" />
              <p>{error}</p>
            </div>
          )}

          {!loading && !error && signedUrl && kind === "image" && (
            <div className="flex max-h-[65vh] items-center justify-center overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={signedUrl}
                alt={evidence?.file_name ?? "Bukti aktivitas"}
                className="max-h-[62vh] w-auto rounded-md object-contain"
              />
            </div>
          )}

          {!loading && !error && signedUrl && kind === "pdf" && (
            <iframe
              src={signedUrl}
              title={evidence?.file_name ?? "Pratinjau PDF"}
              className="h-[65vh] w-full rounded-md border border-border bg-white"
            />
          )}

          {!loading && !error && signedUrl && kind === "excel" && (
            <div className="flex h-[260px] flex-col items-center justify-center gap-3 text-center">
              <FileSpreadsheet className="h-10 w-10 text-primary" />
              <p className="text-sm font-medium text-foreground">
                Pratinjau langsung tidak tersedia untuk file Excel.
              </p>
              <a
                href={downloadHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-white hover:bg-primary/90"
              >
                <Download className="h-3.5 w-3.5" />
                Unduh File Excel
              </a>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <div className="flex items-center gap-2">
            {signedUrl && (
              <a
                href={signedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Buka di Tab Baru
              </a>
            )}
            <a
              href={downloadHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-white transition-colors hover:bg-primary/90"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh File
            </a>
          </div>
          <Button type="button" variant="outline" onClick={onClose}>
            Tutup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface HcEvidenceListProps {
  evidences: HcEvidenceItem[];
  onPreview: (evidence: HcEvidenceItem) => void;
  compact?: boolean;
}

export function HcEvidenceList({
  evidences,
  onPreview,
  compact = false,
}: HcEvidenceListProps) {
  if (evidences.length === 0) {
    return (
      <p className="text-xs italic text-muted-foreground">
        Tidak ada file bukti dilampirkan.
      </p>
    );
  }

  return (
    <div className={compact ? "flex flex-wrap gap-2" : "grid gap-2 sm:grid-cols-2"}>
      {evidences.map((ev) => {
        const kind = getEvidenceKind(ev.file_type);
        const canPreview = isPreviewableEvidence(ev.file_type);
        const Icon =
          kind === "image"
            ? ImageIcon
            : kind === "pdf"
              ? FileText
              : FileSpreadsheet;

        return (
          <div
            key={ev.id}
            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-brand-soft text-primary">
                <Icon className="h-3.5 w-3.5" />
              </span>
              <div className="min-w-0">
                <p
                  className="truncate font-medium text-foreground"
                  title={ev.file_name}
                >
                  {ev.file_name}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {getEvidenceKindLabel(ev.file_type)} ·{" "}
                  {formatFileSize(ev.file_size)}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {canPreview && (
                <button
                  type="button"
                  onClick={() => onPreview(ev)}
                  title="Pratinjau file bukti"
                  className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  <Eye className="h-3 w-3" />
                  <span className="hidden sm:inline">Lihat</span>
                </button>
              )}
              <a
                href={`/api/hc/evidences/${ev.id}?mode=download`}
                target="_blank"
                rel="noopener noreferrer"
                title="Unduh file bukti"
                className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <Download className="h-3 w-3" />
                <span className="hidden sm:inline">Unduh</span>
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}