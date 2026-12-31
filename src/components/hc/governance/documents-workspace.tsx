"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Send,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import {
  archiveDocumentAction,
  decideDocumentAction,
  deleteDocumentAction,
  saveDocumentAction,
  submitDocumentForReviewAction,
} from "@/actions/hc-documents";
import { PageTopbar } from "@/components/layout/page-topbar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { formatFileSize } from "@/lib/hc/evidence-rules";
import { HC_DOCUMENT_ACCEPT_ATTR } from "@/lib/hc/governance/document-file-rules";
import type {
  DocumentDetailData,
  DocumentListData,
} from "@/lib/queries/hc-governance-docs";
import { formatDateId, formatDateTimeId } from "@/lib/utils/format";
import { HcResourceWorkspace } from "./resource-workspace";
import {
  TONE_AMBER,
  TONE_GRAY,
  TONE_GREEN,
  TONE_RED,
  type GovernanceColumn,
  type GovernanceField,
  type GovernanceTone,
} from "./types";

export const DOC_STATUS_TONES: Record<string, GovernanceTone> = {
  draft: { label: "Draft", className: TONE_GRAY },
  in_review: { label: "Dalam Review", className: TONE_AMBER },
  approved: { label: "Disetujui", className: TONE_GREEN },
  rejected: { label: "Ditolak", className: TONE_RED },
  archived: { label: "Diarsipkan", className: TONE_GRAY },
};

export function DocumentsWorkspace({
  data,
  canWrite,
}: {
  data: DocumentListData;
  canWrite: boolean;
}) {
  const { lookups } = data;

  const columns: GovernanceColumn[] = [
    { key: "doc_code", label: "Kode" },
    { key: "title", label: "Judul Dokumen", className: "min-w-[240px]" },
    { key: "category_name", label: "Kategori" },
    { key: "department_name", label: "Departemen" },
    { key: "owner_name", label: "Pemilik" },
    { key: "current_version", label: "Versi" },
    { key: "effective_date", label: "Berlaku", kind: "date" },
    { key: "expiry_date", label: "Kedaluwarsa", kind: "date" },
    { key: "status", label: "Status", kind: "badge", tones: DOC_STATUS_TONES },
  ];

  const fields: GovernanceField[] = [
    { name: "doc_code", label: "Kode Dokumen", type: "text", required: true },
    { name: "title", label: "Judul", type: "text", required: true },
    { name: "category_id", label: "Kategori", type: "select", options: data.categories },
    {
      name: "department_id",
      label: "Departemen",
      type: "select",
      required: true,
      options: lookups.departments,
    },
    {
      name: "owner_profile_id",
      label: "Pemilik Dokumen",
      type: "select",
      required: true,
      options: lookups.profiles,
    },
    { name: "kpi_id", label: "KPI Terkait", type: "select", options: lookups.kpis },
    { name: "effective_date", label: "Tanggal Berlaku", type: "date" },
    { name: "expiry_date", label: "Tanggal Kedaluwarsa", type: "date" },
    { name: "description", label: "Deskripsi", type: "textarea", wide: true },
  ];

  const draftCount = data.rows.filter((r) => r.status === "draft").length;
  const inReviewCount = data.rows.filter((r) => r.status === "in_review").length;
  const approvedCount = data.rows.filter((r) => r.status === "approved").length;

  return (
    <HcResourceWorkspace
      title="Dokumen & Approval"
      subtitle="Kontrol dokumen HC: versi file privat, alur review, dan persetujuan HC Head."
      entityLabel="Dokumen"
      rows={data.rows}
      columns={columns}
      fields={fields}
      stats={[
        { label: "Total Dokumen", value: data.rows.length },
        { label: "Draft", value: draftCount },
        { label: "Dalam Review", value: inReviewCount, tone: "amber" },
        { label: "Disetujui", value: approvedCount, tone: "green" },
      ]}
      exportFileName="hc-dokumen-control"
      filters={[
        {
          key: "status",
          label: "Status",
          options: Object.entries(DOC_STATUS_TONES).map(([value, t]) => ({
            value,
            label: t.label,
          })),
        },
        { key: "department_id", label: "Departemen", options: lookups.departments },
        { key: "category_id", label: "Kategori", options: data.categories },
      ]}
      canWrite={canWrite}
      canEditRow={(row) => row.status !== "archived"}
      canDeleteRow={(row) => row.status !== "archived"}
      rowActions={(row) => (
        <Link
          href={`/hc/documents/${row.id}`}
          className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-primary hover:bg-secondary"
        >
          Versi & Approval
        </Link>
      )}
      onSave={saveDocumentAction}
      onDelete={deleteDocumentAction}
    />
  );
}

export function DocumentDetail({
  data,
  canWrite,
  canApprove,
}: {
  data: DocumentDetailData;
  canWrite: boolean;
  canApprove: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [comment, setComment] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [versionNumber, setVersionNumber] = useState("");
  const [changeNotes, setChangeNotes] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const { document: doc } = data;
  const status = DOC_STATUS_TONES[doc.status];

  function run(task: () => Promise<{ success: boolean; message?: string; error?: string }>) {
    setMessage(null);
    startTransition(async () => {
      const result = await task();
      setMessage({
        ok: result.success,
        text: (result.success ? result.message : result.error) ?? "",
      });
      if (result.success) {
        setComment("");
        router.refresh();
      }
    });
  }

  async function handleUploadVersion(e: React.FormEvent) {
    e.preventDefault();
    setUploadError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.set("documentId", doc.id);
      fd.set("versionNumber", versionNumber.trim());
      fd.set("changeNotes", changeNotes.trim());
      if (selectedFile) {
        fd.set("file", selectedFile);
      } else if (fileUrl.trim()) {
        fd.set("fileUrl", fileUrl.trim());
      }

      const res = await fetch("/api/hc/documents/versions", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        setUploadError(json.error ?? "Gagal mengunggah versi dokumen.");
        return;
      }

      setUploadOpen(false);
      setVersionNumber("");
      setChangeNotes("");
      setFileUrl("");
      setSelectedFile(null);
      setMessage({ ok: true, text: json.message ?? "Versi dokumen berhasil diunggah." });
      router.refresh();
    } catch {
      setUploadError("Terjadi kesalahan jaringan saat mengunggah file.");
    } finally {
      setUploading(false);
    }
  }

  function handleDeleteVersion(versionId: string) {
    if (!window.confirm("Hapus versi dokumen ini beserta filenya? Tindakan tidak dapat dibatalkan.")) {
      return;
    }
    setMessage(null);
    startTransition(async () => {
      const res = await fetch(`/api/hc/documents/versions/${versionId}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: string; message?: string };
      setMessage({
        ok: res.ok,
        text: (res.ok ? json.message : json.error) ?? "",
      });
      if (res.ok) router.refresh();
    });
  }

  const isArchived = doc.status === "archived";
  const canSubmit = canWrite && (doc.status === "draft" || doc.status === "rejected");
  const canDecide = canApprove && doc.status === "in_review";
  const canArchive = canApprove && !isArchived;

  function handleArchive() {
    if (
      !window.confirm(
        "Arsipkan dokumen ini? Setelah diarsipkan, dokumen dan versinya akan terkunci permanen."
      )
    ) {
      return;
    }
    run(() => archiveDocumentAction(doc.id));
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title={`${doc.docCode} - ${doc.title}`}
        subtitle={`${doc.departmentName} · Pemilik: ${doc.ownerName}`}
        actions={
          <Link
            href="/hc/documents"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-secondary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Semua Dokumen
          </Link>
        }
      />

      <div className="flex flex-col gap-6 p-6 xl:px-8">
        <section className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-border bg-card p-4 text-sm">
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${status?.className ?? TONE_GRAY}`}
          >
            {status?.label ?? doc.status}
          </span>
          <span>
            Versi aktif: <strong>{doc.currentVersion ?? "-"}</strong>
          </span>
          <span>
            Kategori: <strong>{doc.categoryName ?? "-"}</strong>
          </span>
          <span>
            Berlaku: <strong>{doc.effectiveDate ? formatDateId(doc.effectiveDate) : "-"}</strong>
          </span>
          <span>
            Kedaluwarsa: <strong>{doc.expiryDate ? formatDateId(doc.expiryDate) : "-"}</strong>
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {canSubmit && (
              <Button
                size="sm"
                disabled={isPending}
                onClick={() => run(() => submitDocumentForReviewAction(doc.id))}
              >
                {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Ajukan Review
              </Button>
            )}
            {canArchive && (
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={handleArchive}
              >
                <Archive className="h-4 w-4" />
                Arsipkan
              </Button>
            )}
          </div>
        </section>

        {message && (
          <div
            role="status"
            className={`rounded-md border px-3 py-2 text-sm ${
              message.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {message.text}
          </div>
        )}

        {canDecide && (
          <section className="space-y-3 rounded-lg border border-amber-200 bg-amber-50/50 p-4">
            <h2 className="font-display text-base font-bold text-foreground">
              Keputusan HC Head
            </h2>
            <p className="text-xs text-muted-foreground">
              Keputusan berlaku untuk versi terbaru. Alasan wajib diisi jika menolak.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="decision-comment">Komentar</Label>
              <Textarea
                id="decision-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={isPending}
                onClick={() => run(() => decideDocumentAction(doc.id, "approved", comment))}
              >
                <CheckCircle2 className="h-4 w-4" />
                Setujui
              </Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={isPending}
                onClick={() => run(() => decideDocumentAction(doc.id, "rejected", comment))}
              >
                <XCircle className="h-4 w-4" />
                Tolak
              </Button>
            </div>
          </section>
        )}

        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                Riwayat Versi
              </h2>
              <p className="text-xs text-muted-foreground">
                Unggah file ke penyimpanan privat (maks 15 MB) atau lampirkan tautan URL. Versi baru mengembalikan dokumen ke Draft.
              </p>
            </div>
            {canWrite && !isArchived && (
              <Button size="sm" onClick={() => setUploadOpen(true)}>
                <Upload className="h-4 w-4" />
                Unggah Versi
              </Button>
            )}
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Versi</TableHead>
                  <TableHead>File</TableHead>
                  <TableHead className="min-w-[200px]">Catatan Perubahan</TableHead>
                  <TableHead>Diunggah Oleh</TableHead>
                  <TableHead>Dibuat</TableHead>
                  <TableHead>Disetujui</TableHead>
                  <TableHead className="w-28 text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.versions.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-10 text-center text-sm text-muted-foreground"
                    >
                      Belum ada versi dokumen.
                    </TableCell>
                  </TableRow>
                )}
                {data.versions.map((v) => {
                  const hasStorage = Boolean(v.storage_path);
                  const hasUrl = Boolean(v.file_url);
                  const sizeLabel =
                    typeof v.file_size === "number" && v.file_size > 0
                      ? ` (${formatFileSize(v.file_size)})`
                      : "";
                  return (
                    <TableRow key={v.id}>
                      <TableCell className="font-medium">{v.version_number}</TableCell>
                      <TableCell>
                        {v.file_name ? (
                          <span>
                            {v.file_name}
                            <span className="text-xs text-muted-foreground">{sizeLabel}</span>
                          </span>
                        ) : hasUrl ? (
                          <span className="text-xs text-muted-foreground">Tautan eksternal</span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell>{v.change_notes ?? "-"}</TableCell>
                      <TableCell>{v.uploaded_by_name ?? "-"}</TableCell>
                      <TableCell>{v.created_at ? formatDateId(String(v.created_at)) : "-"}</TableCell>
                      <TableCell>{v.approved_at ? formatDateId(String(v.approved_at)) : "-"}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {hasStorage && (
                            <>
                              <a
                                href={`/api/hc/documents/versions/${v.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label="Lihat file"
                                title="Lihat file"
                                className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary"
                              >
                                <ExternalLink className="h-4 w-4" />
                              </a>
                              <a
                                href={`/api/hc/documents/versions/${v.id}?mode=download`}
                                aria-label="Unduh file"
                                title="Unduh file"
                                className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary"
                              >
                                <Download className="h-4 w-4" />
                              </a>
                            </>
                          )}
                          {!hasStorage && hasUrl && (
                            <a
                              href={String(v.file_url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Buka tautan"
                              title="Buka tautan"
                              className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </a>
                          )}
                          {canWrite && !isArchived && !v.approved_at && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Hapus versi"
                              disabled={isPending}
                              onClick={() => handleDeleteVersion(v.id)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-foreground">
            Riwayat Approval
          </h2>
          {data.approvals.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada keputusan approval.</p>
          ) : (
            <ul className="space-y-2">
              {data.approvals.map((a) => (
                <li key={a.id} className="rounded-lg border border-border bg-card p-3 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${
                        a.decision === "approved" ? TONE_GREEN : TONE_RED
                      }`}
                    >
                      {a.decision === "approved" ? "Disetujui" : "Ditolak"}
                    </span>
                    <span>Versi {a.versionNumber}</span>
                    <span className="text-muted-foreground">
                      oleh {a.approverName} · {formatDateTimeId(a.decidedAt)}
                    </span>
                  </div>
                  {a.comment && <p className="mt-1.5 text-muted-foreground">{a.comment}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Unggah Versi Baru</DialogTitle>
            <DialogDescription>
              Pilih file (PDF, DOC/DOCX, XLS/XLSX, TXT, JPG/PNG/WEBP, maks 15 MB) atau isi tautan URL eksternal.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUploadVersion} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ver-number">Nomor Versi *</Label>
              <Input
                id="ver-number"
                required
                maxLength={20}
                placeholder="v1.1"
                value={versionNumber}
                onChange={(e) => setVersionNumber(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ver-file">File Dokumen (Bucket Privat)</Label>
              <Input
                id="ver-file"
                type="file"
                accept={HC_DOCUMENT_ACCEPT_ATTR}
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
              {selectedFile && (
                <p className="text-xs text-muted-foreground">
                  {selectedFile.name} ({formatFileSize(selectedFile.size)})
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ver-url">Atau Tautan URL Eksternal</Label>
              <Input
                id="ver-url"
                type="url"
                placeholder="https://..."
                disabled={Boolean(selectedFile)}
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ver-notes">Catatan Perubahan</Label>
              <Textarea
                id="ver-notes"
                rows={3}
                value={changeNotes}
                onChange={(e) => setChangeNotes(e.target.value)}
              />
            </div>

            {uploadError && (
              <p role="alert" className="text-sm text-destructive">
                {uploadError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setUploadOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={uploading}>
                {uploading && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan Versi
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
