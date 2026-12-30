"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Save,
  Settings,
  ShieldAlert,
} from "lucide-react";
import {
  upsertKpiMonthlyActualAction,
  upsertMonthlyReviewAction,
} from "@/actions/hc-reviews";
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
  deriveOverallReviewStatus,
  evaluateKpiForMonth,
  PERFORMANCE_STATUS_CLASSES,
  PERFORMANCE_STATUS_LABELS,
  summarizeKpiStatuses,
  type KpiEvaluationResult,
  type KpiThresholds,
} from "@/lib/hc/kpi-status";
import {
  formatNumberId,
  KPI_FREQUENCY_LABELS,
  MONTH_FULL_LABELS_ID,
  MONTH_SHORT_LABELS_ID,
} from "@/lib/hc/planning-rules";
import type {
  HcMonthlyReviewWithActor,
  HcReviewKpiItem,
} from "@/lib/queries/hc-reviews";
import { cn } from "@/lib/utils/cn";
import { formatDateTimeId } from "@/lib/utils/format";
import type {
  HcCorrectiveActionType,
  HcCorrectiveTriggerStatus,
  HcPerformanceStatus,
  HcPlanningYearRow,
} from "@/types/database";

export interface PrefillCorrectiveActionPayload {
  actionType: HcCorrectiveActionType;
  triggerStatus: HcCorrectiveTriggerStatus;
  programId: string;
  kpiId: string;
  monthlyReviewId: string | null;
  issueDescription: string;
}

interface HcMonthlyReviewTabProps {
  activeYear: HcPlanningYearRow;
  workstreams: Array<{ id: string; code: string | null; name: string }>;
  kpis: HcReviewKpiItem[];
  monthlyReviews: HcMonthlyReviewWithActor[];
  selectedMonth: number;
  onSelectMonth: (month: number) => void;
  isValidator: boolean;
  isHead: boolean;
  onFeedback: (feedback: { type: "success" | "error"; text: string }) => void;
  onCreateActionFromKpi: (payload: PrefillCorrectiveActionPayload) => void;
}

interface EvaluatedKpiRow {
  kpi: HcReviewKpiItem;
  entryNotes: string | null;
  hasEntryForMonth: boolean;
  evaluation: KpiEvaluationResult;
}

export function HcMonthlyReviewTab({
  activeYear,
  workstreams,
  kpis,
  monthlyReviews,
  selectedMonth,
  onSelectMonth,
  isValidator,
  isHead,
  onFeedback,
  onCreateActionFromKpi,
}: HcMonthlyReviewTabProps) {
  const [workstreamFilter, setWorkstreamFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | HcPerformanceStatus
  >("all");

  const [editingRow, setEditingRow] = useState<EvaluatedKpiRow | null>(null);
  const [actualInput, setActualInput] = useState<string>("0");
  const [monthlyTargetInput, setMonthlyTargetInput] = useState<string>("0");
  const [entryNotesInput, setEntryNotesInput] = useState<string>("");
  const [isSavingActual, setIsSavingActual] = useState(false);
  const [actualFormError, setActualFormError] = useState<string | null>(null);

  const currentMonthlyReview = useMemo(
    () => monthlyReviews.find((r) => r.month === selectedMonth) ?? null,
    [monthlyReviews, selectedMonth]
  );

  const thresholds: KpiThresholds = useMemo(
    () => ({
      onTrackMinPct: activeYear.on_track_min_pct,
      atRiskMinPct: activeYear.at_risk_min_pct,
    }),
    [activeYear.on_track_min_pct, activeYear.at_risk_min_pct]
  );

  const evaluatedRows = useMemo<EvaluatedKpiRow[]>(() => {
    return kpis.map((kpi) => {
      const exactEntry = kpi.monthlyEntries.find(
        (e) => e.month === selectedMonth
      );

      let targetValue = kpi.target_value;
      let actualValue = 0;

      if (kpi.tracking_frequency === "monthly") {
        targetValue = exactEntry ? exactEntry.target_value : kpi.target_value;
        actualValue = exactEntry ? exactEntry.actual_value : 0;
      } else {
        const priorEntries = kpi.monthlyEntries
          .filter((e) => e.month <= selectedMonth)
          .sort((a, b) => b.month - a.month);
        targetValue = kpi.target_value;
        actualValue =
          exactEntry?.actual_value ??
          priorEntries[0]?.actual_value ??
          kpi.actual_value;
      }

      const evaluation = evaluateKpiForMonth({
        trackingFrequency: kpi.tracking_frequency,
        month: selectedMonth,
        targetValue,
        actualValue,
        thresholds,
      });

      return {
        kpi,
        entryNotes: exactEntry?.notes ?? null,
        hasEntryForMonth: Boolean(exactEntry),
        evaluation,
      };
    });
  }, [kpis, selectedMonth, thresholds]);

  const kpiSummary = useMemo(
    () => summarizeKpiStatuses(evaluatedRows.map((r) => r.evaluation.status)),
    [evaluatedRows]
  );

  const overallStatus = useMemo(
    () =>
      deriveOverallReviewStatus(evaluatedRows.map((r) => r.evaluation.status)),
    [evaluatedRows]
  );

  const filteredRows = useMemo(() => {
    return evaluatedRows.filter((row) => {
      if (
        workstreamFilter !== "all" &&
        row.kpi.workstreamId !== workstreamFilter
      ) {
        return false;
      }
      if (statusFilter !== "all" && row.evaluation.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [evaluatedRows, workstreamFilter, statusFilter]);

  function openEditActual(row: EvaluatedKpiRow) {
    setEditingRow(row);
    const actualVal =
      row.evaluation.trackingFrequency === "annual"
        ? row.evaluation.ytdActualValue
        : row.evaluation.actualValue;
    const targetVal =
      row.evaluation.trackingFrequency === "monthly"
        ? row.evaluation.targetValue
        : row.evaluation.annualTargetValue;
    setActualInput(String(actualVal));
    setMonthlyTargetInput(String(targetVal));
    setEntryNotesInput(row.entryNotes ?? "");
    setActualFormError(null);
  }

  async function handleSaveActual(e: React.FormEvent) {
    e.preventDefault();
    if (!editingRow) return;

    const actualNum = Number(actualInput);
    const targetNum = Number(monthlyTargetInput);

    if (!Number.isFinite(actualNum) || actualNum < 0) {
      setActualFormError("Nilai realisasi harus berupa angka >= 0.");
      return;
    }

    if (
      editingRow.kpi.tracking_frequency === "monthly" &&
      (!Number.isFinite(targetNum) || targetNum < 0)
    ) {
      setActualFormError("Target bulanan harus berupa angka >= 0.");
      return;
    }

    setIsSavingActual(true);
    setActualFormError(null);

    const res = await upsertKpiMonthlyActualAction({
      planningYearId: activeYear.id,
      kpiId: editingRow.kpi.id,
      month: selectedMonth,
      targetValue:
        editingRow.kpi.tracking_frequency === "monthly" ? targetNum : undefined,
      actualValue: actualNum,
      notes: entryNotesInput,
    });

    setIsSavingActual(false);

    if (!res.success) {
      setActualFormError(res.error);
      return;
    }

    setEditingRow(null);
    onFeedback({
      type: "success",
      text: res.data ? `${res.message ?? "Realisasi KPI disimpan."} Status: ${PERFORMANCE_STATUS_LABELS[res.data.status]} (${formatNumberId(res.data.achievementPct)}%).` : (res.message ?? "Realisasi KPI disimpan."),
    });
  }

  const monthLabel = MONTH_FULL_LABELS_ID[selectedMonth - 1];
  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-foreground">
              Pilih Bulan Review — {activeYear.year}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Threshold aktif: On Track &ge; {activeYear.on_track_min_pct}%, At
              Risk {activeYear.at_risk_min_pct}%–
              {Number((activeYear.on_track_min_pct - 0.01).toFixed(2))}%,
              Critical &lt; {activeYear.at_risk_min_pct}%.
            </p>
          </div>
          {isHead && (
            <Link
              href={`/hc/settings?yearId=${activeYear.id}`}
              className="inline-flex h-8 items-center gap-1.5 self-start rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <Settings className="h-3.5 w-3.5" />
              Atur Threshold KPI
            </Link>
          )}
        </div>

        <div className="mt-4 grid grid-cols-4 gap-1.5 sm:grid-cols-6 lg:grid-cols-12">
          {MONTH_SHORT_LABELS_ID.map((label, idx) => {
            const monthNum = idx + 1;
            const isSelected = monthNum === selectedMonth;
            const savedReview = monthlyReviews.find(
              (r) => r.month === monthNum
            );
            return (
              <button
                key={label}
                type="button"
                onClick={() => onSelectMonth(monthNum)}
                className={cn(
                  "flex flex-col items-center justify-center rounded-lg border px-2 py-2 text-xs font-semibold transition-colors",
                  isSelected
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : "border-border bg-background text-foreground hover:bg-secondary"
                )}
              >
                <span>{label}</span>
                {savedReview && (
                  <span
                    className={cn(
                      "mt-1 h-1.5 w-1.5 rounded-full",
                      isSelected
                        ? "bg-primary-foreground"
                        : savedReview.overall_status === "critical"
                          ? "bg-destructive"
                          : savedReview.overall_status === "at_risk"
                            ? "bg-warning"
                            : "bg-primary"
                    )}
                    title={`Tersimpan (${PERFORMANCE_STATUS_LABELS[savedReview.overall_status]})`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Total KPI ({monthLabel})
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-foreground">
            {kpiSummary.total}
          </p>
        </div>
        <div className="rounded-xl border border-brand-muted bg-brand-tint p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-brand-text">On Track</p>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold text-brand-text">
            {kpiSummary.onTrack}
          </p>
        </div>
        <div className="rounded-xl border border-warning-border/40 bg-warning-surface p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-warning-foreground">
              At Risk
            </p>
            <AlertTriangle className="h-4 w-4 text-warning" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold text-warning-foreground">
            {kpiSummary.atRisk}
          </p>
        </div>
        <div className="rounded-xl border border-danger-border bg-danger-soft p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-danger-title">Critical</p>
            <AlertOctagon className="h-4 w-4 text-destructive" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold text-danger-title">
            {kpiSummary.critical}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Status Konsolidasi
          </p>
          <div className="mt-2">
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold",
                PERFORMANCE_STATUS_CLASSES[overallStatus]
              )}
            >
              {PERFORMANCE_STATUS_LABELS[overallStatus]}
            </span>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card">
        <div className="flex flex-col gap-3 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-foreground">
              Konsolidasi Target vs Actual KPI — {monthLabel} {activeYear.year}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              KPI Bulanan dibandingkan terhadap target bulan berjalan; KPI
              Tahunan dibandingkan terhadap target pro-rata YTD ({selectedMonth}
              /12) dan target tahunan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter Workstream"
              value={workstreamFilter}
              onChange={(e) => setWorkstreamFilter(e.target.value)}
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="all">Semua Workstream</option>
              {workstreams.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.code ? `${ws.code} — ` : ""}
                  {ws.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter Status KPI"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | HcPerformanceStatus)
              }
              className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
            >
              <option value="all">Semua Status</option>
              <option value="on_track">On Track</option>
              <option value="at_risk">At Risk</option>
              <option value="critical">Critical</option>
            </select>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            {kpis.length === 0
              ? "Belum ada KPI program pada tahun perencanaan ini. Tambahkan KPI di halaman Annual Planning."
              : "Tidak ada KPI yang sesuai dengan filter yang dipilih."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/50 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">Program &amp; KPI</th>
                  <th className="px-3 py-3">Frekuensi</th>
                  <th className="px-3 py-3 text-right">Target</th>
                  <th className="px-3 py-3 text-right">Actual</th>
                  <th className="px-3 py-3 text-right">Capaian &amp; Deviasi</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredRows.map((row) => {
                  const { kpi, evaluation } = row;
                  const isAnnual = evaluation.trackingFrequency === "annual";
                  const deviationVal = isAnnual
                    ? evaluation.proRataDeviationValue
                    : evaluation.deviationValue;

                  return (
                    <tr
                      key={kpi.id}
                      className="transition-colors hover:bg-secondary/30"
                    >
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-foreground">
                          {kpi.name}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {kpi.programCode ? `${kpi.programCode} · ` : ""}
                          {kpi.programTitle} ({kpi.workstreamName})
                        </div>
                        {row.entryNotes && (
                          <p className="mt-1 text-[11px] italic text-muted-foreground">
                            Catatan: {row.entryNotes}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <span className="inline-flex rounded-md border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                          {KPI_FREQUENCY_LABELS[kpi.tracking_frequency]}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-right align-top">
                        {isAnnual ? (
                          <div>
                            <div className="font-semibold text-foreground">
                              {formatNumberId(evaluation.proRataTargetValue)}{" "}
                              {kpi.unit}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Pro-rata YTD · Target Tahun:{" "}
                              {formatNumberId(evaluation.annualTargetValue)}{" "}
                              {kpi.unit}
                            </div>
                          </div>
                        ) : (
                          <div className="font-semibold text-foreground">
                            {formatNumberId(evaluation.targetValue)} {kpi.unit}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right align-top">
                        <div className="font-semibold text-foreground">
                          {formatNumberId(
                            isAnnual
                              ? evaluation.ytdActualValue
                              : evaluation.actualValue
                          )}{" "}
                          {kpi.unit}
                        </div>
                        {isAnnual && (
                          <div className="text-[11px] text-muted-foreground">
                            {formatNumberId(evaluation.annualAchievementPct)}%
                            dr target tahun
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right align-top">
                        <div className="font-bold text-foreground">
                          {formatNumberId(evaluation.achievementPct)}%
                        </div>
                        <div
                          className={cn(
                            "text-[11px] font-medium",
                            deviationVal < 0
                              ? "text-destructive"
                              : "text-brand-text"
                          )}
                        >
                          {deviationVal >= 0 ? "+" : ""}
                          {formatNumberId(deviationVal)} {kpi.unit} (
                          {evaluation.deviationPct >= 0 ? "+" : ""}
                          {formatNumberId(evaluation.deviationPct)}%)
                        </div>
                      </td>
                      <td className="px-3 py-3.5 align-top">
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            PERFORMANCE_STATUS_CLASSES[evaluation.status]
                          )}
                        >
                          {PERFORMANCE_STATUS_LABELS[evaluation.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right align-top">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {isValidator && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2.5 text-[11px]"
                              onClick={() => openEditActual(row)}
                            >
                              <Edit3 className="mr-1 h-3 w-3" />
                              Realisasi
                            </Button>
                          )}
                          {isValidator && evaluation.status === "at_risk" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 border-warning-border/60 bg-warning-surface px-2.5 text-[11px] text-warning-foreground hover:bg-warning-soft"
                              onClick={() =>
                                onCreateActionFromKpi({
                                  actionType: "recovery",
                                  triggerStatus: "at_risk",
                                  programId: kpi.program_id,
                                  kpiId: kpi.id,
                                  monthlyReviewId:
                                    currentMonthlyReview?.id ?? null,
                                  issueDescription: `KPI "${kpi.name}" (${monthLabel} ${activeYear.year}) berstatus At Risk dengan capaian ${formatNumberId(evaluation.achievementPct)}%.`,
                                })
                              }
                            >
                              <Plus className="mr-1 h-3 w-3" />
                              Recovery Action
                            </Button>
                          )}
                          {isValidator && evaluation.status === "critical" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              className="h-7 px-2.5 text-[11px]"
                              onClick={() =>
                                onCreateActionFromKpi({
                                  actionType: "escalation",
                                  triggerStatus: "critical",
                                  programId: kpi.program_id,
                                  kpiId: kpi.id,
                                  monthlyReviewId:
                                    currentMonthlyReview?.id ?? null,
                                  issueDescription: `KPI "${kpi.name}" (${monthLabel} ${activeYear.year}) berstatus Critical dengan capaian ${formatNumberId(evaluation.achievementPct)}%. Memerlukan eskalasi ke HC Head.`,
                                })
                              }
                            >
                              <ShieldAlert className="mr-1 h-3 w-3" />
                              Eskalasi HC Head
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <MonthlyReviewNotesForm
        key={`${activeYear.id}:${selectedMonth}`}
        planningYearId={activeYear.id}
        planningYear={activeYear.year}
        selectedMonth={selectedMonth}
        monthLabel={monthLabel}
        currentMonthlyReview={currentMonthlyReview}
        isValidator={isValidator}
        onFeedback={onFeedback}
      />

      <Dialog
        open={Boolean(editingRow)}
        onOpenChange={(open) => {
          if (!open) setEditingRow(null);
        }}
      >
        {editingRow && (
          <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Input Realisasi KPI — {monthLabel} {activeYear.year}
            </DialogTitle>
            <DialogDescription>
              {editingRow?.kpi.name} ({editingRow?.kpi.programTitle})
            </DialogDescription>
          </DialogHeader>

          {editingRow && (
            <form onSubmit={handleSaveActual} className="space-y-4">
              {editingRow.kpi.tracking_frequency === "monthly" ? (
                <div className="space-y-1.5">
                  <Label htmlFor="kpi-monthly-target">
                    Target Bulan {monthLabel} ({editingRow.kpi.unit})
                  </Label>
                  <Input
                    id="kpi-monthly-target"
                    type="number"
                    step="any"
                    min="0"
                    value={monthlyTargetInput}
                    onChange={(e) => setMonthlyTargetInput(e.target.value)}
                    required
                  />
                </div>
              ) : (
                <div className="rounded-lg border border-border bg-secondary/50 p-3 text-xs text-muted-foreground">
                  KPI Tahunan · Target Tahun:{" "}
                  <span className="font-semibold text-foreground">
                    {formatNumberId(editingRow.kpi.target_value)}{" "}
                    {editingRow.kpi.unit}
                  </span>{" "}
                  · Target Pro-rata YTD ({selectedMonth}/12):{" "}
                  <span className="font-semibold text-foreground">
                    {formatNumberId(
                      editingRow.evaluation.trackingFrequency === "annual"
                        ? editingRow.evaluation.proRataTargetValue
                        : editingRow.kpi.target_value
                    )}{" "}
                    {editingRow.kpi.unit}
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="kpi-actual-value">
                  {editingRow.kpi.tracking_frequency === "annual"
                    ? `Realisasi Kumulatif YTD s.d. ${monthLabel}`
                    : `Realisasi Bulan ${monthLabel}`}{" "}
                  ({editingRow.kpi.unit}){" "}
                  <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="kpi-actual-value"
                  type="number"
                  step="any"
                  min="0"
                  value={actualInput}
                  onChange={(e) => setActualInput(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="kpi-entry-notes">Catatan (Opsional)</Label>
                <Textarea
                  id="kpi-entry-notes"
                  rows={2}
                  value={entryNotesInput}
                  onChange={(e) => setEntryNotesInput(e.target.value)}
                  placeholder="Sumber data atau catatan realisasi bulan ini..."
                />
              </div>

              {actualFormError && (
                <p className="rounded-md bg-danger-soft px-3 py-2 text-xs font-medium text-danger-title">
                  {actualFormError}
                </p>
              )}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditingRow(null)}
                  disabled={isSavingActual}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isSavingActual}>
                  {isSavingActual && (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  )}
                  Simpan Realisasi
                </Button>
              </DialogFooter>
            </form>
          )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}

interface MonthlyReviewNotesFormProps {
  planningYearId: string;
  planningYear: number;
  selectedMonth: number;
  monthLabel: string;
  currentMonthlyReview: HcMonthlyReviewWithActor | null;
  isValidator: boolean;
  onFeedback: (feedback: { type: "success" | "error"; text: string }) => void;
}

function MonthlyReviewNotesForm({
  planningYearId,
  planningYear,
  selectedMonth,
  monthLabel,
  currentMonthlyReview,
  isValidator,
  onFeedback,
}: MonthlyReviewNotesFormProps) {
  const [reviewSummary, setReviewSummary] = useState<string>(
    currentMonthlyReview?.summary ?? ""
  );
  const [deviationsNotes, setDeviationsNotes] = useState<string>(
    currentMonthlyReview?.deviations_notes ?? ""
  );
  const [isSavingReview, setIsSavingReview] = useState(false);

  async function handleSaveMonthlyReview(e: React.FormEvent) {
    e.preventDefault();
    setIsSavingReview(true);

    const res = await upsertMonthlyReviewAction({
      planningYearId,
      month: selectedMonth,
      summary: reviewSummary,
      deviationsNotes,
    });

    setIsSavingReview(false);

    if (!res.success) {
      onFeedback({ type: "error", text: res.error });
      return;
    }

    onFeedback({
      type: "success",
      text:
        res.message ??
        `Ringkasan Monthly Review ${monthLabel} ${planningYear} berhasil disimpan.`,
    });
  }

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-sm font-bold text-foreground">
            Ringkasan Monthly Review — {monthLabel} {planningYear}
          </h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Dokumentasikan capaian bulanan, identifikasi deviasi utama, dan
            risiko yang perlu ditindaklanjuti.
          </p>
        </div>
        {currentMonthlyReview?.reviewed_at && (
          <div className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-[11px] text-secondary-foreground">
            <Calendar className="h-3.5 w-3.5" />
            Terakhir diperbarui oleh {currentMonthlyReview.reviewedByName} pada{" "}
            {formatDateTimeId(currentMonthlyReview.reviewed_at)}
          </div>
        )}
      </div>

      <form onSubmit={handleSaveMonthlyReview} className="mt-4 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="monthly-summary">
            Ringkasan Review Bulanan <span className="text-destructive">*</span>
          </Label>
          <Textarea
            id="monthly-summary"
            rows={3}
            value={reviewSummary}
            onChange={(e) => setReviewSummary(e.target.value)}
            disabled={!isValidator || isSavingReview}
            placeholder="Tuliskan ringkasan kinerja HC bulan ini, pencapaian utama, dan status program..."
            required
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="monthly-deviations">
            Catatan Deviasi &amp; Risiko Teridentifikasi
          </Label>
          <Textarea
            id="monthly-deviations"
            rows={3}
            value={deviationsNotes}
            onChange={(e) => setDeviationsNotes(e.target.value)}
            disabled={!isValidator || isSavingReview}
            placeholder="Catat akar masalah KPI At Risk/Critical, hambatan eksekusi, dan rencana mitigasi..."
          />
        </div>

        {isValidator ? (
          <div className="flex items-center justify-end">
            <Button type="submit" disabled={isSavingReview}>
              {isSavingReview ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-1.5 h-4 w-4" />
              )}
              Simpan Monthly Review ({monthLabel})
            </Button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Hanya HC Head atau HC Supervisor yang dapat menyimpan ringkasan
            Monthly Review.
          </p>
        )}
      </form>
    </section>
  );
}
