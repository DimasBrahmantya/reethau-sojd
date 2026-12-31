"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Loader2,
  Paperclip,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react";
import {
  deleteActionItemAction,
  saveActionItemAction,
  verifyActionItemAction,
} from "@/actions/hc-work";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatFileSize } from "@/lib/hc/evidence-rules";
import { HC_DOCUMENT_ACCEPT_ATTR } from "@/lib/hc/governance/document-file-rules";
import type { ActionItemData } from "@/lib/queries/hc-governance-work";
import { HcResourceWorkspace } from "./resource-workspace";
import {
  TONE_AMBER,
  TONE_BLUE,
  TONE_GRAY,
  TONE_GREEN,
  TONE_RED,
  type GovernanceAttachment,
  type GovernanceColumn,
  type GovernanceField,
  type GovernanceOption,
  type GovernanceRow,
  type GovernanceTone,
} from "./types";

const PRIORITY_TONES: Record<string, GovernanceTone> = {
  high: { label: "Tinggi", className: TONE_RED },
  medium: { label: "Sedang", className: TONE_AMBER },
  low: { label: "Rendah", className: TONE_GRAY },
};

const PRIORITY_OPTIONS: GovernanceOption[] = [
  { value: "high", label: "Tinggi" },
  { value: "medium", label: "Sedang" },
  { value: "low", label: "Rendah" },
];

const ACTION_STATUS: Record<string, GovernanceTone> = {
  open: { label: "Open", className: TONE_GRAY },
  in_progress: { label: "Berjalan", className: TONE_BLUE },
  blocked: { label: "Terblokir", className: TONE_RED },
  completed: { label: "Selesai", className: TONE_AMBER },
  verified: { label: "Terverifikasi", className: TONE_GREEN },
};

const EDITABLE_ACTION_STATUS_OPTIONS: GovernanceOption[] = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "Berjalan" },
  { value: "blocked", label: "Terblokir" },
  { value: "completed", label: "Selesai" },
];

function toOptions(tones: Record<string, GovernanceTone>): GovernanceOption[] {
  return Object.entries(tones).map(([value, t]) => ({ value, label: t.label }));
}

export function ActionItemWorkspace({
  data,
  canWrite,
  canVerify,
}: {
  data: ActionItemData;
  canWrite: boolean;
  canVerify: boolean;
}) {
  const router = useRouter();
  const { lookups } = data;
  const [evidenceMap, setEvidenceMap] = useState<
    Record<string, GovernanceAttachment[]>
  >(data.evidenceByActionId);
  const [evidenceRow, setEvidenceRow] = useState<GovernanceRow | null>(null);
  const [evidenceError, setEvidenceError] = useState<string | null>(null);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);

  const [verifyingRow, setVerifyingRow] = useState<GovernanceRow | null>(null);
  const [verifyNotes, setVerifyNotes] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, startVerify] = useTransition();

  const columns: GovernanceColumn[] = [
    { key: "tracker_id", label: "ID Tracker" },
    { key: "title", label: "Action Item", className: "min-w-[220px]" },
    { key: "document_number", label: "No. Dokumen" },
    { key: "department_name", label: "Departemen" },
    { key: "assignee_name", label: "Penanggung Jawab" },
    { key: "due_date", label: "Tenggat", kind: "date" },
    {
      key: "overdue",
      label: "SLA",
      kind: "badge",
      tones: { Terlambat: { label: "Terlambat", className: TONE_RED } },
    },
    { key: "priority", label: "Prioritas", kind: "badge", tones: PRIORITY_TONES },
    { key: "progress_pct", label: "Progres", kind: "percent" },
    { key: "status", label: "Status", kind: "badge", tones: ACTION_STATUS },
  ];

  const fields: GovernanceField[] = [
    {
      name: "tracker_id",
      label: "ID Tracker",
      type: "text",
      placeholder: "Otomatis jika dikosongkan (mis. ACT-2026-XXXX)",
    },
    {
      name: "document_number",
      label: "Nomor Dokumen Referensi",
      type: "text",
      placeholder: "Mis. RCE-SOP-001",
    },
    { name: "title", label: "Judul Tindakan", type: "text", required: true, wide: true },
    {
      name: "department_id",
      label: "Departemen",
      type: "select",
      required: true,
      options: lookups.departments,
    },
    {
      name: "assignee_profile_id",
      label: "Penanggung Jawab",
      type: "select",
      required: true,
      options: lookups.profiles,
    },
    { name: "due_date", label: "Tenggat", type: "date", required: true },
    {
      name: "priority",
      label: "Prioritas",
      type: "select",
      required: true,
      options: PRIORITY_OPTIONS,
      defaultValue: "medium",
    },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      options: EDITABLE_ACTION_STATUS_OPTIONS,
      defaultValue: "open",
    },
    { name: "progress_pct", label: "Progres (%)", type: "number", step: "1", defaultValue: 0 },
    { name: "kpi_id", label: "KPI Terkait", type: "select", options: lookups.kpis },
    { name: "work_plan_id", label: "Rencana Kerja Terkait", type: "select", options: data.workPlans },
    { name: "description", label: "Deskripsi", type: "textarea", wide: true },
    { name: "expected_outcome", label: "Hasil yang Diharapkan", type: "textarea", wide: true },
    { name: "escalated_to", label: "Dieskalasi Ke", type: "text" },
    { name: "escalation_notes", label: "Catatan Eskalasi", type: "textarea", wide: true },
  ];

  const completedCount = data.rows.filter((r) => r.status === "completed").length;
  const verifiedCount = data.rows.filter((r) => r.status === "verified").length;
  const overdueCount = data.rows.filter((r) => r.overdue === "Terlambat").length;

  function openVerify(row: GovernanceRow) {
    setVerifyingRow(row);
    setVerifyNotes(String(row.verification_notes ?? ""));
    setVerifyError(null);
  }

  function handleVerifyDecision(decision: "verify" | "reject") {
    if (!verifyingRow) return;
    setVerifyError(null);
    startVerify(async () => {
      const res = await verifyActionItemAction(verifyingRow.id, decision, verifyNotes);
      if (!res.success) {
        setVerifyError(res.error);
        return;
      }
      setVerifyingRow(null);
      setVerifyNotes("");
      router.refresh();
    });
  }

  async function handleUploadEvidence(actionId: string, file: File | null) {
    if (!file) return;
    setUploadingEvidence(true);
    setEvidenceError(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch(`/api/hc/action-items/${actionId}/evidence`, {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        error?: string;
        files?: GovernanceAttachment[];
      };
      if (!res.ok) {
        setEvidenceError(json.error ?? "Gagal mengunggah bukti.");
        return;
      }
      if (json.files) {
        setEvidenceMap((prev) => ({ ...prev, [actionId]: json.files! }));
      }
      router.refresh();
    } catch {
      setEvidenceError("Terjadi kesalahan jaringan saat mengunggah bukti.");
    } finally {
      setUploadingEvidence(false);
    }
  }

  async function handleDeleteEvidence(actionId: string, fileId: string) {
    if (!window.confirm("Hapus file bukti ini?")) return;
    setEvidenceError(null);
    const res = await fetch(
      `/api/hc/action-items/${actionId}/evidence?fileId=${encodeURIComponent(fileId)}`,
      { method: "DELETE" }
    );
    const json = (await res.json()) as {
      error?: string;
      files?: GovernanceAttachment[];
    };
    if (!res.ok) {
      setEvidenceError(json.error ?? "Gagal menghapus bukti.");
      return;
    }
    if (json.files) {
      setEvidenceMap((prev) => ({ ...prev, [actionId]: json.files! }));
    }
    router.refresh();
  }

  const activeEvidenceFiles = evidenceRow ? (evidenceMap[evidenceRow.id] ?? []) : [];
  const verifyingEvidenceFiles = verifyingRow
    ? (evidenceMap[verifyingRow.id] ?? [])
    : [];

  return (
    <>
      <HcResourceWorkspace
        title="Action Items"
        subtitle="Tindak lanjut lintas departemen dari review KPI dan rencana kerja. Status Selesai memerlukan verifikasi HC Head agar menjadi Terverifikasi."
        entityLabel="Action Item"
        rows={data.rows}
        columns={columns}
        fields={fields}
        stats={[
          { label: "Total Action", value: data.rows.length },
          {
            label: "Menunggu Verifikasi",
            value: completedCount,
            tone: "amber",
            hint: "Status Selesai",
          },
          { label: "Terverifikasi", value: verifiedCount, tone: "green" },
          { label: "Terlambat", value: overdueCount, tone: "red" },
        ]}
        exportFileName="hc-action-items"
        filters={[
          { key: "department_id", label: "Departemen", options: lookups.departments },
          { key: "status", label: "Status", options: toOptions(ACTION_STATUS) },
          { key: "assignee_profile_id", label: "PIC", options: lookups.profiles },
        ]}
        canWrite={canWrite}
        canEditRow={(row) => row.status !== "verified"}
        canDeleteRow={(row) => row.status !== "verified"}
        rowActions={(row) => {
          const count = (evidenceMap[row.id] ?? []).length;
          return (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                title="Bukti penyelesaian"
                onClick={() => {
                  setEvidenceRow(row);
                  setEvidenceError(null);
                }}
              >
                <Paperclip className="h-3.5 w-3.5" />
                {count > 0 ? count : null}
              </Button>
              {canVerify && (row.status === "completed" || row.status === "verified") && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-2 text-xs text-primary hover:bg-secondary"
                  onClick={() => openVerify(row)}
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {row.status === "verified" ? "Tinjau" : "Verifikasi"}
                </Button>
              )}
            </>
          );
        }}
        onSave={saveActionItemAction}
        onDelete={deleteActionItemAction}
      />

      {/* Evidence Attachments Dialog */}
      <Dialog
        open={Boolean(evidenceRow)}
        onOpenChange={(open) => {
          if (!open) setEvidenceRow(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Bukti Penyelesaian</DialogTitle>
            <DialogDescription>
              {evidenceRow
                ? `${evidenceRow.tracker_id ? `${evidenceRow.tracker_id} · ` : ""}${String(evidenceRow.title)}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {evidenceRow && canWrite && evidenceRow.status !== "verified" && (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-secondary/30 p-3">
                <p className="text-xs text-muted-foreground">
                  Unggah PDF, gambar, Word, atau Excel (maks 15 MB).
                </p>
                <label className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90">
                  {uploadingEvidence ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  Unggah
                  <input
                    type="file"
                    className="hidden"
                    accept={HC_DOCUMENT_ACCEPT_ATTR}
                    disabled={uploadingEvidence}
                    onChange={(e) => {
                      void handleUploadEvidence(
                        evidenceRow.id,
                        e.target.files?.[0] ?? null
                      );
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            )}

            {evidenceError && (
              <p role="alert" className="text-sm text-destructive">
                {evidenceError}
              </p>
            )}

            {activeEvidenceFiles.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted-foreground">
                Belum ada file bukti yang diunggah.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {activeEvidenceFiles.map((f) => (
                  <li
                    key={f.id}
                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {f.file_name}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatFileSize(f.file_size)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <a
                        href={`/api/hc/action-items/${evidenceRow!.id}/evidence?fileId=${f.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Lihat file"
                        className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                      <a
                        href={`/api/hc/action-items/${evidenceRow!.id}/evidence?fileId=${f.id}&mode=download`}
                        title="Unduh file"
                        className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                      {canWrite && evidenceRow?.status !== "verified" && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() =>
                            void handleDeleteEvidence(evidenceRow!.id, f.id)
                          }
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <DialogFooter>
            <Button type="button" onClick={() => setEvidenceRow(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Verification Dialog */}
      <Dialog
        open={Boolean(verifyingRow)}
        onOpenChange={(open) => {
          if (!open) setVerifyingRow(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Verifikasi Action Item</DialogTitle>
            <DialogDescription>
              {verifyingRow ? String(verifyingRow.title) : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {verifyingRow && (
              <div className="space-y-1 rounded-md border border-border bg-secondary/40 p-3 text-xs">
                <p>
                  <span className="text-muted-foreground">ID Tracker:</span>{" "}
                  <strong>{String(verifyingRow.tracker_id ?? "-")}</strong> ·{" "}
                  <span className="text-muted-foreground">PIC:</span>{" "}
                  <strong>{String(verifyingRow.assignee_name ?? "-")}</strong>
                </p>
                {verifyingRow.expected_outcome && (
                  <p>
                    <span className="text-muted-foreground">Hasil diharapkan:</span>{" "}
                    {String(verifyingRow.expected_outcome)}
                  </p>
                )}
                {verifyingRow.verified_by_name && (
                  <p>
                    <span className="text-muted-foreground">Diverifikasi oleh:</span>{" "}
                    <strong>{String(verifyingRow.verified_by_name)}</strong>
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Bukti Penyelesaian ({verifyingEvidenceFiles.length} file)</Label>
              {verifyingEvidenceFiles.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Belum ada file bukti terlampir.
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-md border border-border">
                  {verifyingEvidenceFiles.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                    >
                      <span className="truncate">{f.file_name}</span>
                      <a
                        href={`/api/hc/action-items/${verifyingRow!.id}/evidence?fileId=${f.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline"
                      >
                        Lihat
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="verify-notes">
                Catatan Verifikasi (wajib jika menolak)
              </Label>
              <Textarea
                id="verify-notes"
                rows={3}
                placeholder="Catatan hasil pengecekan atau alasan pengembalian..."
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
              />
            </div>

            {verifyError && (
              <p role="alert" className="text-sm text-destructive">
                {verifyError}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isVerifying}
              onClick={() => setVerifyingRow(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isVerifying}
              onClick={() => handleVerifyDecision("reject")}
            >
              {isVerifying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Tolak (Kembalikan)
            </Button>
            {verifyingRow?.status === "completed" && (
              <Button
                type="button"
                disabled={isVerifying}
                onClick={() => handleVerifyDecision("verify")}
              >
                {isVerifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Verifikasi
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
