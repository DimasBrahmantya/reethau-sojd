"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  History,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Settings,
  ShieldAlert,
  Trash2,
  Unlock,
  Wallet,
  X,
} from "lucide-react";
import {
  createPlanningYearAction,
  deletePlanningYearAction,
  lockPlanningYearAction,
  unlockPlanningYearAction,
  updatePlanningYearAction,
} from "@/actions/hc-planning";
import { HcExportButtons } from "@/components/hc/hc-export-buttons";
import { HcProgramsSection } from "@/components/hc/planning/hc-programs-section";
import { HcStrategySection } from "@/components/hc/planning/hc-strategy-section";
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
import {
  canEditPlanningYearStructure,
  canLockPlanningYear,
  canUnlockPlanningYear,
  formatIdr,
  isPlanningYearLocked,
  PLANNING_YEAR_STATUS_CLASSES,
  PLANNING_YEAR_STATUS_LABELS,
} from "@/lib/hc/planning-rules";
import type { HcPlanningWorkspaceData } from "@/lib/queries/hc-planning";
import { cn } from "@/lib/utils/cn";
import { formatDateTimeId } from "@/lib/utils/format";

interface HcPlanningWorkspaceProps {
  data: HcPlanningWorkspaceData;
  isHead: boolean;
  isValidator: boolean;
}

type PlanningTab = "strategy" | "programs" | "audit";

const AUDIT_ACTION_LABELS: Record<string, string> = {
  create_planning_year: "Buat Tahun Perencanaan",
  lock_plan: "Kunci Annual Work Plan",
  unlock_plan: "Buka Kunci Annual Work Plan",
  update_kpi_thresholds: "Ubah Threshold KPI",
  submit_program: "Submit Proposal Program",
  resubmit_program: "Ajukan Ulang Program",
  approve_program: "Setujui & Kunci Program",
  request_program_revision: "Minta Revisi Program",
  reopen_program: "Buka Kembali Program",
};

export function HcPlanningWorkspace({
  data,
  isHead,
  isValidator,
}: HcPlanningWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<PlanningTab>("programs");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const {
    planningYears,
    activeYear,
    objectives,
    workstreams,
    programs,
    hcMembers,
    recentAuditLogs,
  } = data;

  // Create Planning Year Dialog
  const [createYearOpen, setCreateYearOpen] = useState(false);
  const [newYearNum, setNewYearNum] = useState(() =>
    String(new Date().getFullYear())
  );
  const [newYearTitle, setNewYearTitle] = useState("");
  const [newYearStrategy, setNewYearStrategy] = useState("");
  const [createYearError, setCreateYearError] = useState<string | null>(null);

  // Edit Strategy Dialog
  const [editYearOpen, setEditYearOpen] = useState(false);
  const [editYearTitle, setEditYearTitle] = useState("");
  const [editYearStrategy, setEditYearStrategy] = useState("");
  const [editYearError, setEditYearError] = useState<string | null>(null);

  // Delete Draft Year Dialog
  const [deleteYearOpen, setDeleteYearOpen] = useState(false);

  // Lock / Unlock Dialogs
  const [lockDialogOpen, setLockDialogOpen] = useState(false);
  const [unlockDialogOpen, setUnlockDialogOpen] = useState(false);
  const [unlockReason, setUnlockReason] = useState("");
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const totalPrograms = programs.length;
    const approvedPrograms = programs.filter(
      (p) => p.approval_status === "approved_locked"
    ).length;
    const submittedPrograms = programs.filter(
      (p) => p.approval_status === "submitted"
    ).length;
    const revisionPrograms = programs.filter(
      (p) => p.approval_status === "revision_required"
    ).length;
    const totalKpis = programs.reduce((s, p) => s + p.kpis.length, 0);
    const totalActivities = programs.reduce(
      (s, p) => s + p.activities.length,
      0
    );
    const totalBudgetPlan = programs.reduce(
      (s, p) => s + p.budget_plan_total,
      0
    );

    return {
      totalPrograms,
      approvedPrograms,
      submittedPrograms,
      revisionPrograms,
      totalKpis,
      totalActivities,
      totalBudgetPlan,
    };
  }, [programs]);

  const isYearLocked = activeYear
    ? isPlanningYearLocked(activeYear.status)
    : false;
  const canEditStructure = activeYear
    ? canEditPlanningYearStructure(activeYear.status, isHead)
    : false;
  const lockCheck = activeYear
    ? canLockPlanningYear(
        activeYear.status,
        programs.map((p) => p.approval_status),
        isHead
      )
    : { allowed: false, reason: undefined };
  const canUnlock = activeYear
    ? canUnlockPlanningYear(activeYear.status, isHead)
    : false;

  function handleYearChange(nextYearId: string) {
    router.push(`/hc/planning?yearId=${nextYearId}`);
  }

  function openCreateYearDialog() {
    const maxYear = planningYears[0]?.year ?? new Date().getFullYear() - 1;
    const suggested = maxYear + 1;
    setNewYearNum(String(suggested));
    setNewYearTitle(`HC Annual Work Plan ${suggested}`);
    setNewYearStrategy("");
    setCreateYearError(null);
    setCreateYearOpen(true);
  }

  function handleCreateYear(e: React.FormEvent) {
    e.preventDefault();
    setCreateYearError(null);
    startTransition(async () => {
      const result = await createPlanningYearAction({
        year: Number(newYearNum),
        title: newYearTitle,
        strategySummary: newYearStrategy || null,
      });
      if (!result.success) {
        setCreateYearError(result.error);
        return;
      }
      setCreateYearOpen(false);
      setFeedback({
        type: "success",
        text: result.message ?? "Tahun perencanaan berhasil dibuat.",
      });
      if (result.data?.id) {
        router.push(`/hc/planning?yearId=${result.data.id}`);
      }
    });
  }

  function openEditYearDialog() {
    if (!activeYear) return;
    setEditYearTitle(activeYear.title);
    setEditYearStrategy(activeYear.strategy_summary ?? "");
    setEditYearError(null);
    setEditYearOpen(true);
  }

  function handleEditYear(e: React.FormEvent) {
    e.preventDefault();
    if (!activeYear) return;
    setEditYearError(null);
    startTransition(async () => {
      const result = await updatePlanningYearAction({
        id: activeYear.id,
        title: editYearTitle,
        strategySummary: editYearStrategy || null,
      });
      if (!result.success) {
        setEditYearError(result.error);
        return;
      }
      setEditYearOpen(false);
      setFeedback({
        type: "success",
        text: result.message ?? "Strategi HC diperbarui.",
      });
    });
  }

  function handleDeleteYear() {
    if (!activeYear) return;
    startTransition(async () => {
      const result = await deletePlanningYearAction({ id: activeYear.id });
      setDeleteYearOpen(false);
      if (!result.success) {
        setFeedback({ type: "error", text: result.error });
        return;
      }
      setFeedback({
        type: "success",
        text: result.message ?? "Tahun perencanaan dihapus.",
      });
      router.push("/hc/planning");
    });
  }

  function handleLockYear() {
    if (!activeYear) return;
    startTransition(async () => {
      const result = await lockPlanningYearAction({
        planningYearId: activeYear.id,
      });
      setLockDialogOpen(false);
      if (!result.success) {
        setFeedback({ type: "error", text: result.error });
        return;
      }
      setFeedback({
        type: "success",
        text: result.message ?? "Annual Work Plan resmi dikunci.",
      });
    });
  }

  function handleUnlockYear(e: React.FormEvent) {
    e.preventDefault();
    if (!activeYear) return;
    setUnlockError(null);
    startTransition(async () => {
      const result = await unlockPlanningYearAction({
        planningYearId: activeYear.id,
        reason: unlockReason,
      });
      if (!result.success) {
        setUnlockError(result.error);
        return;
      }
      setUnlockDialogOpen(false);
      setUnlockReason("");
      setFeedback({
        type: "success",
        text: result.message ?? "Kunci Annual Work Plan berhasil dibuka.",
      });
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Annual Planning HC"
        subtitle="Penyusunan Strategi, Objectives, Workstreams, Program Proposal, KPI, Budget & Lock Baseline"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {planningYears.length > 0 && activeYear && (
              <select
                aria-label="Pilih Tahun Perencanaan"
                value={activeYear.id}
                onChange={(e) => handleYearChange(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-xs font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {planningYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    Tahun {y.year} — {PLANNING_YEAR_STATUS_LABELS[y.status]}
                  </option>
                ))}
              </select>
            )}

            {activeYear && (
              <HcExportButtons
                type="annual_work_plan"
                planningYearId={activeYear.id}
                pdfLabel="PDF Work Plan"
                xlsxLabel="Excel Work Plan"
                onSuccess={(text) => setFeedback({ type: "success", text })}
                onError={(text) => setFeedback({ type: "error", text })}
              />
            )}

            {isHead && (
              <Button size="sm" variant="outline" onClick={openCreateYearDialog}>
                <Plus className="h-3.5 w-3.5" />
                Tahun Baru
              </Button>
            )}

            {isHead && activeYear && !isYearLocked && (
              <Button
                size="sm"
                onClick={() => setLockDialogOpen(true)}
                disabled={!lockCheck.allowed || isPending}
                title={lockCheck.reason}
              >
                <Lock className="h-3.5 w-3.5" />
                Lock Work Plan
              </Button>
            )}

            {canUnlock && activeYear && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setUnlockReason("");
                  setUnlockError(null);
                  setUnlockDialogOpen(true);
                }}
                disabled={isPending}
              >
                <Unlock className="h-3.5 w-3.5" />
                Unlock Plan
              </Button>
            )}
          </div>
        }
      />

      <div className="mx-auto w-full max-w-[1188px] space-y-6 px-6 py-7 xl:px-8">
        {/* Feedback Banner */}
        {feedback && (
          <div
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium",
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
              className="rounded p-0.5 opacity-70 hover:opacity-100"
              aria-label="Tutup notifikasi"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Empty State: No Planning Year */}
        {!activeYear ? (
          <section className="rounded-xl border border-border bg-card p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-primary">
              <CalendarRange className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-foreground">
              Belum Ada Tahun Perencanaan HC
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
              {isHead
                ? "Mulai siklus perencanaan tahunan HC dengan membuat Planning Year pertama beserta ringkasan strategi HC."
                : "HC Head belum membuat tahun perencanaan aktif. Hubungi HC Head untuk memulai siklus perencanaan tahunan."}
            </p>
            {isHead && (
              <div className="mt-5">
                <Button onClick={openCreateYearDialog}>
                  <Plus className="h-4 w-4" />
                  Buat Planning Year Pertama
                </Button>
              </div>
            )}
          </section>
        ) : (
          <>
            {/* Locked Baseline Banner */}
            {isYearLocked && (
              <div className="flex flex-col gap-3 rounded-xl border border-brand-muted bg-brand-soft px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-brand-text" />
                  <div className="space-y-0.5 text-xs text-brand-text">
                    <p className="font-bold">
                      Annual Work Plan {activeYear.year} Berstatus{" "}
                      {PLANNING_YEAR_STATUS_LABELS[activeYear.status]}
                    </p>
                    <p>
                      Seluruh rencana strategi, objective, workstream, program,
                      target KPI, dan anggaran terkunci sebagai baseline resmi.
                      {activeYear.locked_at && (
                        <>
                          {" "}
                          Dikunci pada {formatDateTimeId(activeYear.locked_at)}.
                        </>
                      )}
                    </p>
                  </div>
                </div>
                {canUnlock && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0 bg-card"
                    onClick={() => {
                      setUnlockReason("");
                      setUnlockError(null);
                      setUnlockDialogOpen(true);
                    }}
                  >
                    <Unlock className="h-3.5 w-3.5" />
                    Buka Kunci (Audit)
                  </Button>
                )}
              </div>
            )}

            {/* HC Strategy Header Card */}
            <section className="rounded-xl border border-border bg-card p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-brand-dark px-2.5 py-0.5 font-display text-xs font-bold text-white">
                      {activeYear.year}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        PLANNING_YEAR_STATUS_CLASSES[activeYear.status]
                      )}
                    >
                      {isYearLocked && <Lock className="h-3 w-3" />}
                      {PLANNING_YEAR_STATUS_LABELS[activeYear.status]}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      Threshold KPI: On Track ≥ {activeYear.on_track_min_pct}% ·
                      At Risk ≥ {activeYear.at_risk_min_pct}%
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-foreground">
                    {activeYear.title}
                  </h2>
                  <p className="max-w-3xl text-xs leading-relaxed whitespace-pre-line text-muted-foreground">
                    {activeYear.strategy_summary ||
                      "Ringkasan HC Strategy belum diisi."}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {isHead && (
                    <Link
                      href={`/hc/settings?yearId=${activeYear.id}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Threshold KPI
                    </Link>
                  )}
                  {canEditStructure && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={openEditYearDialog}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Strategi
                    </Button>
                  )}
                  {isHead && activeYear.status === "draft" && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      title="Hapus Planning Year Draft"
                      onClick={() => setDeleteYearOpen(true)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Lock Readiness Hint for HC Head */}
              {isHead && !isYearLocked && lockCheck.reason && (
                <div className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
                  <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-warning" />
                  <span>
                    Syarat Lock Annual Work Plan: {lockCheck.reason}
                  </span>
                </div>
              )}
            </section>

            {/* Summary Metrics Strip */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>Objectives &amp; Workstreams</span>
                  <FolderKanban className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-2 font-display text-2xl font-bold text-foreground">
                  {objectives.length}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    obj
                  </span>{" "}
                  · {workstreams.length}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    ws
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>Proposal Program</span>
                  <ClipboardList className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-2 font-display text-2xl font-bold text-foreground">
                  {stats.approvedPrograms}/{stats.totalPrograms}{" "}
                  <span className="text-xs font-medium text-brand-text">
                    disetujui
                  </span>
                </div>
                {(stats.submittedPrograms > 0 || stats.revisionPrograms > 0) && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    {stats.submittedPrograms} menunggu review ·{" "}
                    {stats.revisionPrograms} perlu revisi
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>KPI &amp; Aktivitas</span>
                  <BarChart3 className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-2 font-display text-2xl font-bold text-foreground">
                  {stats.totalKpis}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    KPI
                  </span>{" "}
                  · {stats.totalActivities}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    akt
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                  <span>Total Budget Plan</span>
                  <Wallet className="h-4 w-4 text-primary" />
                </div>
                <div className="mt-2 truncate font-display text-xl font-bold text-foreground">
                  {formatIdr(stats.totalBudgetPlan)}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Auto-rollup dari seluruh aktivitas
                </p>
              </div>
            </section>

            {/* Section Tabs */}
            <div className="flex flex-wrap items-center gap-1 border-b border-border">
              <button
                type="button"
                onClick={() => setActiveTab("programs")}
                className={cn(
                  "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors",
                  activeTab === "programs"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <ClipboardList className="h-3.5 w-3.5" />
                Program, KPI &amp; Aktivitas ({programs.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("strategy")}
                className={cn(
                  "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors",
                  activeTab === "strategy"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <FolderKanban className="h-3.5 w-3.5" />
                Objectives &amp; Workstreams ({objectives.length + workstreams.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("audit")}
                className={cn(
                  "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors",
                  activeTab === "audit"
                    ? "border-primary text-primary"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <History className="h-3.5 w-3.5" />
                Riwayat Audit ({recentAuditLogs.length})
              </button>
            </div>

            {/* Tab Contents */}
            {activeTab === "strategy" && (
              <HcStrategySection
                planningYearId={activeYear.id}
                objectives={objectives}
                workstreams={workstreams}
                canEditStructure={canEditStructure}
                isYearLocked={isYearLocked}
                onFeedback={setFeedback}
              />
            )}

            {activeTab === "programs" && (
              <HcProgramsSection
                activeYear={activeYear}
                workstreams={workstreams}
                programs={programs}
                hcMembers={hcMembers}
                isHead={isHead}
                isValidator={isValidator}
                onFeedback={setFeedback}
              />
            )}

            {activeTab === "audit" && (
              <section className="overflow-hidden rounded-xl border border-border bg-card">
                <div className="border-b border-border px-5 py-4">
                  <h3 className="font-display text-sm font-bold text-foreground">
                    Log Audit Perencanaan Tahun {activeYear.year}
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Catatan append-only untuk persetujuan program, revisi, dan
                    lock/unlock Annual Work Plan.
                  </p>
                </div>
                {recentAuditLogs.length === 0 ? (
                  <div className="px-5 py-10 text-center text-xs text-muted-foreground">
                    Belum ada riwayat audit untuk tahun perencanaan ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="text-xs">Waktu</TableHead>
                          <TableHead className="text-xs">Aksi</TableHead>
                          <TableHead className="text-xs">Aktor</TableHead>
                          <TableHead className="text-xs">Catatan / Alasan</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {recentAuditLogs.map((log) => (
                          <TableRow key={log.id}>
                            <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                              {formatDateTimeId(log.created_at)}
                            </TableCell>
                            <TableCell className="text-xs font-semibold text-foreground">
                              {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                            </TableCell>
                            <TableCell className="text-xs text-foreground">
                              {log.actorName}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {log.note ?? "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* Create Planning Year Dialog */}
      <Dialog open={createYearOpen} onOpenChange={setCreateYearOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Buat Planning Year Baru</DialogTitle>
            <DialogDescription>
              Inisiasi siklus perencanaan tahunan HC beserta judul dan ringkasan
              strategi utama.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateYear} className="space-y-4">
            {createYearError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {createYearError}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="py-year">Tahun *</Label>
                <Input
                  id="py-year"
                  type="number"
                  min={2020}
                  max={2100}
                  required
                  value={newYearNum}
                  onChange={(e) => setNewYearNum(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="py-title">Judul Perencanaan *</Label>
                <Input
                  id="py-title"
                  required
                  placeholder="HC Annual Work Plan 2027"
                  value={newYearTitle}
                  onChange={(e) => setNewYearTitle(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="py-strategy">Ringkasan HC Strategy</Label>
              <Textarea
                id="py-strategy"
                rows={4}
                placeholder="Visi, fokus strategis, dan tema utama Human Capital tahun ini..."
                value={newYearStrategy}
                onChange={(e) => setNewYearStrategy(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateYearOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Buat Tahun Perencanaan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Planning Year Strategy Dialog */}
      <Dialog open={editYearOpen} onOpenChange={setEditYearOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Edit Strategi Tahun {activeYear?.year}
            </DialogTitle>
            <DialogDescription>
              Perbarui judul dan ringkasan strategi HC sebelum Annual Work Plan
              dikunci.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEditYear} className="space-y-4">
            {editYearError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {editYearError}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="edit-py-title">Judul Perencanaan *</Label>
              <Input
                id="edit-py-title"
                required
                value={editYearTitle}
                onChange={(e) => setEditYearTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-py-strategy">Ringkasan HC Strategy</Label>
              <Textarea
                id="edit-py-strategy"
                rows={4}
                value={editYearStrategy}
                onChange={(e) => setEditYearStrategy(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditYearOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan Perubahan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Draft Year Dialog */}
      <Dialog open={deleteYearOpen} onOpenChange={setDeleteYearOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Tahun Perencanaan {activeYear?.year}?</DialogTitle>
            <DialogDescription>
              Hanya tahun berstatus Draft tanpa program yang dapat dihapus.
              Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteYearOpen(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteYear}
              disabled={isPending}
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Hapus Tahun
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Lock Annual Work Plan Dialog */}
      <Dialog open={lockDialogOpen} onOpenChange={setLockDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Kunci Annual Work Plan {activeYear?.year}?
            </DialogTitle>
            <DialogDescription>
              Setelah dikunci, seluruh Objectives, Workstreams, Program, Target
              KPI, dan Rencana Anggaran ({formatIdr(stats.totalBudgetPlan)})
              menjadi baseline resmi (read-only) dan tercatat di audit log.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setLockDialogOpen(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button onClick={handleLockYear} disabled={isPending}>
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Konfirmasi &amp; Kunci Baseline
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Unlock Annual Work Plan Dialog (Audit Reason Mandatory) */}
      <Dialog open={unlockDialogOpen} onOpenChange={setUnlockDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Buka Kunci Annual Work Plan {activeYear?.year}
            </DialogTitle>
            <DialogDescription>
              Khusus HC Head / Superadmin. Status tahun perencanaan akan kembali
              ke <strong>Dalam Review</strong>. Alasan pembukaan kunci wajib
              diisi untuk jejak audit.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUnlockYear} className="space-y-4">
            {unlockError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {unlockError}
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="unlock-reason">Alasan Pembukaan Kunci *</Label>
              <Textarea
                id="unlock-reason"
                rows={3}
                required
                placeholder="Contoh: Penyesuaian anggaran Q3 sesuai arahan Direksi pada Rapat Komite."
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setUnlockDialogOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Buka Kunci &amp; Catat Audit
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
