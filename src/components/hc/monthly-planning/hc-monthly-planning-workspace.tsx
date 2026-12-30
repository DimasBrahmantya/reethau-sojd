"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Link2,
  Loader2,
  LockOpen,
  Plus,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Unlink,
} from "lucide-react";
import {
  assignExistingActivityToMonthlyPlanAction,
  createMonthlyActivityAction,
  removeMonthlyPlanProgramAction,
  reopenMonthlyPlanAction,
  reviewMonthlyPlanAction,
  submitMonthlyPlanAction,
  unlinkMonthlyActivityAction,
  upsertMonthlyPlanAction,
  upsertMonthlyPlanProgramAction,
} from "@/actions/hc-monthly-planning";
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
  buildDefaultMonthlyPlanTitle,
  canReopenMonthlyPlan,
  canReviewMonthlyPlan,
  canSubmitMonthlyPlan,
  getMonthDateBounds,
  isMonthlyPlanEditable,
  MONTHLY_PLAN_STATUS_CLASSES,
  MONTHLY_PLAN_STATUS_LABELS,
} from "@/lib/hc/monthly-planning-rules";
import {
  formatIdr,
  MONTH_FULL_LABELS_ID,
  MONTH_SHORT_LABELS_ID,
} from "@/lib/hc/planning-rules";
import type {
  ApprovedAnnualProgramOption,
  HcMonthlyPlanningWorkspaceData,
  MonthlyPlanSelectedProgramItem,
} from "@/lib/queries/hc-monthly-planning";
import { cn } from "@/lib/utils/cn";
import { formatDateId } from "@/lib/utils/format";

interface HcMonthlyPlanningWorkspaceProps {
  data: HcMonthlyPlanningWorkspaceData;
  isValidator: boolean;
  isHead: boolean;
}

export function HcMonthlyPlanningWorkspace({
  data,
  isValidator,
  isHead,
}: HcMonthlyPlanningWorkspaceProps) {
  const router = useRouter();
  const [isNavPending, startNavTransition] = useTransition();

  const {
    planningYears,
    activeYear,
    selectedMonth,
    monthlyPlansInYear,
    activePlan,
    approvedAnnualPrograms,
    selectedPrograms,
    previousMonthPerformance,
    hcMembers,
  } = data;

  const monthName = MONTH_FULL_LABELS_ID[selectedMonth - 1] ?? `Bulan ${selectedMonth}`;
  const defaultTitle = activeYear
    ? buildDefaultMonthlyPlanTitle(activeYear.year, selectedMonth)
    : `HC Monthly Work Plan — ${monthName}`;
  const monthBounds = activeYear
    ? getMonthDateBounds(activeYear.year, selectedMonth)
    : { startDate: "", endDate: "" };

  const editable = activePlan
    ? isMonthlyPlanEditable(activePlan.status, isValidator)
    : isValidator;

  const [isSubmittingPlan, setIsSubmittingPlan] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Add/Edit Selected Program dialog
  const [programDialogOpen, setProgramDialogOpen] = useState(false);
  const [editingProgramId, setEditingProgramId] = useState<string>("");
  const [milestonesText, setMilestonesText] = useState("");
  const [budgetAllocation, setBudgetAllocation] = useState("0");
  const [kpiFocusNotes, setKpiFocusNotes] = useState("");
  const [isSavingProgram, setIsSavingProgram] = useState(false);

  // Create Monthly Activity dialog
  const [createActProgram, setCreateActProgram] =
    useState<MonthlyPlanSelectedProgramItem | null>(null);
  const [actTitle, setActTitle] = useState("");
  const [actDesc, setActDesc] = useState("");
  const [actPicId, setActPicId] = useState(hcMembers[0]?.profileId ?? "");
  const [actStartDate, setActStartDate] = useState(monthBounds.startDate);
  const [actDueDate, setActDueDate] = useState(monthBounds.endDate);
  const [actWeight, setActWeight] = useState("1");
  const [actBudgetPlan, setActBudgetPlan] = useState("0");
  const [isSavingAct, setIsSavingAct] = useState(false);

  // Link Existing Activity dialog
  const [linkActProgram, setLinkActProgram] =
    useState<ApprovedAnnualProgramOption | null>(null);
  const [selectedExistingActId, setSelectedExistingActId] = useState("");
  const [linkPicId, setLinkPicId] = useState(hcMembers[0]?.profileId ?? "");
  const [linkDueDate, setLinkDueDate] = useState(monthBounds.endDate);
  const [linkBudgetPlan, setLinkBudgetPlan] = useState("0");
  const [isLinkingAct, setIsLinkingAct] = useState(false);

  // HC Head Review / Reopen dialogs
  const [reviewDecision, setReviewDecision] = useState<
    "published" | "revision_required" | null
  >(null);
  const [reviewNote, setReviewNote] = useState("");
  const [isReviewing, setIsReviewing] = useState(false);

  const [reopenDialogOpen, setReopenDialogOpen] = useState(false);
  const [reopenReason, setReopenReason] = useState("");
  const [isReopening, setIsReopening] = useState(false);

  const planByMonthMap = useMemo(
    () => new Map(monthlyPlansInYear.map((mp) => [mp.month, mp])),
    [monthlyPlansInYear]
  );

  const selectedProgramIdSet = useMemo(
    () => new Set(selectedPrograms.map((p) => p.program_id)),
    [selectedPrograms]
  );

  const availableProgramsToAdd = useMemo(
    () => approvedAnnualPrograms.filter((p) => !selectedProgramIdSet.has(p.id)),
    [approvedAnnualPrograms, selectedProgramIdSet]
  );

  const totalMonthlyActivities = useMemo(
    () => selectedPrograms.reduce((sum, p) => sum + p.activities.length, 0),
    [selectedPrograms]
  );

  const totalMonthlyBudgetPlan = useMemo(
    () =>
      selectedPrograms.reduce(
        (sum, p) => sum + p.activitiesBudgetPlanTotal,
        0
      ),
    [selectedPrograms]
  );

  const totalProgramBudgetAllocation = useMemo(
    () => selectedPrograms.reduce((sum, p) => sum + p.budget_allocation, 0),
    [selectedPrograms]
  );

  const submitCheck = activePlan
    ? canSubmitMonthlyPlan({
        status: activePlan.status,
        isValidator,
        selectedProgramCount: selectedPrograms.length,
        activityCount: totalMonthlyActivities,
        kpiBudgetConfirmed: Boolean(activePlan.kpi_budget_confirmed),
      })
    : { allowed: false, reason: "Simpan draft Monthly Plan terlebih dahulu." };

  const showReviewControls = activePlan
    ? canReviewMonthlyPlan(activePlan.status, isHead)
    : false;
  const showReopenControl = activePlan
    ? canReopenMonthlyPlan(activePlan.status, isHead)
    : false;

  function navigateTo(nextYearId: string, nextMonth: number) {
    startNavTransition(() => {
      router.push(
        `/hc/monthly-planning?yearId=${encodeURIComponent(nextYearId)}&month=${nextMonth}`
      );
    });
  }

  function openAddProgramDialog() {
    const first = availableProgramsToAdd[0];
    setEditingProgramId(first?.id ?? "");
    setMilestonesText("");
    setBudgetAllocation("0");
    setKpiFocusNotes("");
    setProgramDialogOpen(true);
  }

  function openEditProgramDialog(item: MonthlyPlanSelectedProgramItem) {
    setEditingProgramId(item.program_id);
    setMilestonesText(item.milestones.join("\n"));
    setBudgetAllocation(String(item.budget_allocation));
    setKpiFocusNotes(item.kpi_focus_notes ?? "");
    setProgramDialogOpen(true);
  }

  async function handleSaveProgram(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan || !editingProgramId) return;
    setIsSavingProgram(true);
    setFeedback(null);

    try {
      const milestones = milestonesText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await upsertMonthlyPlanProgramAction({
        monthlyPlanId: activePlan.id,
        programId: editingProgramId,
        milestones,
        budgetAllocation: Number(budgetAllocation) || 0,
        kpiFocusNotes: kpiFocusNotes.trim() || null,
      });

      if (!res.success) {
        setFeedback({ type: "error", text: res.error ?? "Gagal menyimpan program." });
        return;
      }

      setProgramDialogOpen(false);
      setFeedback({
        type: "success",
        text: res.message ?? "Program & milestone bulanan disimpan.",
      });
    } finally {
      setIsSavingProgram(false);
    }
  }

  async function handleRemoveProgram(programId: string) {
    if (!activePlan) return;
    setFeedback(null);
    const res = await removeMonthlyPlanProgramAction({
      monthlyPlanId: activePlan.id,
      programId,
    });
    if (!res.success) {
      setFeedback({ type: "error", text: res.error ?? "Gagal menghapus program." });
      return;
    }
    setFeedback({ type: "success", text: res.message ?? "Program dikeluarkan." });
  }

  function openCreateActivityDialog(prog: MonthlyPlanSelectedProgramItem) {
    setCreateActProgram(prog);
    setActTitle("");
    setActDesc("");
    setActPicId(hcMembers[0]?.profileId ?? "");
    setActStartDate(monthBounds.startDate);
    setActDueDate(monthBounds.endDate);
    setActWeight("1");
    setActBudgetPlan("0");
  }

  async function handleCreateActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan || !createActProgram) return;
    setIsSavingAct(true);
    setFeedback(null);

    try {
      const res = await createMonthlyActivityAction({
        monthlyPlanId: activePlan.id,
        programId: createActProgram.program_id,
        title: actTitle.trim(),
        description: actDesc.trim() || null,
        picProfileId: actPicId,
        startDate: actStartDate,
        dueDate: actDueDate,
        weight: Number(actWeight) || 1,
        budgetPlan: Number(actBudgetPlan) || 0,
      });

      if (!res.success) {
        setFeedback({ type: "error", text: res.error ?? "Gagal menambah aktivitas." });
        return;
      }

      setCreateActProgram(null);
      setFeedback({
        type: "success",
        text: res.message ?? "Aktivitas bulanan ditambahkan.",
      });
    } finally {
      setIsSavingAct(false);
    }
  }

  function openLinkExistingDialog(programId: string) {
    const opt = approvedAnnualPrograms.find((p) => p.id === programId) ?? null;
    setLinkActProgram(opt);
    const firstAct = opt?.unassignedActivities[0];
    setSelectedExistingActId(firstAct?.id ?? "");
    setLinkPicId(firstAct?.pic_profile_id ?? hcMembers[0]?.profileId ?? "");
    setLinkDueDate(firstAct?.due_date ?? monthBounds.endDate);
    setLinkBudgetPlan(String(firstAct?.budget_plan ?? 0));
  }

  async function handleLinkExistingActivity(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan || !selectedExistingActId) return;
    setIsLinkingAct(true);
    setFeedback(null);

    try {
      const res = await assignExistingActivityToMonthlyPlanAction({
        monthlyPlanId: activePlan.id,
        activityId: selectedExistingActId,
        picProfileId: linkPicId,
        dueDate: linkDueDate,
        budgetPlan: Number(linkBudgetPlan) || 0,
      });

      if (!res.success) {
        setFeedback({ type: "error", text: res.error ?? "Gagal menautkan aktivitas." });
        return;
      }

      setLinkActProgram(null);
      setFeedback({
        type: "success",
        text: res.message ?? "Aktivitas ditautkan ke Monthly Plan.",
      });
    } finally {
      setIsLinkingAct(false);
    }
  }

  async function handleUnlinkActivity(activityId: string) {
    if (!activePlan) return;
    setFeedback(null);
    const res = await unlinkMonthlyActivityAction({
      monthlyPlanId: activePlan.id,
      activityId,
    });
    if (!res.success) {
      setFeedback({ type: "error", text: res.error ?? "Gagal melepas aktivitas." });
      return;
    }
    setFeedback({ type: "success", text: res.message ?? "Aktivitas dilepas." });
  }

  async function handleSubmitMonthlyPlan() {
    if (!activePlan) return;
    setIsSubmittingPlan(true);
    setFeedback(null);
    try {
      const res = await submitMonthlyPlanAction({ monthlyPlanId: activePlan.id });
      if (!res.success) {
        setFeedback({ type: "error", text: res.error ?? "Gagal mengajukan review." });
        return;
      }
      setFeedback({
        type: "success",
        text: res.message ?? "Monthly Work Plan diajukan untuk review HC Head.",
      });
    } finally {
      setIsSubmittingPlan(false);
    }
  }

  async function handleConfirmReview(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan || !reviewDecision) return;
    setIsReviewing(true);
    setFeedback(null);

    try {
      const res = await reviewMonthlyPlanAction({
        monthlyPlanId: activePlan.id,
        decision: reviewDecision,
        reviewNote: reviewNote.trim() || null,
      });
      if (!res.success) {
        setFeedback({ type: "error", text: res.error ?? "Gagal memproses review." });
        return;
      }
      setReviewDecision(null);
      setReviewNote("");
      setFeedback({
        type: "success",
        text: res.message ?? "Review Monthly Work Plan diproses.",
      });
    } finally {
      setIsReviewing(false);
    }
  }

  async function handleConfirmReopen(e: React.FormEvent) {
    e.preventDefault();
    if (!activePlan) return;
    setIsReopening(true);
    setFeedback(null);

    try {
      const res = await reopenMonthlyPlanAction({
        monthlyPlanId: activePlan.id,
        reason: reopenReason.trim(),
      });
      if (!res.success) {
        setFeedback({ type: "error", text: res.error ?? "Gagal membuka kembali plan." });
        return;
      }
      setReopenDialogOpen(false);
      setReopenReason("");
      setFeedback({
        type: "success",
        text: res.message ?? "Monthly Work Plan dibuka kembali untuk revisi.",
      });
    } finally {
      setIsReopening(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Monthly Planning (Rencana Kerja Bulanan)"
        subtitle="Turunkan Approved Annual Programs menjadi prioritas, milestone, aktivitas bulanan, PIC, due date, serta konfirmasi KPI & anggaran sebelum dipublikasikan ke tahap eksekusi."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {planningYears.length > 0 && activeYear && (
              <select
                aria-label="Pilih Tahun Perencanaan"
                value={activeYear.id}
                onChange={(e) => navigateTo(e.target.value, selectedMonth)}
                disabled={isNavPending}
                className="h-9 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground shadow-xs focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {planningYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    Tahun {y.year} ({y.status})
                  </option>
                ))}
              </select>
            )}
            <Link href="/hc/activities">
              <Button variant="outline" size="sm" className="gap-1.5">
                Tahap Eksekusi
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        }
      />

      <div className="mx-auto w-full max-w-7xl space-y-6 p-4 md:p-6">
        {feedback && (
          <div
            className={cn(
              "rounded-lg border px-4 py-3 text-sm",
              feedback.type === "success"
                ? "border-brand-muted bg-brand-soft text-brand-text"
                : "border-danger-border bg-danger-soft text-danger-title"
            )}
          >
            {feedback.text}
          </div>
        )}

        {!activeYear ? (
          <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <CalendarDays className="mx-auto h-10 w-10 text-muted-foreground" />
            <h2 className="mt-3 text-base font-semibold">
              Belum Ada Tahun Perencanaan HC
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Buat dan kunci Annual Work Plan terlebih dahulu di halaman Annual Planning.
            </p>
            <Link href="/hc/planning" className="mt-4 inline-block">
              <Button size="sm">Buka Annual Planning</Button>
            </Link>
          </div>
        ) : (
          <>
            {/* 12-Month Navigation Strip */}
            <section className="rounded-xl border border-border bg-card p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Pilih Bulan Perencanaan — {activeYear.year}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    Approved Annual Programs tersedia:{" "}
                    <strong>{approvedAnnualPrograms.length} program</strong>
                  </p>
                </div>
                {activePlan && (
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
                      MONTHLY_PLAN_STATUS_CLASSES[activePlan.status]
                    )}
                  >
                    {MONTHLY_PLAN_STATUS_LABELS[activePlan.status]}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12">
                {MONTH_SHORT_LABELS_ID.map((label, idx) => {
                  const m = idx + 1;
                  const mp = planByMonthMap.get(m);
                  const isCurrent = m === selectedMonth;
                  return (
                    <button
                      key={label}
                      type="button"
                      disabled={isNavPending}
                      onClick={() => navigateTo(activeYear.id, m)}
                      className={cn(
                        "flex flex-col items-center rounded-lg border px-2 py-2 text-xs transition-colors",
                        isCurrent
                          ? "border-primary bg-primary text-primary-foreground shadow-xs"
                          : "border-border bg-background text-foreground hover:bg-muted"
                      )}
                    >
                      <span className="font-semibold">{label}</span>
                      <span
                        className={cn(
                          "mt-1 text-[10px]",
                          isCurrent
                            ? "text-primary-foreground/90"
                            : mp?.status === "published"
                              ? "text-emerald-700 font-medium"
                              : mp?.status === "submitted"
                                ? "text-sky-700 font-medium"
                                : mp?.status === "revision_required"
                                  ? "text-amber-700 font-medium"
                                  : "text-muted-foreground"
                        )}
                      >
                        {mp
                          ? mp.status === "published"
                            ? "Published"
                            : mp.status === "submitted"
                              ? "Review"
                              : mp.status === "revision_required"
                                ? "Revisi"
                                : "Draft"
                          : "Belum"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Revision / Published Status Banners */}
            {activePlan?.status === "revision_required" && activePlan.review_note && (
              <div className="rounded-xl border border-warning-border/50 bg-warning-soft p-4 text-sm text-warning-foreground">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      Monthly Work Plan Dikembalikan untuk Revisi oleh HC Head
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-xs">
                      {activePlan.review_note}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activePlan?.status === "published" && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-muted bg-brand-soft p-4 text-sm text-brand-text">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      Monthly Work Plan {monthName} {activeYear.year} Sudah Dipublikasikan
                    </p>
                    <p className="text-xs opacity-90">
                      Seluruh aktivitas bulanan yang ditugaskan kini aktif di tahap Eksekusi PIC.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Link href="/hc/activities">
                    <Button size="sm" className="gap-1.5">
                      Buka Eksekusi Aktivitas
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                  {showReopenControl && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setReopenDialogOpen(true)}
                      className="gap-1.5 bg-background"
                    >
                      <LockOpen className="h-3.5 w-3.5" />
                      Buka Kembali
                    </Button>
                  )}
                </div>
              </div>
            )}

            {/* Step 1: Review Previous Month Performance */}
            <section className="rounded-xl border border-border bg-card p-5">
              <h3 className="text-sm font-semibold text-foreground">
                1. Review Performa Bulan Sebelumnya
              </h3>
              {previousMonthPerformance.previousMonth ? (
                <div className="mt-3 space-y-3">
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <div className="rounded-lg border border-border bg-background p-3">
                      <p className="text-xs text-muted-foreground">
                        Bulan Sebelumnya
                      </p>
                      <p className="mt-1 text-base font-bold">
                        {MONTH_FULL_LABELS_ID[previousMonthPerformance.previousMonth - 1]}{" "}
                        {activeYear.year}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-background p-3">
                      <p className="text-xs text-muted-foreground">
                        Status KPI Bulan Lalu
                      </p>
                      <p className="mt-1 text-xs font-semibold">
                        <span className="text-emerald-700">
                          {previousMonthPerformance.kpiCounts.onTrack} On Track
                        </span>{" "}
                        ·{" "}
                        <span className="text-amber-700">
                          {previousMonthPerformance.kpiCounts.atRisk} At Risk
                        </span>{" "}
                        ·{" "}
                        <span className="text-red-700">
                          {previousMonthPerformance.kpiCounts.critical} Critical
                        </span>
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-background p-3">
                      <p className="text-xs text-muted-foreground">
                        Aktivitas Jatuh Tempo
                      </p>
                      <p className="mt-1 text-base font-bold">
                        {previousMonthPerformance.activityCounts.completed}/
                        {previousMonthPerformance.activityCounts.totalDue} Selesai
                      </p>
                    </div>
                    <div className="rounded-lg border border-border bg-background p-3">
                      <p className="text-xs text-muted-foreground">
                        Corrective Action Terbuka
                      </p>
                      <p className="mt-1 text-base font-bold">
                        {previousMonthPerformance.openCorrectiveActionsCount}
                      </p>
                    </div>
                  </div>
                  {previousMonthPerformance.review?.summary && (
                    <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
                      <p className="font-semibold text-foreground">
                        Ringkasan Monthly Review Bulan Lalu:
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-muted-foreground">
                        {previousMonthPerformance.review.summary}
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">
                  Bulan Januari adalah awal tahun perencanaan — gunakan baseline Annual Work Plan sebagai acuan utama.
                </p>
              )}
            </section>

            {/* Step 2 & 5: Plan Details, Monthly Priorities & KPI/Budget Confirmation */}
            <MonthlyPlanHeaderForm
              planningYearId={activeYear.id}
              selectedMonth={selectedMonth}
              defaultTitle={defaultTitle}
              activePlan={activePlan}
              editable={editable}
              totalMonthlyBudgetPlan={totalMonthlyBudgetPlan}
              onFeedback={setFeedback}
            />

            {/* Step 3 & 4: Select Approved Programs, Milestones & Monthly Activities */}
            <section className="rounded-xl border border-border bg-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-foreground">
                    3. Program Tahunan Terpilih, Milestone & Aktivitas Bulanan
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Pilih program dari Annual Plan yang sudah{" "}
                    <strong>Disetujui & Terkunci</strong>, tetapkan milestone bulan{" "}
                    {monthName}, lalu definisikan aktivitas beserta PIC & due date.
                  </p>
                </div>
                {editable && activePlan && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={openAddProgramDialog}
                    disabled={availableProgramsToAdd.length === 0}
                    className="gap-1.5"
                  >
                    <Plus className="h-4 w-4" />
                    Pilih Approved Program
                  </Button>
                )}
              </div>

              {!activePlan ? (
                <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  Klik <strong>Inisialisasi Monthly Plan</strong> di atas terlebih dahulu
                  untuk mulai memilih Approved Annual Programs dan menyusun aktivitas bulanan.
                </div>
              ) : approvedAnnualPrograms.length === 0 ? (
                <div className="rounded-lg border border-warning-border/40 bg-warning-soft p-4 text-xs text-warning-foreground">
                  Belum ada Annual Program yang berstatus{" "}
                  <strong>Disetujui & Terkunci (approved_locked)</strong> pada tahun{" "}
                  {activeYear.year}. Setujui program terlebih dahulu di halaman{" "}
                  <Link href="/hc/planning" className="underline font-semibold">
                    Annual Planning
                  </Link>
                  .
                </div>
              ) : selectedPrograms.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  Belum ada Approved Annual Program yang dipilih untuk bulan {monthName}.
                  Klik <strong>Pilih Approved Program</strong> untuk menambahkan.
                </div>
              ) : (
                <div className="space-y-4">
                  {selectedPrograms.map((prog) => {
                    const annualOpt = approvedAnnualPrograms.find(
                      (p) => p.id === prog.program_id
                    );
                    return (
                      <div
                        key={prog.id}
                        className="rounded-lg border border-border bg-background p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              {prog.programCode && (
                                <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] font-semibold">
                                  {prog.programCode}
                                </span>
                              )}
                              <h4 className="text-sm font-semibold text-foreground">
                                {prog.programTitle}
                              </h4>
                              <span className="text-xs text-muted-foreground">
                                · {prog.workstreamName}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Alokasi Budget Bulanan:{" "}
                              <strong>{formatIdr(prog.budget_allocation)}</strong> · Total
                              Budget Aktivitas Bulan Ini:{" "}
                              <strong>
                                {formatIdr(prog.activitiesBudgetPlanTotal)}
                              </strong>{" "}
                              · KPI Program: <strong>{prog.kpis.length}</strong>
                            </p>
                          </div>

                          {editable && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => openEditProgramDialog(prog)}
                              >
                                Edit Milestone
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => openCreateActivityDialog(prog)}
                                className="gap-1"
                              >
                                <Plus className="h-3.5 w-3.5" />
                                Aktivitas Baru
                              </Button>
                              {annualOpt && annualOpt.unassignedActivities.length > 0 && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => openLinkExistingDialog(prog.program_id)}
                                  className="gap-1"
                                >
                                  <Link2 className="h-3.5 w-3.5" />
                                  Tautkan Aktivitas ({annualOpt.unassignedActivities.length})
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => handleRemoveProgram(prog.program_id)}
                                className="text-destructive hover:text-destructive"
                                aria-label="Hapus program dari Monthly Plan"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          )}
                        </div>

                        {prog.milestones.length > 0 && (
                          <div className="rounded-md bg-muted/40 p-2.5 text-xs">
                            <p className="font-semibold text-foreground">
                              Milestone Bulan {monthName}:
                            </p>
                            <ul className="mt-1 list-disc pl-4 space-y-0.5 text-muted-foreground">
                              {prog.milestones.map((ms, i) => (
                                <li key={`${prog.id}-ms-${i}`}>{ms}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {prog.kpi_focus_notes && (
                          <p className="text-xs text-muted-foreground">
                            <strong>Fokus KPI:</strong> {prog.kpi_focus_notes}
                          </p>
                        )}

                        {/* Monthly Activities Table */}
                        <div className="overflow-x-auto rounded-md border border-border">
                          <table className="w-full text-left text-xs">
                            <thead className="bg-muted/50 text-muted-foreground">
                              <tr>
                                <th className="px-3 py-2 font-semibold">
                                  Aktivitas Bulanan
                                </th>
                                <th className="px-3 py-2 font-semibold">
                                  PIC (Internal HC)
                                </th>
                                <th className="px-3 py-2 font-semibold">Due Date</th>
                                <th className="px-3 py-2 font-semibold text-right">
                                  Budget Plan
                                </th>
                                <th className="px-3 py-2 font-semibold text-right">
                                  Progres
                                </th>
                                {editable && (
                                  <th className="px-3 py-2 font-semibold text-right">
                                    Aksi
                                  </th>
                                )}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                              {prog.activities.length === 0 ? (
                                <tr>
                                  <td
                                    colSpan={editable ? 6 : 5}
                                    className="px-3 py-4 text-center text-muted-foreground"
                                  >
                                    Belum ada aktivitas bulanan. Tambahkan aktivitas baru
                                    atau tautkan aktivitas dari Annual Plan.
                                  </td>
                                </tr>
                              ) : (
                                prog.activities.map((act) => (
                                  <tr key={act.id}>
                                    <td className="px-3 py-2 font-medium text-foreground">
                                      {act.title}
                                    </td>
                                    <td className="px-3 py-2 text-muted-foreground">
                                      {act.picName ?? "Belum ditentukan"}
                                    </td>
                                    <td className="px-3 py-2 text-muted-foreground">
                                      {formatDateId(act.due_date)}
                                    </td>
                                    <td className="px-3 py-2 text-right font-medium">
                                      {formatIdr(act.budget_plan)}
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                      {act.progress_pct}%
                                    </td>
                                    {editable && (
                                      <td className="px-3 py-2 text-right">
                                        <Button
                                          type="button"
                                          size="sm"
                                          variant="ghost"
                                          onClick={() => handleUnlinkActivity(act.id)}
                                          className="h-7 gap-1 text-xs text-muted-foreground hover:text-destructive"
                                        >
                                          <Unlink className="h-3.5 w-3.5" />
                                          Lepas
                                        </Button>
                                      </td>
                                    )}
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Step 5: Submit for HC Head Review & HC Head Approval */}
            {activePlan && (
              <section className="rounded-xl border border-border bg-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      4. Pengajuan & Persetujuan HC Head (Publish Monthly Work Plan)
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Ringkasan: <strong>{selectedPrograms.length} program</strong> ·{" "}
                      <strong>{totalMonthlyActivities} aktivitas bulanan</strong> · Total
                      Alokasi Program:{" "}
                      <strong>{formatIdr(totalProgramBudgetAllocation)}</strong> · Total
                      Budget Aktivitas:{" "}
                      <strong>{formatIdr(totalMonthlyBudgetPlan)}</strong>
                    </p>
                    {!submitCheck.allowed &&
                      editable &&
                      submitCheck.reason && (
                        <p className="mt-1 text-xs text-amber-700">
                          {submitCheck.reason}
                        </p>
                      )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {editable && (
                      <Button
                        type="button"
                        disabled={!submitCheck.allowed || isSubmittingPlan}
                        onClick={handleSubmitMonthlyPlan}
                        className="gap-1.5"
                      >
                        {isSubmittingPlan ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                        Ajukan ke HC Head
                      </Button>
                    )}

                    {showReviewControls && (
                      <>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setReviewDecision("revision_required");
                            setReviewNote("");
                          }}
                          className="gap-1.5 border-destructive/40 text-destructive hover:bg-danger-soft"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Minta Revisi
                        </Button>
                        <Button
                          type="button"
                          onClick={() => {
                            setReviewDecision("published");
                            setReviewNote("");
                          }}
                          className="gap-1.5"
                        >
                          <ClipboardCheck className="h-4 w-4" />
                          Setujui & Publish Monthly Plan
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* Dialog: Select / Edit Approved Program & Milestones */}
      <Dialog open={programDialogOpen} onOpenChange={setProgramDialogOpen}>
        {programDialogOpen && (
          <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Program & Milestone Bulanan</DialogTitle>
            <DialogDescription>
              Pilih Approved Annual Program dan tetapkan milestone serta kebutuhan anggaran bulan {monthName}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProgram} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="mpp-program">Approved Annual Program</Label>
              <select
                id="mpp-program"
                value={editingProgramId}
                onChange={(e) => setEditingProgramId(e.target.value)}
                disabled={selectedProgramIdSet.has(editingProgramId)}
                required
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {approvedAnnualPrograms.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code ? `[${p.code}] ` : ""}
                    {p.title} ({p.workstreamName})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mpp-milestones">
                Milestone Bulan {monthName} (satu per baris)
              </Label>
              <Textarea
                id="mpp-milestones"
                rows={4}
                value={milestonesText}
                onChange={(e) => setMilestonesText(e.target.value)}
                placeholder={"Milestone 1...\nMilestone 2..."}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mpp-budget">Alokasi Budget Bulanan (Rp)</Label>
              <Input
                id="mpp-budget"
                type="number"
                min={0}
                value={budgetAllocation}
                onChange={(e) => setBudgetAllocation(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mpp-kpi-notes">Fokus KPI Bulan Ini (Opsional)</Label>
              <Input
                id="mpp-kpi-notes"
                value={kpiFocusNotes}
                onChange={(e) => setKpiFocusNotes(e.target.value)}
                placeholder="Target KPI atau catatan capaian bulan ini..."
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setProgramDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isSavingProgram}>
                {isSavingProgram ? "Menyimpan..." : "Simpan Program"}
              </Button>
            </DialogFooter>
          </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Dialog: Create Monthly Activity */}
      <Dialog
        open={Boolean(createActProgram)}
        onOpenChange={(open) => !open && setCreateActProgram(null)}
      >
        {createActProgram && (
          <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Tambah Aktivitas Bulanan</DialogTitle>
            {createActProgram && (
              <DialogDescription>
                Program: {createActProgram.programTitle} — {monthName}{" "}
                {activeYear?.year}
              </DialogDescription>
            )}
          </DialogHeader>
          <form onSubmit={handleCreateActivity} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="mact-title">Nama Aktivitas *</Label>
              <Input
                id="mact-title"
                required
                minLength={3}
                value={actTitle}
                onChange={(e) => setActTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mact-desc">Deskripsi (Opsional)</Label>
              <Textarea
                id="mact-desc"
                rows={2}
                value={actDesc}
                onChange={(e) => setActDesc(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="mact-pic">PIC (Tim Internal HC) *</Label>
              <select
                id="mact-pic"
                required
                value={actPicId}
                onChange={(e) => setActPicId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {hcMembers.map((m) => (
                  <option key={m.profileId} value={m.profileId}>
                    {m.fullName} ({m.hcRole})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="mact-start">Tanggal Mulai *</Label>
                <Input
                  id="mact-start"
                  type="date"
                  required
                  value={actStartDate}
                  onChange={(e) => setActStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mact-due">Due Date *</Label>
                <Input
                  id="mact-due"
                  type="date"
                  required
                  value={actDueDate}
                  onChange={(e) => setActDueDate(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="mact-weight">Bobot *</Label>
                <Input
                  id="mact-weight"
                  type="number"
                  min={0.1}
                  step="0.1"
                  required
                  value={actWeight}
                  onChange={(e) => setActWeight(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mact-budget">Budget Plan (Rp) *</Label>
                <Input
                  id="mact-budget"
                  type="number"
                  min={0}
                  required
                  value={actBudgetPlan}
                  onChange={(e) => setActBudgetPlan(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateActProgram(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isSavingAct}>
                {isSavingAct ? "Menyimpan..." : "Simpan Aktivitas"}
              </Button>
            </DialogFooter>
          </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Dialog: Link Existing Activity from Annual Plan */}
      <Dialog
        open={Boolean(linkActProgram)}
        onOpenChange={(open) => !open && setLinkActProgram(null)}
      >
        {linkActProgram && (
          <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Tautkan Aktivitas dari Annual Plan</DialogTitle>
            {linkActProgram && (
              <DialogDescription>
                Pilih aktivitas eksisting pada {linkActProgram.title} lalu konfirmasi
                PIC, due date, dan budget plan untuk bulan {monthName}.
              </DialogDescription>
            )}
          </DialogHeader>
          {linkActProgram && (
            <form onSubmit={handleLinkExistingActivity} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="link-act">Aktivitas</Label>
                <select
                  id="link-act"
                  required
                  value={selectedExistingActId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedExistingActId(id);
                    const found = linkActProgram.unassignedActivities.find(
                      (a) => a.id === id
                    );
                    if (found) {
                      setLinkPicId(
                        found.pic_profile_id ?? hcMembers[0]?.profileId ?? ""
                      );
                      setLinkDueDate(found.due_date);
                      setLinkBudgetPlan(String(found.budget_plan));
                    }
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {linkActProgram.unassignedActivities.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} (Due: {a.due_date})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="link-pic">Konfirmasi PIC (Internal HC)</Label>
                <select
                  id="link-pic"
                  required
                  value={linkPicId}
                  onChange={(e) => setLinkPicId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {hcMembers.map((m) => (
                    <option key={m.profileId} value={m.profileId}>
                      {m.fullName} ({m.hcRole})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="link-due">Due Date</Label>
                  <Input
                    id="link-due"
                    type="date"
                    required
                    value={linkDueDate}
                    onChange={(e) => setLinkDueDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="link-budget">Budget Plan (Rp)</Label>
                  <Input
                    id="link-budget"
                    type="number"
                    min={0}
                    required
                    value={linkBudgetPlan}
                    onChange={(e) => setLinkBudgetPlan(e.target.value)}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setLinkActProgram(null)}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isLinkingAct}>
                  {isLinkingAct ? "Menautkan..." : "Tautkan & Konfirmasi"}
                </Button>
              </DialogFooter>
            </form>
          )}
          </DialogContent>
        )}
      </Dialog>

      {/* Dialog: HC Head Review Monthly Plan */}
      <Dialog
        open={Boolean(reviewDecision)}
        onOpenChange={(open) => !open && setReviewDecision(null)}
      >
        {reviewDecision && (
          <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewDecision === "published"
                ? "Setujui & Publish Monthly Work Plan"
                : "Kembalikan Monthly Plan untuk Revisi"}
            </DialogTitle>
            <DialogDescription>
              {monthName} {activeYear?.year}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReview} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="mp-review-note">
                {reviewDecision === "revision_required"
                  ? "Catatan Revisi (Wajib diisi) *"
                  : "Catatan Persetujuan (Opsional)"}
              </Label>
              <Textarea
                id="mp-review-note"
                rows={4}
                required={reviewDecision === "revision_required"}
                minLength={reviewDecision === "revision_required" ? 3 : 0}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={
                  reviewDecision === "revision_required"
                    ? "Jelaskan bagian prioritas, aktivitas, PIC, atau budget yang perlu direvisi..."
                    : "Tambahkan arahan eksekusi jika diperlukan..."
                }
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReviewDecision(null)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={isReviewing}
                variant={
                  reviewDecision === "revision_required"
                    ? "destructive"
                    : "default"
                }
              >
                {isReviewing
                  ? "Memproses..."
                  : reviewDecision === "published"
                    ? "Publish Monthly Plan"
                    : "Kembalikan untuk Revisi"}
              </Button>
            </DialogFooter>
          </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Dialog: Reopen Published Monthly Plan */}
      <Dialog open={reopenDialogOpen} onOpenChange={setReopenDialogOpen}>
        {reopenDialogOpen && (
          <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Buka Kembali Monthly Work Plan</DialogTitle>
            <DialogDescription>
              Pembukaan kembali plan yang sudah dipublikasikan wajib disertai alasan audit.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReopen} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="mp-reopen-reason">Alasan Pembukaan Kembali *</Label>
              <Textarea
                id="mp-reopen-reason"
                rows={3}
                required
                minLength={5}
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Contoh: Penyesuaian jadwal aktivitas dan alokasi budget..."
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReopenDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isReopening}>
                {isReopening ? "Memproses..." : "Konfirmasi Buka Kembali"}
              </Button>
            </DialogFooter>
          </form>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

interface MonthlyPlanHeaderFormProps {
  planningYearId: string;
  selectedMonth: number;
  defaultTitle: string;
  activePlan: HcMonthlyPlanningWorkspaceData["activePlan"];
  editable: boolean;
  totalMonthlyBudgetPlan: number;
  onFeedback: (feedback: { type: "success" | "error"; text: string } | null) => void;
}

function MonthlyPlanHeaderForm({
  planningYearId,
  selectedMonth,
  defaultTitle,
  activePlan,
  editable,
  totalMonthlyBudgetPlan,
  onFeedback,
}: MonthlyPlanHeaderFormProps) {
  const [title, setTitle] = useState(activePlan?.title ?? defaultTitle);
  const [previousMonthNotes, setPreviousMonthNotes] = useState(
    activePlan?.previous_month_notes ?? ""
  );
  const [prioritiesText, setPrioritiesText] = useState(
    (activePlan?.monthly_priorities ?? []).join("\n")
  );
  const [kpiBudgetConfirmed, setKpiBudgetConfirmed] = useState(
    activePlan?.kpi_budget_confirmed ?? false
  );
  const [kpiBudgetNotes, setKpiBudgetNotes] = useState(
    activePlan?.kpi_budget_notes ?? ""
  );
  const [isSavingPlan, setIsSavingPlan] = useState(false);

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    onFeedback(null);
    setIsSavingPlan(true);

    try {
      const priorities = prioritiesText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await upsertMonthlyPlanAction({
        planningYearId,
        month: selectedMonth,
        title: title.trim() || defaultTitle,
        previousMonthNotes: previousMonthNotes.trim() || null,
        monthlyPriorities: priorities,
        kpiBudgetConfirmed,
        kpiBudgetNotes: kpiBudgetNotes.trim() || null,
      });

      if (!res.success) {
        onFeedback({ type: "error", text: res.error ?? "Gagal menyimpan plan." });
        return;
      }

      onFeedback({
        type: "success",
        text: res.message ?? "Monthly Work Plan disimpan.",
      });
    } finally {
      setIsSavingPlan(false);
    }
  }

  return (
    <form
      onSubmit={handleSavePlan}
      className="rounded-xl border border-border bg-card p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">
          2. Identifikasi Prioritas Bulanan &amp; Konfirmasi KPI / Budget
        </h3>
        {editable && (
          <Button
            type="submit"
            size="sm"
            disabled={isSavingPlan}
            className="gap-1.5"
          >
            {isSavingPlan ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {activePlan ? "Simpan Perubahan Plan" : "Inisialisasi Monthly Plan"}
          </Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="mp-title">Judul Monthly Work Plan</Label>
          <Input
            id="mp-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={!editable}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="mp-prev-notes">
            Catatan Evaluasi Bulan Sebelumnya (Opsional)
          </Label>
          <Input
            id="mp-prev-notes"
            value={previousMonthNotes}
            onChange={(e) => setPreviousMonthNotes(e.target.value)}
            disabled={!editable}
            placeholder="Carry-over, hambatan bulan lalu, atau fokus perbaikan..."
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="mp-priorities">
          Prioritas Bulanan (satu prioritas per baris)
        </Label>
        <Textarea
          id="mp-priorities"
          rows={3}
          value={prioritiesText}
          onChange={(e) => setPrioritiesText(e.target.value)}
          disabled={!editable}
          placeholder={
            "Contoh:\nPenyelesaian rekrutmen posisi kritikal\nPelaksanaan training leadership Q1"
          }
        />
      </div>

      <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2.5">
        <div className="flex items-start gap-2.5">
          <input
            id="mp-kpi-budget-confirmed"
            type="checkbox"
            checked={kpiBudgetConfirmed}
            onChange={(e) => setKpiBudgetConfirmed(e.target.checked)}
            disabled={!editable}
            className="mt-1 h-4 w-4 rounded border-input accent-primary"
          />
          <Label
            htmlFor="mp-kpi-budget-confirmed"
            className="text-xs leading-relaxed cursor-pointer"
          >
            <strong>Konfirmasi Kebutuhan KPI &amp; Budget Bulanan:</strong> Saya
            mengonfirmasi target KPI bulanan dan total rencana anggaran
            aktivitas ({formatIdr(totalMonthlyBudgetPlan)}) telah sesuai dengan
            alokasi Annual Work Plan.
          </Label>
        </div>
        <Input
          value={kpiBudgetNotes}
          onChange={(e) => setKpiBudgetNotes(e.target.value)}
          disabled={!editable}
          placeholder="Catatan konfirmasi KPI & kebutuhan budget bulanan (opsional)..."
        />
      </div>
    </form>
  );
}
