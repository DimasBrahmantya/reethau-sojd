"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  FileText,
  History,
  Image as ImageIcon,
  ListChecks,
  Loader2,
  Paperclip,
  Search,
  Send,
  Trash2,
  Upload,
  User,
  Wallet,
  X,
} from "lucide-react";
import { submitActivityProgressAction } from "@/actions/hc-activities";
import {
  HcEvidenceList,
  HcEvidencePreviewDialog,
} from "@/components/hc/activities/hc-evidence-preview-dialog";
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
import { Textarea } from "@/components/ui/textarea";
import {
  ACTIVITY_STATUS_CLASSES,
  ACTIVITY_STATUS_LABELS,
  calculateBudgetVariance,
  canSubmitActivityProgress,
  VALIDATION_STATUS_CLASSES,
  VALIDATION_STATUS_LABELS,
} from "@/lib/hc/activity-rules";
import {
  formatFileSize,
  getEvidenceKind,
  HC_EVIDENCE_ACCEPT_ATTR,
  HC_EVIDENCE_MAX_FILES_PER_UPLOAD,
  validateEvidenceFileMeta,
} from "@/lib/hc/evidence-rules";
import { formatIdr } from "@/lib/hc/planning-rules";
import type {
  HcActivitiesWorkspaceData,
  HcActivityExecutionItem,
  HcEvidenceItem,
} from "@/lib/queries/hc-activities";
import { cn } from "@/lib/utils/cn";
import { formatDateId, formatDateTimeId } from "@/lib/utils/format";
import type { HcActivityStatus } from "@/types/database";

interface HcActivitiesWorkspaceProps {
  data: HcActivitiesWorkspaceData;
  currentUserId: string;
  currentUserName: string;
  defaultTab: "mine" | "all";
  isValidator: boolean;
}

const ALL_STATUS_OPTIONS: HcActivityStatus[] = [
  "not_started",
  "in_progress",
  "submitted_for_validation",
  "needs_correction",
  "completed",
];

export function HcActivitiesWorkspace({
  data,
  currentUserId,
  currentUserName,
  defaultTab,
  isValidator,
}: HcActivitiesWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const {
    planningYears,
    activeYear,
    workstreams,
    programs,
    hcMembers,
    activities,
  } = data;

  const [activeTab, setActiveTab] = useState<"mine" | "all">(defaultTab);
  const [workstreamFilter, setWorkstreamFilter] = useState<string>("all");
  const [programFilter, setProgramFilter] = useState<string>("all");
  const [picFilter, setPicFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [updatingActivity, setUpdatingActivity] =
    useState<HcActivityExecutionItem | null>(null);
  const [progressPctInput, setProgressPctInput] = useState<string>("0");
  const [budgetActualInput, setBudgetActualInput] = useState<string>("0");
  const [progressNoteInput, setProgressNoteInput] = useState<string>("");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [historyActivity, setHistoryActivity] =
    useState<HcActivityExecutionItem | null>(null);
  const [previewEvidence, setPreviewEvidence] = useState<HcEvidenceItem | null>(
    null
  );

  const myActivitiesCount = useMemo(
    () => activities.filter((a) => a.pic_profile_id === currentUserId).length,
    [activities, currentUserId]
  );

  const summary = useMemo(() => {
    const scope =
      activeTab === "mine"
        ? activities.filter((a) => a.pic_profile_id === currentUserId)
        : activities;
    return {
      total: scope.length,
      pendingValidation: scope.filter(
        (a) => a.status === "submitted_for_validation"
      ).length,
      needsCorrection: scope.filter((a) => a.status === "needs_correction")
        .length,
      completed: scope.filter((a) => a.status === "completed").length,
    };
  }, [activities, activeTab, currentUserId]);

  const filteredProgramOptions = useMemo(() => {
    if (workstreamFilter === "all") return programs;
    return programs.filter((p) => p.workstreamId === workstreamFilter);
  }, [programs, workstreamFilter]);

  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activities.filter((act) => {
      if (activeTab === "mine" && act.pic_profile_id !== currentUserId) {
        return false;
      }
      if (workstreamFilter !== "all" && act.workstreamId !== workstreamFilter) {
        return false;
      }
      if (programFilter !== "all" && act.program_id !== programFilter) {
        return false;
      }
      if (
        activeTab === "all" &&
        picFilter !== "all" &&
        act.pic_profile_id !== picFilter
      ) {
        return false;
      }
      if (statusFilter !== "all" && act.status !== statusFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          act.title,
          act.description ?? "",
          act.programTitle,
          act.programCode ?? "",
          act.workstreamName,
          act.picName ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    activities,
    activeTab,
    currentUserId,
    workstreamFilter,
    programFilter,
    picFilter,
    statusFilter,
    searchQuery,
  ]);

  function handleYearChange(yearId: string) {
    startTransition(() => {
      router.push(`/hc/activities?yearId=${encodeURIComponent(yearId)}`);
    });
  }

  function handleWorkstreamChange(nextWs: string) {
    setWorkstreamFilter(nextWs);
    if (
      programFilter !== "all" &&
      nextWs !== "all" &&
      !programs.some(
        (p) => p.id === programFilter && p.workstreamId === nextWs
      )
    ) {
      setProgramFilter("all");
    }
  }

  function resetFilters() {
    setWorkstreamFilter("all");
    setProgramFilter("all");
    setPicFilter("all");
    setStatusFilter("all");
    setSearchQuery("");
  }

  function openUpdateDialog(act: HcActivityExecutionItem) {
    setUpdatingActivity(act);
    setProgressPctInput(String(act.progress_pct));
    setBudgetActualInput(String(act.budget_actual));
    setProgressNoteInput("");
    setSelectedFiles([]);
    setFileError(null);
    setSubmitError(null);
  }

  function closeUpdateDialog() {
    if (isSubmitting) return;
    setUpdatingActivity(null);
    setSelectedFiles([]);
    setFileError(null);
    setSubmitError(null);
  }

  function handleFileSelection(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setFileError(null);

    const incoming = Array.from(fileList);
    if (selectedFiles.length + incoming.length > HC_EVIDENCE_MAX_FILES_PER_UPLOAD) {
      setFileError(
        `Maksimal ${HC_EVIDENCE_MAX_FILES_PER_UPLOAD} file dalam satu kali pengiriman.`
      );
      return;
    }

    const validIncoming: File[] = [];
    for (const file of incoming) {
      const check = validateEvidenceFileMeta({
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
      });
      if (!check.valid) {
        setFileError(check.error);
        return;
      }
      validIncoming.push(file);
    }

    setSelectedFiles((prev) => [...prev, ...validIncoming]);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function removeSelectedFile(index: number) {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
    setFileError(null);
  }

  async function handleSubmitProgress(e: React.FormEvent) {
    e.preventDefault();
    if (!updatingActivity) return;

    setSubmitError(null);
    setFileError(null);
    setIsSubmitting(true);

    try {
      const pct = Number(progressPctInput);
      const budget = Number(budgetActualInput);

      const res = await submitActivityProgressAction({
        activityId: updatingActivity.id,
        reportedProgressPct: pct,
        reportedBudgetActual: budget,
        progressNote: progressNoteInput,
      });

      if (!res.success) {
        setSubmitError(
          res.error ?? "Gagal mengirim update progres aktivitas."
        );
        return;
      }

      if (!res.data) {
        setSubmitError("Gagal mengirim update progres aktivitas.");
        return;
      }

      if (selectedFiles.length > 0) {
        const fd = new FormData();
        fd.append("activityId", updatingActivity.id);
        fd.append("activityUpdateId", res.data.id);
        for (const file of selectedFiles) {
          fd.append("files", file);
        }

        const uploadRes = await fetch("/api/hc/evidences", {
          method: "POST",
          body: fd,
        });
        const uploadBody = await uploadRes.json().catch(() => ({}));

        if (!uploadRes.ok) {
          setFeedback({
            type: "error",
            text: `Progres tercatat, namun upload bukti gagal: ${
              uploadBody.error ?? "Terjadi kesalahan upload."
            }`,
          });
          setUpdatingActivity(null);
          router.refresh();
          return;
        }
      }

      setFeedback({
        type: "success",
        text:
          selectedFiles.length > 0
            ? `Progres aktivitas & ${selectedFiles.length} file bukti berhasil dikirim untuk validasi.`
            : "Progres aktivitas berhasil dikirim untuk validasi Supervisor / HC Head.",
      });
      setUpdatingActivity(null);
      router.refresh();
    } catch {
      setSubmitError("Terjadi kesalahan jaringan saat mengirim progres.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const hasActiveFilters =
    workstreamFilter !== "all" ||
    programFilter !== "all" ||
    (activeTab === "all" && picFilter !== "all") ||
    statusFilter !== "all" ||
    searchQuery.trim().length > 0;
  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Pelaksanaan Aktivitas & Bukti Kerja"
        subtitle="Pantau progres aktivitas HC, laporkan realisasi anggaran, dan unggah bukti kerja untuk validasi."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {planningYears.length > 0 && activeYear && (
              <select
                aria-label="Pilih Tahun Perencanaan"
                value={activeYear.id}
                disabled={isPending}
                onChange={(e) => handleYearChange(e.target.value)}
                className="h-9 rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
              >
                {planningYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    Tahun {y.year} — {y.title}
                  </option>
                ))}
              </select>
            )}
            {isValidator && (
              <Link
                href={
                  activeYear
                    ? `/hc/validations?yearId=${activeYear.id}`
                    : "/hc/validations"
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
              >
                <ClipboardCheck className="h-3.5 w-3.5 text-primary" />
                Antrean Validasi
              </Link>
            )}
          </div>
        }
      />

      <div className="mx-auto w-full max-w-[1220px] space-y-5 px-6 py-6 xl:px-8">
        {feedback && (
          <div
            role="status"
            className={cn(
              "flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm",
              feedback.type === "success"
                ? "border-brand-muted bg-brand-soft text-brand-text"
                : "border-danger-border bg-danger-soft text-danger-title"
            )}
          >
            <div className="flex items-center gap-2">
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="cursor-pointer rounded p-1 hover:bg-black/5"
              aria-label="Tutup notifikasi"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {!activeYear ? (
          <div className="rounded-xl border border-border bg-card p-10 text-center">
            <ListChecks className="mx-auto h-10 w-10 text-muted-foreground" />
            <h2 className="mt-3 font-display text-base font-bold text-foreground">
              Belum Ada Tahun Perencanaan HC
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Buat tahun perencanaan dan rincian aktivitas terlebih dahulu di
              halaman Annual Planning.
            </p>
            <Link
              href="/hc/planning"
              className="mt-4 inline-flex h-9 items-center rounded-md bg-primary px-4 text-xs font-semibold text-white hover:bg-primary/90"
            >
              Buka Annual Planning
            </Link>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-lg border border-border bg-card p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("mine")}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    activeTab === "mine"
                      ? "bg-primary text-white"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <User className="h-3.5 w-3.5" />
                  Aktivitas Saya
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                      activeTab === "mine"
                        ? "bg-white/20 text-white"
                        : "bg-secondary text-foreground"
                    )}
                  >
                    {myActivitiesCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("all")}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    activeTab === "all"
                      ? "bg-primary text-white"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <ListChecks className="h-3.5 w-3.5" />
                  Semua Aktivitas
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                      activeTab === "all"
                        ? "bg-white/20 text-white"
                        : "bg-secondary text-foreground"
                    )}
                  >
                    {activities.length}
                  </span>
                </button>
              </div>

              <p className="text-xs text-muted-foreground">
                Login sebagai:{" "}
                <span className="font-semibold text-foreground">
                  {currentUserName}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  {activeTab === "mine" ? "Aktivitas Saya" : "Total Aktivitas"}
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-foreground">
                  {summary.total}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Menunggu Validasi
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-amber-700">
                  {summary.pendingValidation}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Perlu Koreksi
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-danger-title">
                  {summary.needsCorrection}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Selesai (Tervalidasi)
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-primary">
                  {summary.completed}
                </p>
              </div>
            </div>

            <section className="rounded-xl border border-border bg-card p-4">
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
                <div className="relative lg:col-span-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari aktivitas / program..."
                    className="h-9 pl-8 text-xs"
                  />
                </div>

                <select
                  aria-label="Filter Workstream"
                  value={workstreamFilter}
                  onChange={(e) => handleWorkstreamChange(e.target.value)}
                  className="h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="all">Semua Workstream</option>
                  {workstreams.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.code ? `[${ws.code}] ` : ""}
                      {ws.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter Program"
                  value={programFilter}
                  onChange={(e) => setProgramFilter(e.target.value)}
                  className="h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="all">Semua Program</option>
                  {filteredProgramOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code ? `[${p.code}] ` : ""}
                      {p.title}
                    </option>
                  ))}
                </select>

                {activeTab === "all" ? (
                  <select
                    aria-label="Filter PIC"
                    value={picFilter}
                    onChange={(e) => setPicFilter(e.target.value)}
                    className="h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="all">Semua PIC</option>
                    {hcMembers.map((m) => (
                      <option key={m.profileId} value={m.profileId}>
                        {m.fullName}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="flex h-9 items-center rounded-md border border-border bg-secondary/40 px-2.5 text-xs text-muted-foreground">
                    PIC: {currentUserName}
                  </div>
                )}

                <select
                  aria-label="Filter Status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="all">Semua Status</option>
                  {ALL_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {ACTIVITY_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters && (
                <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted-foreground">
                  <span>
                    Menampilkan{" "}
                    <strong className="text-foreground">
                      {filteredActivities.length}
                    </strong>{" "}
                    aktivitas
                  </span>
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="cursor-pointer font-semibold text-primary hover:underline"
                  >
                    Reset Filter
                  </button>
                </div>
              )}
            </section>
            {filteredActivities.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
                <ListChecks className="mx-auto h-9 w-9 text-muted-foreground" />
                <p className="mt-2 font-display text-sm font-bold text-foreground">
                  {activeTab === "mine"
                    ? "Belum ada aktivitas yang ditugaskan kepada Anda"
                    : "Tidak ada aktivitas yang cocok dengan filter"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeTab === "mine"
                    ? "Beralih ke tab Semua Aktivitas untuk melihat daftar aktivitas tim HC lainnya."
                    : "Coba ubah filter atau tambahkan aktivitas baru pada menu Annual Planning."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredActivities.map((act) => {
                  const submitPerm = canSubmitActivityProgress({
                    picProfileId: act.pic_profile_id,
                    status: act.status,
                    currentUserId,
                  });
                  const budgetVar = calculateBudgetVariance(
                    act.budget_plan,
                    act.budget_actual
                  );
                  const latestReturned = act.updates.find(
                    (u) => u.validation_status === "returned"
                  );

                  return (
                    <article
                      key={act.id}
                      className="rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-xs"
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                ACTIVITY_STATUS_CLASSES[act.status]
                              )}
                            >
                              {ACTIVITY_STATUS_LABELS[act.status]}
                            </span>
                            <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                              {act.workstreamCode
                                ? `${act.workstreamCode} · `
                                : ""}
                              {act.workstreamName}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {act.programCode ? `[${act.programCode}] ` : ""}
                              {act.programTitle}
                            </span>
                          </div>

                          <div>
                            <h3 className="font-display text-[15px] font-bold text-foreground">
                              {act.title}
                            </h3>
                            {act.description && (
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                {act.description}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3.5 w-3.5" />
                              PIC:{" "}
                              <strong className="font-medium text-foreground">
                                {act.picName ?? "Belum ditentukan"}
                              </strong>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              {formatDateId(act.start_date)} –{" "}
                              {formatDateId(act.due_date)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Wallet className="h-3.5 w-3.5" />
                              Budget:{" "}
                              <strong className="font-medium text-foreground">
                                {formatIdr(act.budget_actual)}
                              </strong>{" "}
                              / {formatIdr(act.budget_plan)}
                              {budgetVar.isOverBudget && (
                                <span className="ml-1 rounded bg-danger-soft px-1.5 py-0.5 text-[10px] font-semibold text-danger-title">
                                  Over Budget
                                </span>
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Paperclip className="h-3.5 w-3.5" />
                              {act.evidences.length} bukti ·{" "}
                              {act.updates.length} riwayat
                            </span>
                          </div>

                          <div className="max-w-md pt-1">
                            <div className="mb-1 flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">
                                Progres Tervalidasi (Bobot {act.weight})
                              </span>
                              <span className="font-semibold text-foreground">
                                {act.progress_pct}%
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                              <div
                                className={cn(
                                  "h-full rounded-full transition-all",
                                  act.status === "completed"
                                    ? "bg-primary"
                                    : act.status === "needs_correction"
                                      ? "bg-rose-500"
                                      : "bg-emerald-600"
                                )}
                                style={{
                                  width: `${Math.min(100, Math.max(0, act.progress_pct))}%`,
                                }}
                              />
                            </div>
                          </div>

                          {act.status === "needs_correction" && (
                            <div className="mt-2 rounded-lg border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs text-danger-title">
                              <div className="flex items-start gap-2">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                                <div>
                                  <p className="font-semibold">
                                    Catatan Koreksi dari Validator:
                                  </p>
                                  <p className="mt-0.5 whitespace-pre-wrap">
                                    {act.last_validation_note ||
                                      latestReturned?.validation_note ||
                                      "Harap perbaiki data progres atau lengkapi file bukti."}
                                  </p>
                                </div>
                              </div>
                            </div>
                          )}

                          {act.status === "submitted_for_validation" && (
                            <div className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                              <Clock className="h-3.5 w-3.5" />
                              Kiriman progres terbaru sedang menunggu validasi
                              Supervisor / HC Head.
                            </div>
                          )}
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center gap-2 lg:flex-col lg:items-end">
                          <Button
                            type="button"
                            size="sm"
                            disabled={!submitPerm.allowed}
                            title={
                              submitPerm.allowed
                                ? "Kirim update progres & bukti kerja"
                                : submitPerm.reason
                            }
                            onClick={() => openUpdateDialog(act)}
                            className="gap-1.5"
                          >
                            <Send className="h-3.5 w-3.5" />
                            {act.status === "needs_correction"
                              ? "Perbaiki & Kirim Ulang"
                              : "Update Progres"}
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setHistoryActivity(act)}
                            className="gap-1.5"
                          >
                            <History className="h-3.5 w-3.5" />
                            Riwayat &amp; Bukti ({act.updates.length})
                          </Button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
      <Dialog
        open={Boolean(updatingActivity)}
        onOpenChange={(open) => !open && closeUpdateDialog()}
      >
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Update Progres Aktivitas</DialogTitle>
            {updatingActivity && (
              <DialogDescription>
                {updatingActivity.title} — {updatingActivity.programTitle}
              </DialogDescription>
            )}
          </DialogHeader>

          {updatingActivity && (
            <form onSubmit={handleSubmitProgress} className="space-y-4">
              {updatingActivity.status === "needs_correction" &&
                updatingActivity.last_validation_note && (
                  <div className="rounded-lg border border-danger-border bg-danger-soft p-3 text-xs text-danger-title">
                    <p className="font-semibold">
                      Catatan Koreksi Sebelumnya:
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">
                      {updatingActivity.last_validation_note}
                    </p>
                  </div>
                )}

              {submitError && (
                <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                  {submitError}
                </div>
              )}

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="hc-progress-pct">
                    Persentase Progres (0–100%) *
                  </Label>
                  <span className="text-xs font-semibold text-primary">
                    Saat ini: {updatingActivity.progress_pct}%
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Number(progressPctInput) || 0}
                    onChange={(e) => setProgressPctInput(e.target.value)}
                    className="h-2 flex-1 cursor-pointer accent-primary"
                  />
                  <div className="flex items-center gap-1">
                    <Input
                      id="hc-progress-pct"
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      required
                      value={progressPctInput}
                      onChange={(e) => setProgressPctInput(e.target.value)}
                      className="w-24 text-right"
                    />
                    <span className="text-xs font-semibold text-muted-foreground">
                      %
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="hc-budget-actual">
                    Realisasi Anggaran Aktivitas (Rp) *
                  </Label>
                  <span className="text-xs text-muted-foreground">
                    Rencana: {formatIdr(updatingActivity.budget_plan)}
                  </span>
                </div>
                <Input
                  id="hc-budget-actual"
                  type="number"
                  min={0}
                  step="1000"
                  required
                  value={budgetActualInput}
                  onChange={(e) => setBudgetActualInput(e.target.value)}
                />
                {Number(budgetActualInput) > updatingActivity.budget_plan && (
                  <p className="text-[11px] font-medium text-danger-title">
                    Realisasi melebihi rencana anggaran sebesar{" "}
                    {formatIdr(
                      Number(budgetActualInput) - updatingActivity.budget_plan
                    )}
                    . Pastikan alasan dijelaskan pada catatan pelaksanaan.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="hc-progress-note">
                  Catatan Pelaksanaan *
                </Label>
                <Textarea
                  id="hc-progress-note"
                  rows={4}
                  required
                  minLength={3}
                  placeholder="Jelaskan capaian pekerjaan, kendala (jika ada), dan ringkasan bukti kerja yang dilampirkan..."
                  value={progressNoteInput}
                  onChange={(e) => setProgressNoteInput(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Unggah Bukti Kerja (Multi-File Evidence)</Label>
                <div className="rounded-lg border border-dashed border-border bg-secondary/20 p-4 text-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={HC_EVIDENCE_ACCEPT_ATTR}
                    onChange={(e) => handleFileSelection(e.target.files)}
                    className="hidden"
                    id="hc-evidence-input"
                  />
                  <label
                    htmlFor="hc-evidence-input"
                    className="flex cursor-pointer flex-col items-center gap-1.5"
                  >
                    <Upload className="h-5 w-5 text-primary" />
                    <span className="text-xs font-semibold text-foreground">
                      Klik untuk memilih file bukti
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Format: Foto (JPG, PNG, WEBP), PDF, Excel (XLSX, XLS) ·
                      Maks. 10 MB per file
                    </span>
                  </label>
                </div>

                {fileError && (
                  <p className="text-xs font-medium text-danger-title">
                    {fileError}
                  </p>
                )}

                {selectedFiles.length > 0 && (
                  <div className="space-y-1.5">
                    {selectedFiles.map((file, idx) => {
                      const kind = getEvidenceKind(file.type || file.name);
                      const Icon =
                        kind === "image"
                          ? ImageIcon
                          : kind === "pdf"
                            ? FileText
                            : FileSpreadsheet;
                      return (
                        <div
                          key={`${file.name}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <Icon className="h-4 w-4 shrink-0 text-primary" />
                            <span className="truncate font-medium text-foreground">
                              {file.name}
                            </span>
                            <span className="shrink-0 text-[11px] text-muted-foreground">
                              ({formatFileSize(file.size)})
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeSelectedFile(idx)}
                            className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-secondary hover:text-danger-title"
                            aria-label={`Hapus ${file.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <DialogFooter className="gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeUpdateDialog}
                  disabled={isSubmitting}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="gap-1.5"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Mengirim...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Kirim untuk Validasi
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(historyActivity)}
        onOpenChange={(open) => !open && setHistoryActivity(null)}
      >
        <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Riwayat Progres &amp; Bukti Kerja</DialogTitle>
            {historyActivity && (
              <DialogDescription>
                {historyActivity.title} — {historyActivity.programTitle}
              </DialogDescription>
            )}
          </DialogHeader>

          {historyActivity && (
            <div className="space-y-4">
              {historyActivity.updates.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
                  Belum ada kiriman update progres untuk aktivitas ini.
                </div>
              ) : (
                historyActivity.updates.map((upd) => (
                  <div
                    key={upd.id}
                    className="space-y-3 rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          VALIDATION_STATUS_CLASSES[upd.validation_status]
                        )}
                      >
                        {VALIDATION_STATUS_LABELS[upd.validation_status]}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        Dikirim oleh{" "}
                        <strong className="text-foreground">
                          {upd.submittedByName}
                        </strong>{" "}
                        · {formatDateTimeId(upd.created_at)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-secondary/40 p-3 text-xs">
                      <div>
                        <p className="text-muted-foreground">
                          Progres Dilaporkan
                        </p>
                        <p className="font-display text-sm font-bold text-foreground">
                          {upd.reported_progress_pct}%
                        </p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">
                          Realisasi Anggaran
                        </p>
                        <p className="font-display text-sm font-bold text-foreground">
                          {formatIdr(upd.reported_budget_actual)}
                        </p>
                      </div>
                    </div>

                    <div className="text-xs">
                      <p className="font-semibold text-foreground">
                        Catatan Pelaksanaan:
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                        {upd.progress_note}
                      </p>
                    </div>

                    {upd.validation_status !== "pending" && (
                      <div
                        className={cn(
                          "rounded-lg border p-3 text-xs",
                          upd.validation_status === "returned"
                            ? "border-danger-border bg-danger-soft text-danger-title"
                            : "border-brand-muted bg-brand-soft text-brand-text"
                        )}
                      >
                        <p className="font-semibold">
                          {upd.validation_status === "returned"
                            ? "Catatan Koreksi Validator"
                            : "Catatan Validasi"}{" "}
                          ({upd.validatedByName ?? "Validator"} ·{" "}
                          {formatDateTimeId(upd.validated_at)}):
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">
                          {upd.validation_note ||
                            "Disetujui tanpa catatan tambahan."}
                        </p>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <p className="text-xs font-semibold text-foreground">
                        File Bukti ({upd.evidences.length}):
                      </p>
                      <HcEvidenceList
                        evidences={upd.evidences}
                        onPreview={(ev) => setPreviewEvidence(ev)}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setHistoryActivity(null)}
            >
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <HcEvidencePreviewDialog
        evidence={previewEvidence}
        onClose={() => setPreviewEvidence(null)}
      />
    </div>
  );
}
