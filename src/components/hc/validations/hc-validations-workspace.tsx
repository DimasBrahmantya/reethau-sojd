"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  History,
  ListChecks,
  Loader2,
  RotateCcw,
  Search,
  User,
  Wallet,
  X,
} from "lucide-react";
import { validateActivityUpdateAction } from "@/actions/hc-activities";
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
  calculateBudgetVariance,
  VALIDATION_STATUS_CLASSES,
  VALIDATION_STATUS_LABELS,
} from "@/lib/hc/activity-rules";
import {
  formatIdr,
  KPI_FREQUENCY_LABELS,
  MONTH_FULL_LABELS_ID,
} from "@/lib/hc/planning-rules";
import type {
  HcEvidenceItem,
  HcValidationQueueItem,
  HcValidationsWorkspaceData,
} from "@/lib/queries/hc-activities";
import { cn } from "@/lib/utils/cn";
import { formatDateId, formatDateTimeId } from "@/lib/utils/format";

interface HcValidationsWorkspaceProps {
  data: HcValidationsWorkspaceData;
}

type ValidationTab = "pending" | "history";

export function HcValidationsWorkspace({ data }: HcValidationsWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const {
    planningYears,
    activeYear,
    workstreams,
    programs,
    hcMembers,
    pendingUpdates,
    processedUpdates,
  } = data;

  const [activeTab, setActiveTab] = useState<ValidationTab>("pending");
  const [workstreamFilter, setWorkstreamFilter] = useState<string>("all");
  const [programFilter, setProgramFilter] = useState<string>("all");
  const [picFilter, setPicFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [decisionTarget, setDecisionTarget] = useState<{
    item: HcValidationQueueItem;
    decision: "approved" | "returned";
  } | null>(null);
  const [decisionNote, setDecisionNote] = useState<string>("");
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);
  const [kpiUpdateMonth, setKpiUpdateMonth] = useState<number>(
    new Date().getMonth() + 1
  );
  const [kpiActualInputs, setKpiActualInputs] = useState<
    Record<string, { enabled: boolean; value: string }>
  >({});

  const [previewEvidence, setPreviewEvidence] = useState<HcEvidenceItem | null>(
    null
  );

  const approvedCount = useMemo(
    () =>
      processedUpdates.filter((u) => u.update.validation_status === "approved")
        .length,
    [processedUpdates]
  );

  const returnedCount = useMemo(
    () =>
      processedUpdates.filter((u) => u.update.validation_status === "returned")
        .length,
    [processedUpdates]
  );

  const filteredProgramOptions = useMemo(() => {
    if (workstreamFilter === "all") return programs;
    return programs.filter((p) => p.workstreamId === workstreamFilter);
  }, [programs, workstreamFilter]);

  const displayedItems = useMemo(() => {
    const source = activeTab === "pending" ? pendingUpdates : processedUpdates;
    const q = searchQuery.trim().toLowerCase();
    return source.filter((item) => {
      if (
        workstreamFilter !== "all" &&
        item.program.workstreamId !== workstreamFilter
      ) {
        return false;
      }
      if (programFilter !== "all" && item.program.id !== programFilter) {
        return false;
      }
      if (picFilter !== "all" && item.update.submitted_by !== picFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          item.activity.title,
          item.program.title,
          item.program.code ?? "",
          item.program.workstreamName,
          item.submittedByName,
          item.update.progress_note,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeTab,
    pendingUpdates,
    processedUpdates,
    workstreamFilter,
    programFilter,
    picFilter,
    searchQuery,
  ]);

  function handleYearChange(yearId: string) {
    startTransition(() => {
      router.push(`/hc/validations?yearId=${encodeURIComponent(yearId)}`);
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

  function openDecisionDialog(
    item: HcValidationQueueItem,
    decision: "approved" | "returned"
  ) {
    setDecisionTarget({ item, decision });
    setDecisionNote("");
    setDecisionError(null);
    const dueMonth = Number.parseInt(item.activity.due_date.slice(5, 7), 10);
    setKpiUpdateMonth(
      Number.isInteger(dueMonth) && dueMonth >= 1 && dueMonth <= 12
        ? dueMonth
        : new Date().getMonth() + 1
    );
    const initialKpiInputs: Record<string, { enabled: boolean; value: string }> =
      {};
    for (const kpi of item.programKpis) {
      initialKpiInputs[kpi.id] = {
        enabled: false,
        value: String(kpi.actual_value),
      };
    }
    setKpiActualInputs(initialKpiInputs);
  }

  function closeDecisionDialog() {
    if (isSubmittingDecision) return;
    setDecisionTarget(null);
    setDecisionNote("");
    setDecisionError(null);
  }

  async function handleConfirmDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!decisionTarget) return;

    if (
      decisionTarget.decision === "returned" &&
      decisionNote.trim().length < 3
    ) {
      setDecisionError(
        "Catatan koreksi wajib diisi (minimal 3 karakter) saat mengembalikan progres ke PIC."
      );
      return;
    }

    setDecisionError(null);
    setIsSubmittingDecision(true);

    try {
      const kpiUpdates =
        decisionTarget.decision === "approved"
          ? Object.entries(kpiActualInputs)
              .filter(([, cfg]) => cfg.enabled)
              .map(([kpiId, cfg]) => ({
                kpiId,
                month: kpiUpdateMonth,
                actualValue: Number(cfg.value) || 0,
              }))
          : [];

      const res = await validateActivityUpdateAction({
        updateId: decisionTarget.item.update.id,
        decision: decisionTarget.decision,
        validationNote: decisionNote.trim() || null,
        planningYearId: activeYear?.id,
        kpiUpdates: kpiUpdates.length > 0 ? kpiUpdates : undefined,
      });

      if (!res.success) {
        setDecisionError(
          res.error ?? "Gagal memproses validasi progres aktivitas."
        );
        return;
      }

      setFeedback({
        type: "success",
        text:
          res.message ??
          (decisionTarget.decision === "approved"
            ? "Update progres disetujui."
            : "Update progres dikembalikan ke PIC untuk koreksi."),
      });
      setDecisionTarget(null);
      setDecisionNote("");
      router.refresh();
    } catch {
      setDecisionError("Terjadi kesalahan jaringan saat memproses validasi.");
    } finally {
      setIsSubmittingDecision(false);
    }
  }
  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Validasi Progres Aktivitas"
        subtitle="Tinjau kiriman progres, realisasi anggaran, dan bukti kerja PIC sebelum memperbarui capaian program secara atomik."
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
            <Link
              href={
                activeYear
                  ? `/hc/activities?yearId=${activeYear.id}`
                  : "/hc/activities"
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
            >
              <ListChecks className="h-3.5 w-3.5 text-primary" />
              Daftar Aktivitas
            </Link>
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
            <ClipboardCheck className="mx-auto h-10 w-10 text-muted-foreground" />
            <h2 className="mt-3 font-display text-base font-bold text-foreground">
              Belum Ada Tahun Perencanaan HC
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Antrean validasi akan muncul setelah aktivitas mulai dilaporkan
              oleh PIC.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Antrean Menunggu Validasi
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-amber-700">
                  {pendingUpdates.length}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Disetujui (Valid)
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-primary">
                  {approvedCount}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs font-medium text-muted-foreground">
                  Dikembalikan untuk Koreksi
                </p>
                <p className="mt-1 font-display text-2xl font-bold text-danger-title">
                  {returnedCount}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-lg border border-border bg-card p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab("pending")}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    activeTab === "pending"
                      ? "bg-primary text-white"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Antrean Menunggu
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                      activeTab === "pending"
                        ? "bg-white/20 text-white"
                        : "bg-amber-100 text-amber-800"
                    )}
                  >
                    {pendingUpdates.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-2 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
                    activeTab === "history"
                      ? "bg-primary text-white"
                      : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  <History className="h-3.5 w-3.5" />
                  Riwayat Validasi
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                      activeTab === "history"
                        ? "bg-white/20 text-white"
                        : "bg-secondary text-foreground"
                    )}
                  >
                    {processedUpdates.length}
                  </span>
                </button>
              </div>
            </div>

            <section className="rounded-xl border border-border bg-card p-4">
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari aktivitas, program, PIC..."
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

                <select
                  aria-label="Filter PIC Pengirim"
                  value={picFilter}
                  onChange={(e) => setPicFilter(e.target.value)}
                  className="h-9 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="all">Semua PIC Pengirim</option>
                  {hcMembers.map((m) => (
                    <option key={m.profileId} value={m.profileId}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </section>
            {displayedItems.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
                <ClipboardCheck className="mx-auto h-9 w-9 text-muted-foreground" />
                <p className="mt-2 font-display text-sm font-bold text-foreground">
                  {activeTab === "pending"
                    ? "Tidak ada antrean validasi yang menunggu"
                    : "Belum ada riwayat validasi"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeTab === "pending"
                    ? "Semua kiriman progres PIC pada tahun perencanaan ini telah diproses."
                    : "Riwayat persetujuan dan pengembalian koreksi akan tampil di sini."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {displayedItems.map((item) => {
                  const budgetVar = calculateBudgetVariance(
                    item.activity.budget_plan,
                    item.update.reported_budget_actual
                  );
                  const progressDelta =
                    Math.round(
                      (item.update.reported_progress_pct -
                        item.activity.progress_pct) *
                        100
                    ) / 100;

                  return (
                    <article
                      key={item.update.id}
                      className="rounded-xl border border-border bg-card p-5 space-y-4"
                    >
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                VALIDATION_STATUS_CLASSES[
                                  item.update.validation_status
                                ]
                              )}
                            >
                              {
                                VALIDATION_STATUS_LABELS[
                                  item.update.validation_status
                                ]
                              }
                            </span>
                            <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                              {item.program.workstreamCode
                                ? `${item.program.workstreamCode} · `
                                : ""}
                              {item.program.workstreamName}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {item.program.code
                                ? `[${item.program.code}] `
                                : ""}
                              {item.program.title}
                            </span>
                          </div>

                          <h3 className="font-display text-base font-bold text-foreground">
                            {item.activity.title}
                          </h3>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3.5 w-3.5" />
                              Pengirim:{" "}
                              <strong className="font-medium text-foreground">
                                {item.submittedByName}
                              </strong>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              Dikirim: {formatDateTimeId(item.update.created_at)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              Deadline: {formatDateId(item.activity.due_date)}
                            </span>
                          </div>
                        </div>

                        {item.update.validation_status === "pending" && (
                          <div className="flex shrink-0 flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              onClick={() =>
                                openDecisionDialog(item, "approved")
                              }
                              className="gap-1.5"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Valid (Setujui)
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                openDecisionDialog(item, "returned")
                              }
                              className="gap-1.5 border-danger-border text-danger-title hover:bg-danger-soft"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              Return for Correction
                            </Button>
                          </div>
                        )}
                      </div>

                      <div className="grid gap-3 md:grid-cols-2">
                        <div className="rounded-lg border border-border bg-secondary/30 p-3.5">
                          <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                            Perubahan Progres Aktivitas (Bobot{" "}
                            {item.activity.weight})
                          </p>
                          <div className="mt-2 flex items-center gap-2 font-display text-lg font-bold">
                            <span className="text-muted-foreground">
                              {item.activity.progress_pct}%
                            </span>
                            <ArrowRight className="h-4 w-4 text-muted-foreground" />
                            <span className="text-primary">
                              {item.update.reported_progress_pct}%
                            </span>
                            {progressDelta !== 0 && (
                              <span
                                className={cn(
                                  "rounded px-1.5 py-0.5 font-sans text-[11px] font-semibold",
                                  progressDelta > 0
                                    ? "bg-brand-soft text-brand-text"
                                    : "bg-amber-100 text-amber-800"
                                )}
                              >
                                {progressDelta > 0 ? "+" : ""}
                                {progressDelta}%
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Progres Program saat ini:{" "}
                            <strong className="text-foreground">
                              {item.program.progress_pct}%
                            </strong>
                          </p>
                        </div>

                        <div className="rounded-lg border border-border bg-secondary/30 p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                              Realisasi Anggaran Aktivitas
                            </p>
                            {budgetVar.isOverBudget && (
                              <span className="rounded bg-danger-soft px-1.5 py-0.5 text-[10px] font-semibold text-danger-title">
                                Over Budget (+{formatIdr(budgetVar.diff)})
                              </span>
                            )}
                          </div>
                          <div className="mt-2 flex flex-wrap items-baseline gap-2">
                            <span className="inline-flex items-center gap-1 font-display text-lg font-bold text-foreground">
                              <Wallet className="h-4 w-4 text-primary" />
                              {formatIdr(item.update.reported_budget_actual)}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              dari rencana {formatIdr(item.activity.budget_plan)}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            Realisasi sebelumnya:{" "}
                            {formatIdr(item.activity.budget_actual)} · Serapan:{" "}
                            <strong className="text-foreground">
                              {budgetVar.utilizationPct}%
                            </strong>
                          </p>
                        </div>
                      </div>

                      <div className="rounded-lg border border-border bg-background p-3.5 text-xs">
                        <p className="font-semibold text-foreground">
                          Catatan Pelaksanaan PIC:
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                          {item.update.progress_note}
                        </p>
                      </div>

                      {item.update.validation_status !== "pending" && (
                        <div
                          className={cn(
                            "rounded-lg border p-3.5 text-xs",
                            item.update.validation_status === "returned"
                              ? "border-danger-border bg-danger-soft text-danger-title"
                              : "border-brand-muted bg-brand-soft text-brand-text"
                          )}
                        >
                          <p className="font-semibold">
                            {item.update.validation_status === "returned"
                              ? "Catatan Koreksi"
                              : "Catatan Validasi"}{" "}
                            ({item.validatedByName ?? "Validator"} ·{" "}
                            {formatDateTimeId(item.update.validated_at)}):
                          </p>
                          <p className="mt-1 whitespace-pre-wrap">
                            {item.update.validation_note ||
                              "Disetujui tanpa catatan tambahan."}
                          </p>
                        </div>
                      )}

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-foreground">
                          Bukti Kerja Dilampirkan ({item.evidences.length}):
                        </p>
                        <HcEvidenceList
                          evidences={item.evidences}
                          onPreview={(ev) => setPreviewEvidence(ev)}
                        />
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
        open={Boolean(decisionTarget)}
        onOpenChange={(open) => !open && closeDecisionDialog()}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {decisionTarget?.decision === "approved"
                ? "Setujui Progres Aktivitas (Valid)"
                : "Return for Correction"}
            </DialogTitle>
            {decisionTarget && (
              <DialogDescription>
                {decisionTarget.item.activity.title} —{" "}
                {decisionTarget.item.program.title}
              </DialogDescription>
            )}
          </DialogHeader>

          {decisionTarget && (
            <form onSubmit={handleConfirmDecision} className="space-y-4">
              {decisionTarget.decision === "approved" ? (
                <div className="space-y-3">
                  <div className="rounded-lg border border-brand-muted bg-brand-soft p-3 text-xs text-brand-text">
                    Menyetujui kiriman ini akan memperbarui status aktivitas
                    menjadi{" "}
                    <strong>
                      {decisionTarget.item.update.reported_progress_pct >= 100
                        ? "Selesai (100%)"
                        : `Berjalan (${decisionTarget.item.update.reported_progress_pct}%)`}
                    </strong>{" "}
                    serta menghitung ulang progres program dan total realisasi
                    anggaran program secara atomik.
                  </div>

                  {decisionTarget.item.programKpis.length > 0 && (
                    <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-foreground">
                          Update Realisasi KPI Program (Opsional)
                        </p>
                        <select
                          aria-label="Bulan Realisasi KPI"
                          value={kpiUpdateMonth}
                          onChange={(e) =>
                            setKpiUpdateMonth(Number(e.target.value))
                          }
                          className="h-7 rounded border border-input bg-background px-2 text-xs"
                        >
                          {MONTH_FULL_LABELS_ID.map((mLabel, idx) => (
                            <option key={mLabel} value={idx + 1}>
                              {mLabel}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        Centang KPI yang realisasinya ikut berubah dari aktivitas
                        ini agar langsung tersinkronisasi ke Monthly Review &
                        Dashboard HC.
                      </p>
                      <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                        {decisionTarget.item.programKpis.map((kpi) => {
                          const state = kpiActualInputs[kpi.id] ?? {
                            enabled: false,
                            value: String(kpi.actual_value),
                          };
                          return (
                            <div
                              key={kpi.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-2 text-xs"
                            >
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={state.enabled}
                                  onChange={(e) =>
                                    setKpiActualInputs((prev) => ({
                                      ...prev,
                                      [kpi.id]: {
                                        ...state,
                                        enabled: e.target.checked,
                                      },
                                    }))
                                  }
                                  className="h-3.5 w-3.5 accent-primary"
                                />
                                <span>
                                  <span className="font-medium text-foreground">
                                    {kpi.name}
                                  </span>{" "}
                                  <span className="text-[11px] text-muted-foreground">
                                    ({KPI_FREQUENCY_LABELS[kpi.tracking_frequency]}{" "}
                                    · Target {kpi.target_value} {kpi.unit})
                                  </span>
                                </span>
                              </label>
                              {state.enabled && (
                                <div className="flex items-center gap-1.5">
                                  <Input
                                    type="number"
                                    step="any"
                                    min={0}
                                    value={state.value}
                                    onChange={(e) =>
                                      setKpiActualInputs((prev) => ({
                                        ...prev,
                                        [kpi.id]: {
                                          ...state,
                                          value: e.target.value,
                                        },
                                      }))
                                    }
                                    className="h-7 w-24 text-xs"
                                  />
                                  <span className="text-[11px] text-muted-foreground">
                                    {kpi.unit}
                                  </span>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-lg border border-danger-border bg-danger-soft p-3 text-xs text-danger-title">
                  Status aktivitas akan dikembalikan ke{" "}
                  <strong>Perlu Koreksi (needs_correction)</strong> agar PIC
                  dapat memperbaiki progres, realisasi budget, atau bukti kerja.
                </div>
              )}

              {decisionError && (
                <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                  {decisionError}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="hc-validation-note">
                  {decisionTarget.decision === "returned"
                    ? "Catatan Koreksi (Wajib diisi) *"
                    : "Catatan Validasi (Opsional)"}
                </Label>
                <Textarea
                  id="hc-validation-note"
                  rows={4}
                  required={decisionTarget.decision === "returned"}
                  minLength={decisionTarget.decision === "returned" ? 3 : 0}
                  placeholder={
                    decisionTarget.decision === "returned"
                      ? "Jelaskan bagian progres, angka budget, atau bukti kerja yang perlu diperbaiki PIC..."
                      : "Tambahkan catatan persetujuan jika diperlukan..."
                  }
                  value={decisionNote}
                  onChange={(e) => setDecisionNote(e.target.value)}
                />
              </div>

              <DialogFooter className="gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeDecisionDialog}
                  disabled={isSubmittingDecision}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmittingDecision}
                  variant={
                    decisionTarget.decision === "returned"
                      ? "destructive"
                      : "default"
                  }
                  className="gap-1.5"
                >
                  {isSubmittingDecision ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Memproses...
                    </>
                  ) : decisionTarget.decision === "approved" ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Konfirmasi Valid (Setujui)
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-4 w-4" />
                      Kembalikan ke PIC
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <HcEvidencePreviewDialog
        evidence={previewEvidence}
        onClose={() => setPreviewEvidence(null)}
      />
    </div>
  );
}
