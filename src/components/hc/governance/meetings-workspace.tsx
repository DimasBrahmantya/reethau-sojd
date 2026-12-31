"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  FileText,
  ListChecks,
  Loader2,
  PlusCircle,
  Printer,
  Trash2,
  Upload,
} from "lucide-react";
import {
  createActionFromExceptionReviewAction,
  deleteMeetingAction,
  deleteMeetingExceptionReviewAction,
  saveMeetingAction,
  saveMeetingExceptionReviewAction,
} from "@/actions/hc-meetings";
import { PageTopbar } from "@/components/layout/page-topbar";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatFileSize } from "@/lib/hc/evidence-rules";
import { HC_DOCUMENT_ACCEPT_ATTR } from "@/lib/hc/governance/document-file-rules";
import { printOperationalTemplatePdf } from "@/lib/hc/governance/operational-pdf";
import type {
  MeetingDetailData,
  MeetingListData,
} from "@/lib/queries/hc-governance-meetings";
import { cn } from "@/lib/utils/cn";
import { formatDateId } from "@/lib/utils/format";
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
  type GovernanceTone,
} from "./types";

type MeetingTab = "summary" | "exceptions" | "actions";

const MEETING_TYPE_TONES: Record<string, GovernanceTone> = {
  department: { label: "Department Meeting", className: TONE_BLUE },
  cross_dept_kpi_review: {
    label: "Cross-Dept KPI Review (W4)",
    className: TONE_AMBER,
  },
};

const MINUTES_STATUS_TONES: Record<string, GovernanceTone> = {
  draft: { label: "Draft Notulen", className: TONE_GRAY },
  completed: { label: "Notulen Selesai", className: TONE_GREEN },
};

const ACTION_STATUS_TONES: Record<string, GovernanceTone> = {
  open: { label: "Open", className: TONE_GRAY },
  in_progress: { label: "Berjalan", className: TONE_BLUE },
  blocked: { label: "Terblokir", className: TONE_RED },
  completed: { label: "Selesai", className: TONE_AMBER },
  verified: { label: "Terverifikasi", className: TONE_GREEN },
};

const toOptions = (tones: Record<string, GovernanceTone>): GovernanceOption[] =>
  Object.entries(tones).map(([value, t]) => ({ value, label: t.label }));

export function MeetingsWorkspace({
  data,
  canWrite,
}: {
  data: MeetingListData;
  canWrite: boolean;
}) {
  const { lookups } = data;
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const todayIso = now.toISOString().slice(0, 10);

  const columns: GovernanceColumn[] = [
    { key: "meeting_date", label: "Tanggal", kind: "date" },
    { key: "title", label: "Judul Rapat", className: "min-w-[220px]" },
    {
      key: "meeting_type",
      label: "Tipe",
      kind: "badge",
      tones: MEETING_TYPE_TONES,
    },
    { key: "department_name", label: "Departemen" },
    { key: "leader_name", label: "Leader" },
    { key: "location", label: "Lokasi" },
    {
      key: "minutes_status",
      label: "Notulen",
      kind: "badge",
      tones: MINUTES_STATUS_TONES,
    },
  ];

  const fields: GovernanceField[] = [
    { name: "title", label: "Judul Rapat", type: "text", required: true, wide: true },
    {
      name: "meeting_type",
      label: "Tipe Rapat",
      type: "select",
      required: true,
      options: toOptions(MEETING_TYPE_TONES),
      defaultValue: "cross_dept_kpi_review",
    },
    { name: "month_period", label: "Periode Bulan", type: "month", defaultValue: defaultMonth },
    { name: "meeting_date", label: "Tanggal Rapat", type: "date", required: true },
    { name: "start_time", label: "Jam Mulai", type: "text", placeholder: "09:00" },
    { name: "end_time", label: "Jam Selesai", type: "text", placeholder: "11:00" },
    { name: "location", label: "Lokasi / Link Meeting", type: "text" },
    { name: "department_id", label: "Departemen (opsional untuk Cross-Dept)", type: "select", options: lookups.departments },
    { name: "organizer_profile_id", label: "Organizer", type: "select", options: lookups.profiles },
    { name: "leader_profile_id", label: "Meeting Leader", type: "select", options: lookups.profiles },
    { name: "notetaker_profile_id", label: "Notulis", type: "select", options: lookups.profiles },
    {
      name: "participant_ids",
      label: "Daftar Peserta Rapat",
      type: "multiselect",
      options: lookups.profiles,
      wide: true,
    },
    {
      name: "minutes_status",
      label: "Status Notulen",
      type: "select",
      required: true,
      options: toOptions(MINUTES_STATUS_TONES),
      defaultValue: "draft",
    },
    { name: "next_review_date", label: "Tanggal Review Berikutnya", type: "date" },
    { name: "objective", label: "Tujuan Rapat", type: "textarea", wide: true },
    { name: "agenda", label: "Agenda", type: "textarea", wide: true },
    { name: "summary", label: "Ringkasan", type: "textarea", wide: true },
    { name: "minutes", label: "Notulen Rapat", type: "textarea", wide: true },
    { name: "decisions", label: "Keputusan Rapat", type: "textarea", wide: true },
    { name: "escalation_issues", label: "Isu Eskalasi", type: "textarea", wide: true },
    { name: "escalation_recipient", label: "Tujuan Eskalasi", type: "text" },
    { name: "leader_notes", label: "Catatan Leader", type: "textarea", wide: true },
  ];

  const upcomingCount = data.rows.filter(
    (r) => String(r.meeting_date ?? "") >= todayIso
  ).length;
  const completedCount = data.rows.filter(
    (r) => r.minutes_status === "completed"
  ).length;
  const draftCount = data.rows.filter((r) => r.minutes_status === "draft").length;

  return (
    <HcResourceWorkspace
      title="04 | Meeting & Review W4"
      subtitle="Rapat departemen dan Cross-Department KPI Review Minggu ke-4: agenda, notulen, review exception, keputusan, dan tindak lanjut."
      entityLabel="Rapat"
      rows={data.rows}
      columns={columns}
      fields={fields}
      stats={[
        { label: "Total Rapat", value: data.rows.length },
        { label: "Akan Datang", value: upcomingCount, tone: "blue" },
        { label: "Notulen Selesai", value: completedCount, tone: "green" },
        { label: "Draft Notulen", value: draftCount, tone: "amber" },
      ]}
      exportFileName="hc-meetings-review"
      filters={[
        {
          key: "meeting_type",
          label: "Tipe",
          options: toOptions(MEETING_TYPE_TONES),
        },
        {
          key: "minutes_status",
          label: "Notulen",
          options: toOptions(MINUTES_STATUS_TONES),
        },
        {
          key: "department_id",
          label: "Departemen",
          options: lookups.departments,
        },
      ]}
      canWrite={canWrite}
      rowActions={(row) => (
        <Link
          href={`/hc/meetings/${row.id}`}
          className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-primary hover:bg-secondary"
        >
          Buka Rapat
        </Link>
      )}
      onSave={saveMeetingAction}
      onDelete={deleteMeetingAction}
    />
  );
}

export function MeetingDetailWorkspace({
  data,
  canWrite,
}: {
  data: MeetingDetailData;
  canWrite: boolean;
}) {
  const router = useRouter();
  const { meeting, lookups, exceptionOptions } = data;
  const meetingId = meeting.id;
  const [tab, setTab] = useState<MeetingTab>("summary");
  const [isCreatingAction, startCreateAction] = useTransition();
  const [mediaFiles, setMediaFiles] = useState<GovernanceAttachment[]>(
    data.mediaFiles
  );
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  async function handleUploadMedia(file: File | null) {
    if (!file) return;
    setUploadingMedia(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch(`/api/hc/meetings/${meetingId}/media`, {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        error?: string;
        message?: string;
        files?: GovernanceAttachment[];
      };
      if (!res.ok) {
        setNotice({ ok: false, text: json.error ?? "Gagal mengunggah media." });
        return;
      }
      if (json.files) setMediaFiles(json.files);
      setNotice({ ok: true, text: json.message ?? "Lampiran berhasil diunggah." });
      router.refresh();
    } catch {
      setNotice({ ok: false, text: "Terjadi kesalahan jaringan saat mengunggah media." });
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handleDeleteMedia(fileId: string) {
    if (!window.confirm("Hapus lampiran media rapat ini?")) return;
    setNotice(null);
    const res = await fetch(
      `/api/hc/meetings/${meetingId}/media?fileId=${encodeURIComponent(fileId)}`,
      { method: "DELETE" }
    );
    const json = (await res.json()) as {
      error?: string;
      message?: string;
      files?: GovernanceAttachment[];
    };
    if (res.ok && json.files) setMediaFiles(json.files);
    setNotice({
      ok: res.ok,
      text: (res.ok ? json.message : json.error) ?? "",
    });
    if (res.ok) router.refresh();
  }

  const reviewColumns: GovernanceColumn[] = [
    { key: "kpi_label", label: "KPI Exception", className: "min-w-[200px]" },
    { key: "department_name", label: "Dept" },
    { key: "decision", label: "Keputusan", className: "min-w-[200px]" },
    { key: "decided_by_name", label: "Decision Maker" },
    { key: "primary_pic_name", label: "PIC Utama" },
    { key: "due_date", label: "Due Date", kind: "date" },
  ];

  const reviewFields: GovernanceField[] = [
    {
      name: "exception_id",
      label: "Exception KPI",
      type: "select",
      required: true,
      options: exceptionOptions,
      wide: true,
    },
    { name: "discussion_notes", label: "Catatan Diskusi", type: "textarea", wide: true },
    { name: "options", label: "Opsi / Rekomendasi", type: "textarea", wide: true },
    { name: "decision", label: "Keputusan Rapat", type: "textarea", wide: true },
    {
      name: "decided_by_profile_id",
      label: "Decision Maker",
      type: "select",
      options: lookups.profiles,
    },
    {
      name: "primary_pic_profile_id",
      label: "PIC Utama",
      type: "select",
      options: lookups.profiles,
    },
    { name: "due_date", label: "Due Date", type: "date" },
  ];

  function handleCreateAction(reviewId: string) {
    setNotice(null);
    startCreateAction(async () => {
      const res = await createActionFromExceptionReviewAction(
        reviewId,
        meetingId
      );
      setNotice({
        ok: res.success,
        text: (res.success ? res.message : res.error) ?? "",
      });
      if (res.success) router.refresh();
    });
  }

  function handlePrintTemplate04() {
    printOperationalTemplatePdf({
      templateCode: "04 | CROSS-DEPARTMENT KPI REVIEW & ACTION TRACKER",
      docRef: `04 | MEETING & ACTION · ${String(meeting.month_period ?? meeting.meeting_date)}`,
      title: String(meeting.title),
      subtitle: `${MEETING_TYPE_TONES[String(meeting.meeting_type)]?.label ?? ""} · Tanggal: ${formatDateId(String(meeting.meeting_date))}`,
      sections: [
        {
          heading: "A. RINGKASAN & IDENTITAS MEETING",
          keyValues: [
            {
              label: "Tanggal / Waktu",
              value: `${formatDateId(String(meeting.meeting_date))}${meeting.start_time ? ` · ${meeting.start_time}${meeting.end_time ? `–${meeting.end_time}` : ""}` : ""}`,
            },
            { label: "Lokasi", value: String(meeting.location ?? "-") },
            { label: "Meeting Leader", value: String(meeting.leader_name ?? "-") },
            {
              label: "Notulis / Organizer",
              value: String(
                meeting.notetaker_name ?? meeting.organizer_name ?? "-"
              ),
            },
            { label: "Peserta Rapat", value: String(meeting.participant_names ?? "-") },
            { label: "Tujuan & Agenda", value: [meeting.objective, meeting.agenda].filter(Boolean).join("\n") || "-" },
            { label: "Ringkasan & Keputusan", value: [meeting.summary, meeting.decisions].filter(Boolean).join("\n") || "-" },
          ],
        },
        {
          heading: "B. KPI EXCEPTION REVIEW & DECISION",
          headers: [
            "No.",
            "KPI Exception",
            "Dept",
            "Fakta",
            "Opsi / Diskusi",
            "Keputusan",
            "Decision Maker",
            "PIC Utama",
            "Due Date",
          ],
          rows: data.exceptionReviews.map((r, idx) => [
            idx + 1,
            String(r.kpi_label ?? "-"),
            String(r.department_name ?? "-"),
            String(r.facts ?? "-"),
            [r.discussion_notes, r.options].filter(Boolean).join(" / ") || "-",
            String(r.decision ?? "-"),
            String(r.decided_by_name ?? "-"),
            String(r.primary_pic_name ?? "-"),
            r.due_date ? formatDateId(String(r.due_date)) : "-",
          ]),
        },
        {
          heading: "C. ACTION TRACKER TERKAIT",
          headers: [
            "No.",
            "ID Tracker",
            "Action Item",
            "Departemen",
            "PIC",
            "Tenggat",
            "Progres",
            "Status",
          ],
          rows: data.linkedActions.map((a, idx) => [
            idx + 1,
            String(a.tracker_id ?? "-"),
            String(a.title ?? "-"),
            String(a.department_name ?? "-"),
            String(a.assignee_name ?? "-"),
            a.due_date ? formatDateId(String(a.due_date)) : "-",
            `${a.progress_pct ?? 0}%`,
            ACTION_STATUS_TONES[String(a.status)]?.label ?? String(a.status),
          ]),
        },
        {
          heading: "D. ESKALASI & CATATAN PENUTUP",
          keyValues: [
            { label: "Isu Eskalasi", value: String(meeting.escalation_issues ?? "-") },
            { label: "Tujuan Eskalasi", value: String(meeting.escalation_recipient ?? "-") },
            { label: "Catatan Leader", value: String(meeting.leader_notes ?? "-") },
            {
              label: "Review Berikutnya",
              value: meeting.next_review_date
                ? formatDateId(String(meeting.next_review_date))
                : "-",
            },
          ],
        },
      ],
      signatures: [
        { role: "Disusun oleh (Notulis)", name: meeting.notetaker_name ? String(meeting.notetaker_name) : undefined },
        { role: "Diperiksa oleh (Leader)", name: meeting.leader_name ? String(meeting.leader_name) : undefined },
        { role: "Disetujui oleh" },
      ],
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title={String(meeting.title)}
        subtitle={`${formatDateId(String(meeting.meeting_date))} · ${String(meeting.department_name ?? "Lintas Departemen")}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold",
                MINUTES_STATUS_TONES[String(meeting.minutes_status)]?.className ??
                  TONE_GRAY
              )}
            >
              {MINUTES_STATUS_TONES[String(meeting.minutes_status)]?.label ??
                String(meeting.minutes_status)}
            </span>
            <Button size="sm" variant="outline" onClick={handlePrintTemplate04}>
              <Printer className="h-4 w-4" />
              Cetak PDF (04)
            </Button>
            <Link
              href="/hc/meetings"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-secondary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Semua Rapat
            </Link>
          </div>
        }
      />

      <div className="flex flex-col gap-5 p-6 xl:px-8">
        <div
          role="tablist"
          aria-label="Bagian Meeting & Action"
          className="inline-flex flex-wrap gap-1 self-start rounded-lg border border-border bg-card p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "summary"}
            onClick={() => setTab("summary")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              tab === "summary"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            A. Ringkasan &amp; Notulen
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "exceptions"}
            onClick={() => setTab("exceptions")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              tab === "exceptions"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            B. Exception Review ({data.exceptionReviews.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "actions"}
            onClick={() => setTab("actions")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              tab === "actions"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ListChecks className="h-3.5 w-3.5" />
            C. Action Tracker ({data.linkedActions.length})
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className={cn(
              "rounded-md border px-3 py-2 text-sm",
              notice.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            )}
          >
            {notice.text}
          </div>
        )}

        {tab === "summary" && (
          <div className="space-y-6">
          <section className="grid gap-4 rounded-xl border border-border bg-card p-6 sm:grid-cols-2">
            <div>
              <p className="text-xs font-medium text-muted-foreground">Tipe Rapat</p>
              <p className="mt-0.5 text-sm font-semibold text-foreground">
                {MEETING_TYPE_TONES[String(meeting.meeting_type)]?.label ?? "-"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Periode / Waktu</p>
              <p className="mt-0.5 text-sm font-semibold text-foreground">
                {String(meeting.month_period ?? "-")} ·{" "}
                {formatDateId(String(meeting.meeting_date))}
                {meeting.start_time ? ` (${meeting.start_time}–${meeting.end_time ?? ""})` : ""}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Meeting Leader</p>
              <p className="mt-0.5 text-sm text-foreground">
                {String(meeting.leader_name ?? "-")}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground">Notulis / Organizer</p>
              <p className="mt-0.5 text-sm text-foreground">
                {String(meeting.notetaker_name ?? meeting.organizer_name ?? "-")}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-muted-foreground">Peserta Rapat</p>
              <p className="mt-0.5 text-sm text-foreground">
                {String(meeting.participant_names ?? "-")}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-muted-foreground">Tujuan &amp; Agenda</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                {[meeting.objective, meeting.agenda].filter(Boolean).join("\n\n") || "-"}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-muted-foreground">Notulen &amp; Ringkasan</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                {[meeting.summary, meeting.minutes].filter(Boolean).join("\n\n") || "-"}
              </p>
            </div>
            <div className="sm:col-span-2">
              <p className="text-xs font-medium text-muted-foreground">Keputusan Rapat</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                {String(meeting.decisions ?? "-")}
              </p>
            </div>
            {(meeting.escalation_issues || meeting.leader_notes) && (
              <div className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50/60 p-4 text-xs space-y-1.5">
                {meeting.escalation_issues && (
                  <p>
                    <strong>Isu Eskalasi ({String(meeting.escalation_recipient ?? "-")}):</strong>{" "}
                    {String(meeting.escalation_issues)}
                  </p>
                )}
                {meeting.leader_notes && (
                  <p>
                    <strong>Catatan Leader:</strong> {String(meeting.leader_notes)}
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-foreground">
                  Lampiran Media &amp; Dokumen Rapat
                </h3>
                <p className="text-xs text-muted-foreground">
                  Unggah materi presentasi, daftar hadir, atau dokumentasi rapat (maks 15 MB, bucket privat).
                </p>
              </div>
              {canWrite && (
                <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-secondary">
                  {uploadingMedia ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  Unggah Lampiran
                  <input
                    type="file"
                    className="hidden"
                    accept={HC_DOCUMENT_ACCEPT_ATTR}
                    disabled={uploadingMedia}
                    onChange={(e) => {
                      void handleUploadMedia(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>

            {mediaFiles.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Belum ada lampiran media untuk rapat ini.
              </p>
            ) : (
              <ul className="divide-y divide-border rounded-lg border border-border">
                {mediaFiles.map((f) => (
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
                        href={`/api/hc/meetings/${meetingId}/media?fileId=${f.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Lihat file"
                        className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                      <a
                        href={`/api/hc/meetings/${meetingId}/media?fileId=${f.id}&mode=download`}
                        title="Unduh file"
                        className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary"
                      >
                        <Download className="h-4 w-4" />
                      </a>
                      {canWrite && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => void handleDeleteMedia(f.id)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          </div>
        )}

        {tab === "exceptions" && (
          <section className="rounded-xl border border-border bg-card p-5">
            <HcResourceWorkspace
              embedded
              title="B. Exception Review & Keputusan"
              subtitle="Bahas exception KPI lintas departemen, catat keputusan, lalu klik Buat Action untuk langsung mendaftarkannya ke Action Tracker."
              entityLabel="Review Exception"
              rows={data.exceptionReviews}
              columns={reviewColumns}
              fields={reviewFields}
              canWrite={canWrite}
              rowActions={(row) =>
                canWrite ? (
                  row.linked_action_id ? (
                    <span className="inline-flex h-8 items-center gap-1 px-2 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Action dibuat
                    </span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isCreatingAction}
                      className="h-8 px-2 text-xs text-primary hover:bg-secondary"
                      onClick={() => handleCreateAction(row.id)}
                    >
                      {isCreatingAction ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <PlusCircle className="h-3.5 w-3.5" />
                      )}
                      Buat Action
                    </Button>
                  )
                ) : null
              }
              onSave={(values, id) =>
                saveMeetingExceptionReviewAction(
                  { ...values, meeting_id: meetingId },
                  id
                )
              }
              onDelete={(id) => deleteMeetingExceptionReviewAction(id, meetingId)}
            />
          </section>
        )}

        {tab === "actions" && (
          <section className="space-y-4 rounded-xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-foreground">
                  C. Action Tracker dari Rapat Ini
                </h2>
                <p className="text-xs text-muted-foreground">
                  Daftar tindak lanjut yang terhubung ke rapat ini. Pengelolaan progres, bukti, dan verifikasi dilakukan di modul Action Items.
                </p>
              </div>
              <Link
                href="/hc/action-items"
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-secondary"
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Buka Action Items
              </Link>
            </div>

            <div className="overflow-x-auto rounded-lg border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ID Tracker</TableHead>
                    <TableHead className="min-w-[220px]">Action Item</TableHead>
                    <TableHead>Departemen</TableHead>
                    <TableHead>PIC</TableHead>
                    <TableHead>Tenggat</TableHead>
                    <TableHead>Progres</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.linkedActions.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={7}
                        className="py-8 text-center text-xs text-muted-foreground"
                      >
                        Belum ada action item yang ditautkan ke rapat ini. Buat dari Bagian B (Exception Review).
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.linkedActions.map((a) => {
                      const tone = ACTION_STATUS_TONES[String(a.status)];
                      return (
                        <TableRow key={a.id}>
                          <TableCell className="font-mono text-xs">
                            {String(a.tracker_id ?? "-")}
                          </TableCell>
                          <TableCell className="font-medium">
                            {String(a.title)}
                          </TableCell>
                          <TableCell>{String(a.department_name)}</TableCell>
                          <TableCell>{String(a.assignee_name)}</TableCell>
                          <TableCell>
                            {a.due_date ? formatDateId(String(a.due_date)) : "-"}
                          </TableCell>
                          <TableCell>{String(a.progress_pct ?? 0)}%</TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                "inline-flex rounded-full border px-2 py-0.5 text-xs font-medium",
                                tone?.className ?? TONE_GRAY
                              )}
                            >
                              {tone?.label ?? String(a.status)}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
