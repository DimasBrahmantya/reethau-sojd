"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ListChecks,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Unlock,
  Wallet,
} from "lucide-react";
import {
  createActivityAction,
  createProgramAction,
  createProgramKpiAction,
  deleteActivityAction,
  deleteProgramAction,
  deleteProgramKpiAction,
  reopenProgramAction,
  reviewProgramAction,
  submitProgramAction,
  updateActivityAction,
  updateProgramAction,
  updateProgramKpiAction,
} from "@/actions/hc-planning";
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
import { HC_ROLE_LABELS } from "@/lib/auth/roles";
import {
  canDeleteProgram,
  canEditProgramPlan,
  canReopenProgram,
  canReviewProgram,
  canSubmitProgram,
  formatIdr,
  formatNumberId,
  isPlanningYearLocked,
  KPI_FREQUENCY_LABELS,
  MONTH_SHORT_LABELS_ID,
  PROGRAM_APPROVAL_STATUS_CLASSES,
  PROGRAM_APPROVAL_STATUS_LABELS,
} from "@/lib/hc/planning-rules";
import type {
  HcActivityWithNames,
  HcMemberOption,
  HcProgramDetailed,
  HcProgramKpiWithMonthly,
  HcWorkstreamWithObjective,
} from "@/lib/queries/hc-planning";
import { cn } from "@/lib/utils/cn";
import { formatDateId } from "@/lib/utils/format";
import type {
  HcKpiFrequency,
  HcPlanningYearRow,
  HcProgramApprovalStatus,
} from "@/types/database";

interface HcProgramsSectionProps {
  activeYear: HcPlanningYearRow;
  workstreams: HcWorkstreamWithObjective[];
  programs: HcProgramDetailed[];
  hcMembers: HcMemberOption[];
  isHead: boolean;
  isValidator: boolean;
  onFeedback: (feedback: { type: "success" | "error"; text: string }) => void;
}

function defaultMonthlyStrings(): string[] {
  return Array.from({ length: 12 }, () => "0");
}

export function HcProgramsSection({
  activeYear,
  workstreams,
  programs,
  hcMembers,
  isHead,
  isValidator,
  onFeedback,
}: HcProgramsSectionProps) {
  const [isPending, startTransition] = useTransition();
  const [workstreamFilter, setWorkstreamFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | HcProgramApprovalStatus
  >("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (programs[0]) initial[programs[0].id] = true;
    return initial;
  });

  const yearLocked = isPlanningYearLocked(activeYear.status);

  const filteredPrograms = useMemo(() => {
    return programs.filter((p) => {
      if (workstreamFilter !== "all" && p.workstream_id !== workstreamFilter) {
        return false;
      }
      if (statusFilter !== "all" && p.approval_status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [programs, workstreamFilter, statusFilter]);

  const validatorMembers = useMemo(
    () =>
      hcMembers.filter(
        (m) => m.hcRole === "hc_head" || m.hcRole === "hc_supervisor"
      ),
    [hcMembers]
  );

  // Program Dialog State
  const [progOpen, setProgOpen] = useState(false);
  const [editingProg, setEditingProg] = useState<HcProgramDetailed | null>(null);
  const [progWorkstreamId, setProgWorkstreamId] = useState("");
  const [progCode, setProgCode] = useState("");
  const [progTitle, setProgTitle] = useState("");
  const [progDesc, setProgDesc] = useState("");
  const [progDeliverablesText, setProgDeliverablesText] = useState("");
  const [progStartDate, setProgStartDate] = useState("");
  const [progEndDate, setProgEndDate] = useState("");
  const [progError, setProgError] = useState<string | null>(null);
  const [deleteProgTarget, setDeleteProgTarget] =
    useState<HcProgramDetailed | null>(null);

  // Review / Reopen Dialog State
  const [reviewTarget, setReviewTarget] = useState<HcProgramDetailed | null>(
    null
  );
  const [reviewDecision, setReviewDecision] = useState<"approve" | "revise">(
    "approve"
  );
  const [reviewNote, setReviewNote] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [reopenTarget, setReopenTarget] = useState<HcProgramDetailed | null>(
    null
  );
  const [reopenReason, setReopenReason] = useState("");
  const [reopenError, setReopenError] = useState<string | null>(null);

  // KPI Dialog State
  const [kpiOpen, setKpiOpen] = useState(false);
  const [kpiProgramId, setKpiProgramId] = useState<string>("");
  const [editingKpi, setEditingKpi] = useState<HcProgramKpiWithMonthly | null>(
    null
  );
  const [kpiName, setKpiName] = useState("");
  const [kpiFrequency, setKpiFrequency] = useState<HcKpiFrequency>("monthly");
  const [kpiUnit, setKpiUnit] = useState("%");
  const [kpiTarget, setKpiTarget] = useState("100");
  const [kpiMonthlyTargets, setKpiMonthlyTargets] = useState<string[]>(
    defaultMonthlyStrings
  );
  const [kpiError, setKpiError] = useState<string | null>(null);
  const [deleteKpiTarget, setDeleteKpiTarget] =
    useState<HcProgramKpiWithMonthly | null>(null);

  // Activity Dialog State
  const [actOpen, setActOpen] = useState(false);
  const [actProgramId, setActProgramId] = useState<string>("");
  const [editingAct, setEditingAct] = useState<HcActivityWithNames | null>(null);
  const [actTitle, setActTitle] = useState("");
  const [actDesc, setActDesc] = useState("");
  const [actPicId, setActPicId] = useState("");
  const [actSupId, setActSupId] = useState("");
  const [actStartDate, setActStartDate] = useState("");
  const [actDueDate, setActDueDate] = useState("");
  const [actWeight, setActWeight] = useState("1");
  const [actBudgetPlan, setActBudgetPlan] = useState("0");
  const [actError, setActError] = useState<string | null>(null);
  const [deleteActTarget, setDeleteActTarget] =
    useState<HcActivityWithNames | null>(null);

  function toggleExpand(programId: string) {
    setExpandedIds((prev) => ({ ...prev, [programId]: !prev[programId] }));
  }

  // ---- Program Handlers ----
  function openCreateProgram() {
    setEditingProg(null);
    setProgWorkstreamId(workstreams[0]?.id ?? "");
    setProgCode("");
    setProgTitle("");
    setProgDesc("");
    setProgDeliverablesText("");
    setProgStartDate(`${activeYear.year}-01-01`);
    setProgEndDate(`${activeYear.year}-12-31`);
    setProgError(null);
    setProgOpen(true);
  }

  function openEditProgram(program: HcProgramDetailed) {
    setEditingProg(program);
    setProgWorkstreamId(program.workstream_id);
    setProgCode(program.code ?? "");
    setProgTitle(program.title);
    setProgDesc(program.description ?? "");
    setProgDeliverablesText(program.deliverables.join("\n"));
    setProgStartDate(program.start_date);
    setProgEndDate(program.end_date);
    setProgError(null);
    setProgOpen(true);
  }

  function handleSaveProgram(e: React.FormEvent) {
    e.preventDefault();
    setProgError(null);
    const deliverables = progDeliverablesText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    startTransition(async () => {
      const result = editingProg
        ? await updateProgramAction({
            id: editingProg.id,
            workstreamId: progWorkstreamId,
            code: progCode || null,
            title: progTitle,
            description: progDesc || null,
            deliverables,
            startDate: progStartDate,
            endDate: progEndDate,
          })
        : await createProgramAction({
            planningYearId: activeYear.id,
            workstreamId: progWorkstreamId,
            code: progCode || null,
            title: progTitle,
            description: progDesc || null,
            deliverables,
            startDate: progStartDate,
            endDate: progEndDate,
          });

      if (!result.success) {
        setProgError(result.error);
        return;
      }

      if (result.data?.id) {
        setExpandedIds((prev) => ({ ...prev, [result.data!.id]: true }));
      }
      setProgOpen(false);
      onFeedback({
        type: "success",
        text: result.message ?? "Program tersimpan.",
      });
    });
  }

  function handleDeleteProgram() {
    if (!deleteProgTarget) return;
    startTransition(async () => {
      const result = await deleteProgramAction({ id: deleteProgTarget.id });
      setDeleteProgTarget(null);
      if (!result.success) {
        onFeedback({ type: "error", text: result.error });
        return;
      }
      onFeedback({
        type: "success",
        text: result.message ?? "Program berhasil dihapus.",
      });
    });
  }

  function handleSubmitProgram(program: HcProgramDetailed) {
    startTransition(async () => {
      const result = await submitProgramAction({ programId: program.id });
      if (!result.success) {
        onFeedback({ type: "error", text: result.error });
        return;
      }
      onFeedback({
        type: "success",
        text: result.message ?? "Program berhasil diajukan.",
      });
    });
  }

  function openReviewDialog(
    program: HcProgramDetailed,
    decision: "approve" | "revise"
  ) {
    setReviewTarget(program);
    setReviewDecision(decision);
    setReviewNote("");
    setReviewError(null);
  }

  function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewError(null);
    startTransition(async () => {
      const result = await reviewProgramAction({
        programId: reviewTarget.id,
        decision: reviewDecision,
        reviewNote: reviewNote || null,
      });
      if (!result.success) {
        setReviewError(result.error);
        return;
      }
      setReviewTarget(null);
      onFeedback({
        type: "success",
        text: result.message ?? "Keputusan review tersimpan.",
      });
    });
  }

  function openReopenDialog(program: HcProgramDetailed) {
    setReopenTarget(program);
    setReopenReason("");
    setReopenError(null);
  }

  function handleReopenProgram(e: React.FormEvent) {
    e.preventDefault();
    if (!reopenTarget) return;
    setReopenError(null);
    startTransition(async () => {
      const result = await reopenProgramAction({
        programId: reopenTarget.id,
        reason: reopenReason,
      });
      if (!result.success) {
        setReopenError(result.error);
        return;
      }
      setReopenTarget(null);
      onFeedback({
        type: "success",
        text: result.message ?? "Program dibuka kembali untuk revisi.",
      });
    });
  }

  // ---- KPI Handlers ----
  function openCreateKpi(programId: string) {
    setKpiProgramId(programId);
    setEditingKpi(null);
    setKpiName("");
    setKpiFrequency("monthly");
    setKpiUnit("%");
    setKpiTarget("100");
    setKpiMonthlyTargets(defaultMonthlyStrings());
    setKpiError(null);
    setKpiOpen(true);
  }

  function openEditKpi(kpi: HcProgramKpiWithMonthly) {
    setKpiProgramId(kpi.program_id);
    setEditingKpi(kpi);
    setKpiName(kpi.name);
    setKpiFrequency(kpi.tracking_frequency);
    setKpiUnit(kpi.unit);
    setKpiTarget(String(kpi.target_value));
    const arr = defaultMonthlyStrings();
    for (const entry of kpi.monthlyEntries) {
      if (entry.month >= 1 && entry.month <= 12) {
        arr[entry.month - 1] = String(entry.target_value);
      }
    }
    setKpiMonthlyTargets(arr);
    setKpiError(null);
    setKpiOpen(true);
  }

  function fillMonthlySameAsTarget() {
    const val = Number(kpiTarget);
    const str = Number.isFinite(val) && val >= 0 ? String(val) : "0";
    setKpiMonthlyTargets(Array.from({ length: 12 }, () => str));
  }

  function fillMonthlySplitEvenly() {
    const val = Number(kpiTarget);
    if (!Number.isFinite(val) || val < 0) return;
    const perMonth = Number((val / 12).toFixed(2));
    setKpiMonthlyTargets(Array.from({ length: 12 }, () => String(perMonth)));
  }

  function handleSaveKpi(e: React.FormEvent) {
    e.preventDefault();
    setKpiError(null);
    const monthlyTargets =
      kpiFrequency === "monthly"
        ? kpiMonthlyTargets.map((val, idx) => ({
            month: idx + 1,
            targetValue: Number(val) || 0,
          }))
        : [];

    startTransition(async () => {
      const result = editingKpi
        ? await updateProgramKpiAction({
            id: editingKpi.id,
            name: kpiName,
            trackingFrequency: kpiFrequency,
            unit: kpiUnit,
            targetValue: Number(kpiTarget) || 0,
            monthlyTargets,
          })
        : await createProgramKpiAction({
            programId: kpiProgramId,
            name: kpiName,
            trackingFrequency: kpiFrequency,
            unit: kpiUnit,
            targetValue: Number(kpiTarget) || 0,
            monthlyTargets,
          });

      if (!result.success) {
        setKpiError(result.error);
        return;
      }

      setKpiOpen(false);
      onFeedback({
        type: "success",
        text: result.message ?? "KPI program tersimpan.",
      });
    });
  }

  function handleDeleteKpi() {
    if (!deleteKpiTarget) return;
    startTransition(async () => {
      const result = await deleteProgramKpiAction({ id: deleteKpiTarget.id });
      setDeleteKpiTarget(null);
      if (!result.success) {
        onFeedback({ type: "error", text: result.error });
        return;
      }
      onFeedback({
        type: "success",
        text: result.message ?? "KPI program dihapus.",
      });
    });
  }

  // ---- Activity Handlers ----
  function openCreateActivity(program: HcProgramDetailed) {
    setActProgramId(program.id);
    setEditingAct(null);
    setActTitle("");
    setActDesc("");
    setActPicId(hcMembers[0]?.profileId ?? "");
    setActSupId(validatorMembers[0]?.profileId ?? "");
    setActStartDate(program.start_date);
    setActDueDate(program.end_date);
    setActWeight("1");
    setActBudgetPlan("0");
    setActError(null);
    setActOpen(true);
  }

  function openEditActivity(activity: HcActivityWithNames) {
    setActProgramId(activity.program_id);
    setEditingAct(activity);
    setActTitle(activity.title);
    setActDesc(activity.description ?? "");
    setActPicId(activity.pic_profile_id ?? "");
    setActSupId(activity.supervisor_profile_id ?? "");
    setActStartDate(activity.start_date);
    setActDueDate(activity.due_date);
    setActWeight(String(activity.weight));
    setActBudgetPlan(String(activity.budget_plan));
    setActError(null);
    setActOpen(true);
  }

  function handleSaveActivity(e: React.FormEvent) {
    e.preventDefault();
    setActError(null);

    startTransition(async () => {
      const result = editingAct
        ? await updateActivityAction({
            id: editingAct.id,
            title: actTitle,
            description: actDesc || null,
            picProfileId: actPicId || null,
            supervisorProfileId: actSupId || null,
            startDate: actStartDate,
            dueDate: actDueDate,
            weight: Number(actWeight) || 1,
            budgetPlan: Number(actBudgetPlan) || 0,
          })
        : await createActivityAction({
            programId: actProgramId,
            title: actTitle,
            description: actDesc || null,
            picProfileId: actPicId || null,
            supervisorProfileId: actSupId || null,
            startDate: actStartDate,
            dueDate: actDueDate,
            weight: Number(actWeight) || 1,
            budgetPlan: Number(actBudgetPlan) || 0,
          });

      if (!result.success) {
        setActError(result.error);
        return;
      }

      setActOpen(false);
      onFeedback({
        type: "success",
        text: result.message ?? "Aktivitas tersimpan.",
      });
    });
  }

  function handleDeleteActivity() {
    if (!deleteActTarget) return;
    startTransition(async () => {
      const result = await deleteActivityAction({ id: deleteActTarget.id });
      setDeleteActTarget(null);
      if (!result.success) {
        onFeedback({ type: "error", text: result.error });
        return;
      }
      onFeedback({
        type: "success",
        text: result.message ?? "Aktivitas dihapus.",
      });
    });
  }

  return (
    <div className="space-y-4">
      {/* Filter Bar & Add Program */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter Workstream"
            value={workstreamFilter}
            onChange={(e) => setWorkstreamFilter(e.target.value)}
            className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <option value="all">Semua Workstream ({workstreams.length})</option>
            {workstreams.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.code ? `[${ws.code}] ` : ""}
                {ws.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Status Approval"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as "all" | HcProgramApprovalStatus
              )
            }
            className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <option value="all">Semua Status ({programs.length})</option>
            <option value="draft">Draft</option>
            <option value="submitted">Menunggu Review</option>
            <option value="revision_required">Perlu Revisi</option>
            <option value="approved_locked">Disetujui &amp; Terkunci</option>
          </select>
        </div>

        {isValidator && !yearLocked && (
          <Button
            size="sm"
            onClick={openCreateProgram}
            disabled={workstreams.length === 0}
            title={
              workstreams.length === 0
                ? "Buat Workstream terlebih dahulu sebelum menambah program"
                : undefined
            }
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah Proposal Program
          </Button>
        )}
      </div>

      {workstreams.length === 0 && (
        <div className="rounded-xl border border-warning-border/50 bg-warning-surface px-5 py-4 text-xs text-warning-foreground">
          Belum ada Workstream pada tahun perencanaan ini. Tambahkan Workstream
          terlebih dahulu di tab <strong>Objectives &amp; Workstreams</strong>{" "}
          agar dapat menyusun proposal program tahunan.
        </div>
      )}

      {/* Programs List */}
      {filteredPrograms.length === 0 ? (
        <div className="rounded-xl border border-border bg-card px-6 py-12 text-center text-sm text-muted-foreground">
          Belum ada proposal program yang sesuai filter.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPrograms.map((program) => {
            const expanded = Boolean(expandedIds[program.id]);
            const editable = canEditProgramPlan(
              activeYear.status,
              program.approval_status,
              isValidator
            );
            const deletable = canDeleteProgram(
              activeYear.status,
              program.approval_status,
              isHead
            );
            const submittable = canSubmitProgram(
              activeYear.status,
              program.approval_status,
              isValidator
            );
            const reviewable = canReviewProgram(
              activeYear.status,
              program.approval_status,
              isHead
            );
            const reopenable = canReopenProgram(
              activeYear.status,
              program.approval_status,
              isHead
            );
            const isLocked =
              yearLocked || program.approval_status === "approved_locked";

            return (
              <article
                key={program.id}
                className="overflow-hidden rounded-xl border border-border bg-card"
              >
                {/* Program Header */}
                <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleExpand(program.id)}
                        className="inline-flex items-center gap-1.5 text-left font-display text-base font-bold text-foreground hover:text-primary"
                      >
                        {expanded ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                        {program.code && (
                          <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-xs font-semibold text-secondary-foreground">
                            {program.code}
                          </span>
                        )}
                        <span>{program.title}</span>
                      </button>

                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          PROGRAM_APPROVAL_STATUS_CLASSES[
                            program.approval_status
                          ]
                        )}
                      >
                        {isLocked && <Lock className="h-3 w-3" />}
                        {
                          PROGRAM_APPROVAL_STATUS_LABELS[
                            program.approval_status
                          ]
                        }
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span className="font-medium text-brand-text">
                        {program.workstreamCode
                          ? `[${program.workstreamCode}] `
                          : ""}
                        {program.workstreamName}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatDateId(program.start_date)} –{" "}
                        {formatDateId(program.end_date)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                        <Wallet className="h-3.5 w-3.5 text-primary" />
                        {formatIdr(program.budget_plan_total)}
                      </span>
                      <span>
                        {program.kpis.length} KPI · {program.activities.length}{" "}
                        Aktivitas
                      </span>
                    </div>

                    {program.description && (
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        {program.description}
                      </p>
                    )}

                    {/* Revision / Review Note Banner */}
                    {program.review_note &&
                      program.approval_status === "revision_required" && (
                        <div className="mt-2 flex items-start gap-2 rounded-lg border border-warning-border/50 bg-warning-surface px-3 py-2 text-xs text-warning-foreground">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <div>
                            <p className="font-semibold">
                              Catatan Revisi HC Head
                              {program.reviewedByName
                                ? ` (${program.reviewedByName})`
                                : ""}
                              :
                            </p>
                            <p className="mt-0.5">{program.review_note}</p>
                          </div>
                        </div>
                      )}
                  </div>

                  {/* Program Workflow & CRUD Controls */}
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {submittable && (
                      <Button
                        size="sm"
                        onClick={() => handleSubmitProgram(program)}
                        disabled={isPending}
                      >
                        <Send className="h-3.5 w-3.5" />
                        {program.approval_status === "revision_required"
                          ? "Ajukan Ulang"
                          : "Submit Review"}
                      </Button>
                    )}

                    {reviewable && (
                      <>
                        <Button
                          size="sm"
                          onClick={() => openReviewDialog(program, "approve")}
                          disabled={isPending}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Setujui &amp; Kunci
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openReviewDialog(program, "revise")}
                          disabled={isPending}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Minta Revisi
                        </Button>
                      </>
                    )}

                    {reopenable && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openReopenDialog(program)}
                        disabled={isPending}
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Buka Revisi
                      </Button>
                    )}

                    {editable && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8"
                        title="Edit Program"
                        onClick={() => openEditProgram(program)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}

                    {deletable && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        title="Hapus Program"
                        onClick={() => setDeleteProgTarget(program)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>

                {/* Expanded Program Details: Deliverables, KPIs, Activities */}
                {expanded && (
                  <div className="space-y-5 border-t border-border bg-background/50 p-5">
                    {/* Deliverables */}
                    {program.deliverables.length > 0 && (
                      <div className="space-y-1.5">
                        <h4 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
                          Deliverables Utama
                        </h4>
                        <ul className="grid gap-1.5 sm:grid-cols-2">
                          {program.deliverables.map((deliv, idx) => (
                            <li
                              key={`${program.id}-deliv-${idx}`}
                              className="flex items-start gap-2 rounded-md border border-border bg-card px-3 py-2 text-xs text-foreground"
                            >
                              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[10px] font-bold text-brand-text">
                                {idx + 1}
                              </span>
                              <span>{deliv}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* Program KPIs */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <BarChart3 className="h-4 w-4 text-primary" />
                          <h4 className="text-xs font-bold tracking-wide text-foreground uppercase">
                            Program KPIs ({program.kpis.length})
                          </h4>
                        </div>
                        {editable && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => openCreateKpi(program.id)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Tambah KPI
                          </Button>
                        )}
                      </div>

                      {program.kpis.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border bg-card px-4 py-5 text-center text-xs text-muted-foreground">
                          Belum ada KPI untuk program ini.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {program.kpis.map((kpi) => {
                            const monthMap = new Map<number, number>();
                            for (const m of kpi.monthlyEntries) {
                              monthMap.set(m.month, m.target_value);
                            }
                            return (
                              <div
                                key={kpi.id}
                                className="rounded-lg border border-border bg-card p-3.5"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-semibold text-foreground">
                                        {kpi.name}
                                      </span>
                                      <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-secondary-foreground">
                                        {
                                          KPI_FREQUENCY_LABELS[
                                            kpi.tracking_frequency
                                          ]
                                        }
                                      </span>
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                      Target Tahunan:{" "}
                                      <strong className="text-foreground">
                                        {formatNumberId(kpi.target_value)}{" "}
                                        {kpi.unit}
                                      </strong>
                                    </p>
                                  </div>
                                  {editable && (
                                    <div className="flex items-center gap-1">
                                      <Button
                                        size="icon"
                                        variant="ghost"
                                        className="h-7 w-7"
                                        title="Edit KPI"
                                        onClick={() => openEditKpi(kpi)}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </Button>
                                      {isHead && (
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-7 w-7 text-destructive hover:text-destructive"
                                          title="Hapus KPI"
                                          onClick={() => setDeleteKpiTarget(kpi)}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </Button>
                                      )}
                                    </div>
                                  )}
                                </div>

                                {kpi.tracking_frequency === "monthly" && (
                                  <div className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
                                    {MONTH_SHORT_LABELS_ID.map((label, idx) => (
                                      <div
                                        key={`${kpi.id}-m-${idx + 1}`}
                                        className="rounded border border-border bg-background px-2 py-1 text-center"
                                      >
                                        <div className="text-[10px] font-medium text-muted-foreground">
                                          {label}
                                        </div>
                                        <div className="text-[11px] font-semibold text-foreground">
                                          {formatNumberId(
                                            monthMap.get(idx + 1) ?? 0
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Rincian Aktivitas & Budget */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ListChecks className="h-4 w-4 text-primary" />
                          <h4 className="text-xs font-bold tracking-wide text-foreground uppercase">
                            Rincian Aktivitas &amp; Rencana Anggaran (
                            {program.activities.length})
                          </h4>
                        </div>
                        {editable && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-xs"
                            onClick={() => openCreateActivity(program)}
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Tambah Aktivitas
                          </Button>
                        )}
                      </div>

                      {program.activities.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border bg-card px-4 py-5 text-center text-xs text-muted-foreground">
                          Belum ada aktivitas. Tambahkan aktivitas untuk
                          menghitung total anggaran program secara otomatis.
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-border bg-card">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="text-xs">
                                  Aktivitas
                                </TableHead>
                                <TableHead className="text-xs">PIC</TableHead>
                                <TableHead className="text-xs">
                                  Jadwal
                                </TableHead>
                                <TableHead className="text-right text-xs">
                                  Bobot
                                </TableHead>
                                <TableHead className="text-right text-xs">
                                  Budget Plan
                                </TableHead>
                                {editable && (
                                  <TableHead className="w-20 text-right text-xs">
                                    Aksi
                                  </TableHead>
                                )}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {program.activities.map((act) => (
                                <TableRow key={act.id}>
                                  <TableCell className="align-top">
                                    <div className="text-xs font-semibold text-foreground">
                                      {act.title}
                                    </div>
                                    {act.description && (
                                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                                        {act.description}
                                      </div>
                                    )}
                                  </TableCell>
                                  <TableCell className="align-top text-xs">
                                    <div>
                                      {act.picName ?? (
                                        <span className="text-muted-foreground">
                                          Belum ditentukan
                                        </span>
                                      )}
                                    </div>
                                    {act.supervisorName && (
                                      <div className="text-[10px] text-muted-foreground">
                                        Sup: {act.supervisorName}
                                      </div>
                                    )}
                                  </TableCell>
                                  <TableCell className="align-top whitespace-nowrap text-xs text-muted-foreground">
                                    {formatDateId(act.start_date)} –{" "}
                                    {formatDateId(act.due_date)}
                                  </TableCell>
                                  <TableCell className="align-top text-right text-xs font-medium">
                                    {formatNumberId(act.weight)}
                                  </TableCell>
                                  <TableCell className="align-top text-right whitespace-nowrap text-xs font-semibold text-foreground">
                                    {formatIdr(act.budget_plan)}
                                  </TableCell>
                                  {editable && (
                                    <TableCell className="align-top text-right">
                                      <div className="inline-flex items-center gap-1">
                                        <Button
                                          size="icon"
                                          variant="ghost"
                                          className="h-7 w-7"
                                          title="Edit Aktivitas"
                                          onClick={() => openEditActivity(act)}
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </Button>
                                        {isHead && (
                                          <Button
                                            size="icon"
                                            variant="ghost"
                                            className="h-7 w-7 text-destructive hover:text-destructive"
                                            title="Hapus Aktivitas"
                                            onClick={() =>
                                              setDeleteActTarget(act)
                                            }
                                          >
                                            <Trash2 className="h-3.5 w-3.5" />
                                          </Button>
                                        )}
                                      </div>
                                    </TableCell>
                                  )}
                                </TableRow>
                              ))}
                              <TableRow className="bg-brand-tint/60 font-semibold">
                                <TableCell
                                  colSpan={3}
                                  className="text-xs text-brand-text"
                                >
                                  Total Rollup Program (Otomatis dari Aktivitas)
                                </TableCell>
                                <TableCell className="text-right text-xs text-brand-text">
                                  {formatNumberId(
                                    program.activities.reduce(
                                      (s, a) => s + a.weight,
                                      0
                                    )
                                  )}
                                </TableCell>
                                <TableCell className="text-right whitespace-nowrap text-xs text-brand-text">
                                  {formatIdr(program.budget_plan_total)}
                                </TableCell>
                                {editable && <TableCell />}
                              </TableRow>
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Program Create/Edit Dialog */}
      <Dialog open={progOpen} onOpenChange={setProgOpen}>
        {progOpen && (
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingProg
                ? "Edit Proposal Program"
                : "Tambah Proposal Program Tahunan"}
            </DialogTitle>
            <DialogDescription>
              Lengkapi informasi program, deliverables utama, dan jadwal
              pelaksanaan. Total anggaran akan dihitung otomatis dari aktivitas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProgram} className="space-y-4">
            {progError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {progError}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="prog-ws">Workstream *</Label>
                <select
                  id="prog-ws"
                  required
                  value={progWorkstreamId}
                  onChange={(e) => setProgWorkstreamId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <option value="" disabled>
                    Pilih workstream...
                  </option>
                  {workstreams.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.code ? `[${ws.code}] ` : ""}
                      {ws.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prog-code">Kode (Opsional)</Label>
                <Input
                  id="prog-code"
                  placeholder="PRG-01"
                  value={progCode}
                  onChange={(e) => setProgCode(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prog-title">Judul Program *</Label>
              <Input
                id="prog-title"
                required
                placeholder="Contoh: Penyusunan Competency Matrix & Career Path"
                value={progTitle}
                onChange={(e) => setProgTitle(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="prog-start">Tanggal Mulai *</Label>
                <Input
                  id="prog-start"
                  type="date"
                  required
                  value={progStartDate}
                  onChange={(e) => setProgStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="prog-end">Tanggal Selesai *</Label>
                <Input
                  id="prog-end"
                  type="date"
                  required
                  value={progEndDate}
                  onChange={(e) => setProgEndDate(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prog-desc">Deskripsi Program</Label>
              <Textarea
                id="prog-desc"
                rows={3}
                placeholder="Latar belakang, tujuan, dan ruang lingkup program..."
                value={progDesc}
                onChange={(e) => setProgDesc(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prog-deliv">
                Deliverables Utama (1 baris per item)
              </Label>
              <Textarea
                id="prog-deliv"
                rows={3}
                placeholder={
                  "Dokumen Kamus Kompetensi\nMatriks Level Jabatan\nSosialisasi ke Seluruh Kepala Divisi"
                }
                value={progDeliverablesText}
                onChange={(e) => setProgDeliverablesText(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setProgOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan Program
              </Button>
            </DialogFooter>
          </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Program Delete Dialog */}
      <Dialog
        open={Boolean(deleteProgTarget)}
        onOpenChange={(open) => !open && setDeleteProgTarget(null)}
      >
        {deleteProgTarget && (
          <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Program?</DialogTitle>
            <DialogDescription>
              Program &ldquo;{deleteProgTarget?.title}&rdquo; beserta seluruh
              KPI dan aktivitas di dalamnya akan dihapus permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteProgTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteProgram}
              disabled={isPending}
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Hapus Program
            </Button>
          </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Review Program Dialog (HC Head) */}
      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => !open && setReviewTarget(null)}
      >
        {reviewTarget && (
          <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {reviewDecision === "approve"
                ? "Setujui & Kunci Program"
                : "Kembalikan Program untuk Revisi"}
            </DialogTitle>
            <DialogDescription>
              {reviewDecision === "approve"
                ? `Program "${reviewTarget?.title}" akan berstatus Disetujui & Terkunci (approved_locked). Rencana KPI, aktivitas, dan anggaran tidak dapat diubah lagi.`
                : `Berikan catatan revisi yang jelas agar tim dapat memperbaiki program "${reviewTarget?.title}" dan mengajukannya ulang.`}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitReview} className="space-y-4">
            {reviewError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {reviewError}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="review-note">
                {reviewDecision === "revise"
                  ? "Catatan Revisi *"
                  : "Catatan Persetujuan (Opsional)"}
              </Label>
              <Textarea
                id="review-note"
                rows={3}
                required={reviewDecision === "revise"}
                placeholder={
                  reviewDecision === "revise"
                    ? "Contoh: Mohon sesuaikan target KPI bulanan Q2 dan rincian budget pelatihan."
                    : "Opsional: catatan tambahan dari HC Head..."
                }
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReviewTarget(null)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant={reviewDecision === "revise" ? "destructive" : "default"}
                disabled={isPending}
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                {reviewDecision === "approve"
                  ? "Setujui & Kunci"
                  : "Kembalikan untuk Revisi"}
              </Button>
            </DialogFooter>
          </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Reopen Approved Program Dialog (HC Head, only when year unlocked) */}
      <Dialog
        open={Boolean(reopenTarget)}
        onOpenChange={(open) => !open && setReopenTarget(null)}
      >
        {reopenTarget && (
          <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Buka Program untuk Revisi?</DialogTitle>
            <DialogDescription>
              Program &ldquo;{reopenTarget?.title}&rdquo; akan dikembalikan dari{" "}
              <strong>approved_locked</strong> ke{" "}
              <strong>revision_required</strong>. Alasan dicatat ke audit log.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleReopenProgram} className="space-y-4">
            {reopenError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {reopenError}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="reopen-reason">Alasan Pembukaan Revisi *</Label>
              <Textarea
                id="reopen-reason"
                rows={3}
                required
                placeholder="Minimal 5 karakter..."
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReopenTarget(null)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Buka Revisi
              </Button>
            </DialogFooter>
          </form>
          </DialogContent>
        )}
      </Dialog>

      {/* KPI Create/Edit Dialog */}
      <Dialog open={kpiOpen} onOpenChange={setKpiOpen}>
        {kpiOpen && (
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingKpi ? "Edit KPI Program" : "Tambah KPI Program"}
            </DialogTitle>
            <DialogDescription>
              Pilih frekuensi pengukuran Bulanan (dengan target Jan–Des) atau
              Tahunan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveKpi} className="space-y-4">
            {kpiError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {kpiError}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="kpi-name">Nama KPI *</Label>
              <Input
                id="kpi-name"
                required
                placeholder="Contoh: Rasio Pemenuhan Posisi Kritis Tepat Waktu"
                value={kpiName}
                onChange={(e) => setKpiName(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="kpi-freq">Frekuensi *</Label>
                <select
                  id="kpi-freq"
                  value={kpiFrequency}
                  onChange={(e) =>
                    setKpiFrequency(e.target.value as HcKpiFrequency)
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <option value="monthly">Bulanan (Monthly)</option>
                  <option value="annual">Tahunan (Annual)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kpi-unit">Satuan *</Label>
                <Input
                  id="kpi-unit"
                  required
                  placeholder="%, hari, dokumen, orang"
                  value={kpiUnit}
                  onChange={(e) => setKpiUnit(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="kpi-target">Target Tahunan *</Label>
                <Input
                  id="kpi-target"
                  type="number"
                  step="any"
                  min={0}
                  required
                  value={kpiTarget}
                  onChange={(e) => setKpiTarget(e.target.value)}
                />
              </div>
            </div>

            {kpiFrequency === "monthly" && (
              <div className="space-y-2.5 rounded-lg border border-border bg-background p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label className="text-xs font-semibold">
                    Target Bulanan (Jan – Des)
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px]"
                      onClick={fillMonthlySameAsTarget}
                    >
                      Samakan Semua
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px]"
                      onClick={fillMonthlySplitEvenly}
                    >
                      Bagi Rata ÷ 12
                    </Button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {MONTH_SHORT_LABELS_ID.map((label, idx) => (
                    <div key={`month-input-${idx + 1}`} className="space-y-1">
                      <label
                        htmlFor={`kpi-m-${idx + 1}`}
                        className="text-[11px] font-medium text-muted-foreground"
                      >
                        {label}
                      </label>
                      <Input
                        id={`kpi-m-${idx + 1}`}
                        type="number"
                        step="any"
                        min={0}
                        className="h-8 text-xs"
                        value={kpiMonthlyTargets[idx] ?? "0"}
                        onChange={(e) => {
                          const next = [...kpiMonthlyTargets];
                          next[idx] = e.target.value;
                          setKpiMonthlyTargets(next);
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setKpiOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan KPI
              </Button>
            </DialogFooter>
          </form>
          </DialogContent>
        )}
      </Dialog>

      {/* KPI Delete Dialog */}
      <Dialog
        open={Boolean(deleteKpiTarget)}
        onOpenChange={(open) => !open && setDeleteKpiTarget(null)}
      >
        {deleteKpiTarget && (
          <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus KPI Program?</DialogTitle>
            <DialogDescription>
              KPI &ldquo;{deleteKpiTarget?.name}&rdquo; beserta target
              bulanannya akan dihapus.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteKpiTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteKpi}
              disabled={isPending}
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Hapus
            </Button>
          </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      {/* Activity Create/Edit Dialog */}
      <Dialog open={actOpen} onOpenChange={setActOpen}>
        {actOpen && (
          <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingAct ? "Edit Aktivitas Program" : "Tambah Aktivitas Program"}
            </DialogTitle>
            <DialogDescription>
              Tentukan PIC dari anggota tim HC, jadwal, bobot progres, dan
              rencana anggaran aktivitas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveActivity} className="space-y-4">
            {actError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {actError}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="act-title">Nama Aktivitas *</Label>
              <Input
                id="act-title"
                required
                placeholder="Contoh: Workshop Penyusunan Kamus Kompetensi"
                value={actTitle}
                onChange={(e) => setActTitle(e.target.value)}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="act-pic">PIC (Tim HC)</Label>
                <select
                  id="act-pic"
                  value={actPicId}
                  onChange={(e) => setActPicId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <option value="">— Belum Ditentukan —</option>
                  {hcMembers.map((m) => (
                    <option key={m.profileId} value={m.profileId}>
                      {m.fullName} ({HC_ROLE_LABELS[m.hcRole]})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="act-sup">Supervisor / Validator</Label>
                <select
                  id="act-sup"
                  value={actSupId}
                  onChange={(e) => setActSupId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <option value="">— Opsional —</option>
                  {validatorMembers.map((m) => (
                    <option key={m.profileId} value={m.profileId}>
                      {m.fullName} ({HC_ROLE_LABELS[m.hcRole]})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="act-start">Tanggal Mulai *</Label>
                <Input
                  id="act-start"
                  type="date"
                  required
                  value={actStartDate}
                  onChange={(e) => setActStartDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="act-due">Tenggat (Due Date) *</Label>
                <Input
                  id="act-due"
                  type="date"
                  required
                  value={actDueDate}
                  onChange={(e) => setActDueDate(e.target.value)}
                />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="act-weight">Bobot Progres *</Label>
                <Input
                  id="act-weight"
                  type="number"
                  step="any"
                  min={0.01}
                  max={1000}
                  required
                  value={actWeight}
                  onChange={(e) => setActWeight(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="act-budget">Rencana Budget (IDR) *</Label>
                <Input
                  id="act-budget"
                  type="number"
                  step="1000"
                  min={0}
                  required
                  value={actBudgetPlan}
                  onChange={(e) => setActBudgetPlan(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="act-desc">Deskripsi Aktivitas</Label>
              <Textarea
                id="act-desc"
                rows={2}
                placeholder="Catatan singkat pelaksanaan aktivitas..."
                value={actDesc}
                onChange={(e) => setActDesc(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setActOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan Aktivitas
              </Button>
            </DialogFooter>
          </form>
          </DialogContent>
        )}
      </Dialog>

      {/* Activity Delete Dialog */}
      <Dialog
        open={Boolean(deleteActTarget)}
        onOpenChange={(open) => !open && setDeleteActTarget(null)}
      >
        {deleteActTarget && (
          <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Aktivitas?</DialogTitle>
            <DialogDescription>
              Aktivitas &ldquo;{deleteActTarget?.title}&rdquo; akan dihapus dan
              total anggaran program akan dihitung ulang otomatis.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteActTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteActivity}
              disabled={isPending}
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Hapus
            </Button>
          </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
