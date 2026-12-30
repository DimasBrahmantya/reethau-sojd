"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  ClipboardList,
  Compass,
  LineChart,
  Loader2,
  X,
} from "lucide-react";
import { createCorrectiveActionAction } from "@/actions/hc-reviews";
import { HcExportButtons } from "@/components/hc/hc-export-buttons";
import { HcCorrectiveActionsTab } from "@/components/hc/reviews/hc-corrective-actions-tab";
import {
  HcMonthlyReviewTab,
  type PrefillCorrectiveActionPayload,
} from "@/components/hc/reviews/hc-monthly-review-tab";
import { HcQuarterlyReviewTab } from "@/components/hc/reviews/hc-quarterly-review-tab";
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
import { getQuarterFromMonth } from "@/lib/hc/kpi-status";
import type { HcReviewsWorkspaceData } from "@/lib/queries/hc-reviews";
import { cn } from "@/lib/utils/cn";
import type {
  HcCorrectiveActionType,
  HcCorrectiveTriggerStatus,
} from "@/types/database";

export type ReviewsWorkspaceTab = "monthly" | "actions" | "quarterly";

interface HcReviewsWorkspaceProps {
  data: HcReviewsWorkspaceData;
  currentUserId: string;
  isValidator: boolean;
  isHead: boolean;
  initialTab?: ReviewsWorkspaceTab;
  initialMonth: number;
  initialQuarter?: 1 | 2 | 3 | 4;
}

function getDefaultDeadlineIso(): string {
  const date = new Date();
  date.setDate(date.getDate() + 14);
  return date.toISOString().slice(0, 10);
}

export function HcReviewsWorkspace({
  data,
  currentUserId,
  isValidator,
  isHead,
  initialTab = "monthly",
  initialMonth,
  initialQuarter,
}: HcReviewsWorkspaceProps) {
  const router = useRouter();
  const {
    planningYears,
    activeYear,
    hcMembers,
    workstreams,
    programs,
    kpis,
    monthlyReviews,
    correctiveActions,
    quarterlyReviews,
  } = data;

  const [activeTab, setActiveTab] = useState<ReviewsWorkspaceTab>(initialTab);
  const [selectedMonth, setSelectedMonth] = useState<number>(initialMonth);
  const [selectedQuarter, setSelectedQuarter] = useState<1 | 2 | 3 | 4>(
    initialQuarter ?? getQuarterFromMonth(initialMonth)
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Create Corrective Action dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [caActionType, setCaActionType] =
    useState<HcCorrectiveActionType>("recovery");
  const [caTriggerStatus, setCaTriggerStatus] =
    useState<HcCorrectiveTriggerStatus>("at_risk");
  const [caProgramId, setCaProgramId] = useState<string>("");
  const [caKpiId, setCaKpiId] = useState<string>("");
  const [caMonthlyReviewId, setCaMonthlyReviewId] = useState<string | null>(
    null
  );
  const [caIssueDescription, setCaIssueDescription] = useState<string>("");
  const [caActionPlan, setCaActionPlan] = useState<string>("");
  const [caOwnerProfileId, setCaOwnerProfileId] = useState<string>(
    hcMembers[0]?.profileId ?? ""
  );
  const [caDeadline, setCaDeadline] = useState<string>(getDefaultDeadlineIso);
  const [caError, setCaError] = useState<string | null>(null);
  const [isCreatingAction, setIsCreatingAction] = useState(false);

  const openActionsCount = useMemo(
    () => correctiveActions.filter((a) => a.status !== "closed").length,
    [correctiveActions]
  );

  const kpisForSelectedProgram = useMemo(() => {
    if (!caProgramId) return kpis;
    return kpis.filter((k) => k.program_id === caProgramId);
  }, [kpis, caProgramId]);

  function openCreateDialogGeneric(defaultType: HcCorrectiveActionType) {
    setCaActionType(defaultType);
    setCaTriggerStatus(defaultType === "escalation" ? "critical" : "at_risk");
    setCaProgramId(programs[0]?.id ?? "");
    setCaKpiId("");
    setCaMonthlyReviewId(
      monthlyReviews.find((r) => r.month === selectedMonth)?.id ?? null
    );
    setCaIssueDescription("");
    setCaActionPlan("");
    setCaOwnerProfileId(hcMembers[0]?.profileId ?? "");
    setCaDeadline(getDefaultDeadlineIso());
    setCaError(null);
    setCreateDialogOpen(true);
  }

  function openCreateDialogFromKpi(payload: PrefillCorrectiveActionPayload) {
    setCaActionType(payload.actionType);
    setCaTriggerStatus(payload.triggerStatus);
    setCaProgramId(payload.programId);
    setCaKpiId(payload.kpiId);
    setCaMonthlyReviewId(payload.monthlyReviewId);
    setCaIssueDescription(payload.issueDescription);
    setCaActionPlan("");
    setCaOwnerProfileId(hcMembers[0]?.profileId ?? "");
    setCaDeadline(getDefaultDeadlineIso());
    setCaError(null);
    setCreateDialogOpen(true);
  }

  async function handleCreateCorrectiveAction(e: React.FormEvent) {
    e.preventDefault();
    if (!activeYear) return;

    setIsCreatingAction(true);
    setCaError(null);

    const res = await createCorrectiveActionAction({
      planningYearId: activeYear.id,
      monthlyReviewId: caMonthlyReviewId,
      programId: caProgramId || null,
      kpiId: caKpiId || null,
      actionType: caActionType,
      triggerStatus: caTriggerStatus,
      issueDescription: caIssueDescription,
      actionPlan: caActionPlan,
      ownerProfileId: caOwnerProfileId,
      deadline: caDeadline,
    });

    setIsCreatingAction(false);

    if (!res.success) {
      setCaError(res.error);
      return;
    }

    setCreateDialogOpen(false);
    setActiveTab("actions");
    setFeedback({
      type: "success",
      text: res.message ?? "Corrective action berhasil dibuat.",
    });
  }
  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Monthly & Quarterly Review"
        subtitle="Konsolidasi KPI, Recovery Action, Escalation ke HC Head, dan Evaluasi Strategis Kuartalan"
        actions={
          planningYears.length > 0 && activeYear ? (
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="reviews-year-select"
                className="hidden text-xs font-medium text-muted-foreground sm:inline"
              >
                Tahun:
              </label>
              <select
                id="reviews-year-select"
                value={activeYear.id}
                onChange={(e) => {
                  router.push(`/hc/reviews?yearId=${e.target.value}`);
                }}
                className="h-8 rounded-md border border-input bg-card px-2.5 text-xs font-semibold text-foreground"
              >
                {planningYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.year} — {y.title}
                  </option>
                ))}
              </select>
              <HcExportButtons
                type={
                  activeTab === "quarterly"
                    ? "quarterly_review"
                    : "monthly_review"
                }
                planningYearId={activeYear.id}
                month={selectedMonth}
                quarter={selectedQuarter}
                pdfLabel={
                  activeTab === "quarterly"
                    ? `PDF Q${selectedQuarter}`
                    : "PDF Review"
                }
                xlsxLabel={
                  activeTab === "quarterly"
                    ? `Excel Q${selectedQuarter}`
                    : "Excel Review"
                }
                onSuccess={(text) => setFeedback({ type: "success", text })}
                onError={(text) => setFeedback({ type: "error", text })}
              />
            </div>
          ) : null
        }
      />

      <div className="mx-auto w-full max-w-[1188px] space-y-6 px-6 py-7 xl:px-8">
        {feedback && (
          <div
            role="status"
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
              className="rounded p-0.5 hover:bg-black/5"
              aria-label="Tutup notifikasi"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {!activeYear ? (
          <section className="rounded-xl border border-border bg-card p-10 text-center">
            <CalendarRange className="mx-auto h-10 w-10 text-muted-foreground/60" />
            <h2 className="mt-3 font-display text-base font-bold text-foreground">
              Belum Ada Tahun Perencanaan HC
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
              Buat tahun perencanaan dan program terlebih dahulu di halaman
              Annual Planning untuk memulai review KPI bulanan dan kuartalan.
            </p>
            <div className="mt-4">
              <Link
                href="/hc/planning"
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-brand-dark"
              >
                Buka Annual Planning
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* 3 Main Tabs */}
            <nav
              aria-label="Navigasi Review HC"
              className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border bg-card p-1.5"
            >
              <button
                type="button"
                onClick={() => setActiveTab("monthly")}
                className={cn(
                  "inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors sm:flex-none",
                  activeTab === "monthly"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <LineChart className="h-4 w-4" />
                Monthly Review
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("actions")}
                className={cn(
                  "inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors sm:flex-none",
                  activeTab === "actions"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <ClipboardList className="h-4 w-4" />
                Corrective &amp; Recovery Actions
                {openActionsCount > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                      activeTab === "actions"
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-danger-soft text-danger-title"
                    )}
                  >
                    {openActionsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("quarterly")}
                className={cn(
                  "inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold transition-colors sm:flex-none",
                  activeTab === "quarterly"
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                <Compass className="h-4 w-4" />
                Quarterly Strategic Review (Q1–Q4)
              </button>
            </nav>

            {activeTab === "monthly" && (
              <HcMonthlyReviewTab
                activeYear={activeYear}
                workstreams={workstreams}
                kpis={kpis}
                monthlyReviews={monthlyReviews}
                selectedMonth={selectedMonth}
                onSelectMonth={setSelectedMonth}
                isValidator={isValidator}
                isHead={isHead}
                onFeedback={setFeedback}
                onCreateActionFromKpi={openCreateDialogFromKpi}
              />
            )}

            {activeTab === "actions" && (
              <HcCorrectiveActionsTab
                actions={correctiveActions}
                hcMembers={hcMembers}
                currentUserId={currentUserId}
                isValidator={isValidator}
                isHead={isHead}
                onOpenCreateDialog={openCreateDialogGeneric}
                onFeedback={setFeedback}
              />
            )}

            {activeTab === "quarterly" && (
              <HcQuarterlyReviewTab
                activeYear={activeYear}
                workstreams={workstreams}
                programs={programs}
                kpis={kpis}
                correctiveActions={correctiveActions}
                quarterlyReviews={quarterlyReviews}
                selectedQuarter={selectedQuarter}
                onSelectQuarter={setSelectedQuarter}
                isHead={isHead}
                onFeedback={setFeedback}
              />
            )}
          </>
        )}
      </div>

      {/* Shared Create Recovery Action / Escalation Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {caActionType === "escalation"
                ? "Buat Escalation to HC Head (Critical)"
                : "Buat Recovery Action (At Risk)"}
            </DialogTitle>
            <DialogDescription>
              {caActionType === "escalation"
                ? "KPI berstatus Critical dieskalasi ke HC Head dengan penunjukan Action Owner dan Deadline."
                : "Tentukan rencana pemulihan, Action Owner dari tim HC, dan Deadline penyelesaian."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateCorrectiveAction} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ca-type">Tipe Aksi</Label>
                <select
                  id="ca-type"
                  value={caActionType}
                  onChange={(e) => {
                    const nextType = e.target.value as HcCorrectiveActionType;
                    setCaActionType(nextType);
                    setCaTriggerStatus(
                      nextType === "escalation" ? "critical" : "at_risk"
                    );
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="recovery">Recovery Action (At Risk)</option>
                  <option value="escalation">
                    Escalation to HC Head (Critical)
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ca-trigger">Status Pemicu</Label>
                <select
                  id="ca-trigger"
                  value={caTriggerStatus}
                  onChange={(e) =>
                    setCaTriggerStatus(
                      e.target.value as HcCorrectiveTriggerStatus
                    )
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="at_risk">At Risk</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ca-program">Program Terkait</Label>
                <select
                  id="ca-program"
                  value={caProgramId}
                  onChange={(e) => {
                    setCaProgramId(e.target.value);
                    setCaKpiId("");
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="">-- Pilih Program (Opsional) --</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code ? `${p.code} — ` : ""}
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ca-kpi">KPI Terkait</Label>
                <select
                  id="ca-kpi"
                  value={caKpiId}
                  onChange={(e) => setCaKpiId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                >
                  <option value="">-- Pilih KPI (Opsional) --</option>
                  {kpisForSelectedProgram.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ca-issue">
                Deskripsi Deviasi / Isu{" "}
                <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="ca-issue"
                rows={2}
                value={caIssueDescription}
                onChange={(e) => setCaIssueDescription(e.target.value)}
                placeholder="Jelaskan deviasi target atau kendala utama..."
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ca-plan">
                Rencana Aksi Perbaikan{" "}
                <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="ca-plan"
                rows={3}
                value={caActionPlan}
                onChange={(e) => setCaActionPlan(e.target.value)}
                placeholder="Langkah konkret pemulihan agar KPI kembali On Track..."
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ca-owner">
                  Action Owner (Tim HC){" "}
                  <span className="text-destructive">*</span>
                </Label>
                <select
                  id="ca-owner"
                  value={caOwnerProfileId}
                  onChange={(e) => setCaOwnerProfileId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                  required
                >
                  <option value="" disabled>
                    Pilih anggota HC...
                  </option>
                  {hcMembers.map((m) => (
                    <option key={m.profileId} value={m.profileId}>
                      {m.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ca-deadline">
                  Deadline <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="ca-deadline"
                  type="date"
                  value={caDeadline}
                  onChange={(e) => setCaDeadline(e.target.value)}
                  required
                />
              </div>
            </div>

            {caError && (
              <p className="rounded-md bg-danger-soft px-3 py-2 text-xs font-medium text-danger-title">
                {caError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateDialogOpen(false)}
                disabled={isCreatingAction}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant={caActionType === "escalation" ? "destructive" : "default"}
                disabled={isCreatingAction}
              >
                {isCreatingAction && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                {caActionType === "escalation"
                  ? "Kirim Eskalasi ke HC Head"
                  : "Buat Recovery Action"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
