"use client";

import { useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  Loader2,
  Save,
  ShieldCheck,
} from "lucide-react";
import { upsertQuarterlyReviewAction } from "@/actions/hc-reviews";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  evaluateKpiForMonth,
  getQuarterMonths,
  round2,
  summarizeKpiStatuses,
  type KpiThresholds,
} from "@/lib/hc/kpi-status";
import {
  formatIdr,
  formatNumberId,
  MONTH_SHORT_LABELS_ID,
} from "@/lib/hc/planning-rules";
import type {
  HcCorrectiveActionDetailed,
  HcQuarterlyReviewWithActor,
  HcReviewKpiItem,
  HcReviewProgramSummary,
} from "@/lib/queries/hc-reviews";
import { cn } from "@/lib/utils/cn";
import { formatDateTimeId } from "@/lib/utils/format";
import type { HcPlanningYearRow } from "@/types/database";

interface HcQuarterlyReviewTabProps {
  activeYear: HcPlanningYearRow;
  workstreams: Array<{ id: string; code: string | null; name: string }>;
  programs: HcReviewProgramSummary[];
  kpis: HcReviewKpiItem[];
  correctiveActions: HcCorrectiveActionDetailed[];
  quarterlyReviews: HcQuarterlyReviewWithActor[];
  selectedQuarter: 1 | 2 | 3 | 4;
  onSelectQuarter: (quarter: 1 | 2 | 3 | 4) => void;
  isHead: boolean;
  onFeedback: (feedback: { type: "success" | "error"; text: string }) => void;
}

const QUARTER_OPTIONS: Array<{
  quarter: 1 | 2 | 3 | 4;
  label: string;
  range: string;
}> = [
  { quarter: 1, label: "Q1", range: "Jan – Mar" },
  { quarter: 2, label: "Q2", range: "Apr – Jun" },
  { quarter: 3, label: "Q3", range: "Jul – Sep" },
  { quarter: 4, label: "Q4", range: "Okt – Des" },
];

export function HcQuarterlyReviewTab({
  activeYear,
  workstreams,
  programs,
  kpis,
  correctiveActions,
  quarterlyReviews,
  selectedQuarter,
  onSelectQuarter,
  isHead,
  onFeedback,
}: HcQuarterlyReviewTabProps) {
  const currentReview = useMemo(
    () => quarterlyReviews.find((r) => r.quarter === selectedQuarter) ?? null,
    [quarterlyReviews, selectedQuarter]
  );

  const reviewSyncKey = `${activeYear.id}:${selectedQuarter}:${currentReview?.updated_at ?? ""}`;
  const [syncedReviewKey, setSyncedReviewKey] = useState(reviewSyncKey);
  const [strategicSummary, setStrategicSummary] = useState<string>(
    currentReview?.strategic_summary ?? ""
  );
  const [priorityUpdates, setPriorityUpdates] = useState<string>(
    currentReview?.priority_updates ?? ""
  );
  const [nextCycleNotes, setNextCycleNotes] = useState<string>(
    currentReview?.next_cycle_notes ?? ""
  );
  const [isSaving, setIsSaving] = useState(false);

  if (syncedReviewKey !== reviewSyncKey) {
    setSyncedReviewKey(reviewSyncKey);
    setStrategicSummary(currentReview?.strategic_summary ?? "");
    setPriorityUpdates(currentReview?.priority_updates ?? "");
    setNextCycleNotes(currentReview?.next_cycle_notes ?? "");
  }

  const quarterMonths = getQuarterMonths(selectedQuarter);
  const endMonth = quarterMonths[2];

  const thresholds: KpiThresholds = useMemo(
    () => ({
      onTrackMinPct: activeYear.on_track_min_pct,
      atRiskMinPct: activeYear.at_risk_min_pct,
    }),
    [activeYear.on_track_min_pct, activeYear.at_risk_min_pct]
  );

  const snapshot = useMemo(() => {
    const statuses = kpis.map((kpi) => {
      const exactEntry = kpi.monthlyEntries.find((e) => e.month === endMonth);
      let targetValue = kpi.target_value;
      let actualValue = 0;

      if (kpi.tracking_frequency === "monthly") {
        targetValue = exactEntry ? exactEntry.target_value : kpi.target_value;
        actualValue = exactEntry ? exactEntry.actual_value : 0;
      } else {
        const prior = kpi.monthlyEntries
          .filter((e) => e.month <= endMonth)
          .sort((a, b) => b.month - a.month);
        targetValue = kpi.target_value;
        actualValue =
          exactEntry?.actual_value ?? prior[0]?.actual_value ?? kpi.actual_value;
      }

      return evaluateKpiForMonth({
        trackingFrequency: kpi.tracking_frequency,
        month: endMonth,
        targetValue,
        actualValue,
        thresholds,
      }).status;
    });

    const kpiSummary = summarizeKpiStatuses(statuses);

    const avgProgress =
      programs.length > 0
        ? round2(
            programs.reduce((sum, p) => sum + p.progressPct, 0) /
              programs.length
          )
        : 0;

    const budgetPlan = round2(
      programs.reduce((sum, p) => sum + p.budgetPlanTotal, 0)
    );
    const budgetActual = round2(
      programs.reduce((sum, p) => sum + p.budgetActualTotal, 0)
    );
    const absorptionPct =
      budgetPlan > 0 ? round2((budgetActual / budgetPlan) * 100) : 0;

    const openActions = correctiveActions.filter((a) => a.status !== "closed");
    const escalatedActions = openActions.filter(
      (a) => a.status === "escalated" || a.escalated_to_hc_head
    );

    const wsRows = workstreams.map((ws) => {
      const wsPrograms = programs.filter((p) => p.workstreamId === ws.id);
      const wsProgress =
        wsPrograms.length > 0
          ? round2(
              wsPrograms.reduce((sum, p) => sum + p.progressPct, 0) /
                wsPrograms.length
            )
          : 0;
      const wsPlan = round2(
        wsPrograms.reduce((sum, p) => sum + p.budgetPlanTotal, 0)
      );
      const wsActual = round2(
        wsPrograms.reduce((sum, p) => sum + p.budgetActualTotal, 0)
      );
      const wsAbsorption =
        wsPlan > 0 ? round2((wsActual / wsPlan) * 100) : 0;
      return {
        ...ws,
        programCount: wsPrograms.length,
        avgProgress: wsProgress,
        budgetPlan: wsPlan,
        budgetActual: wsActual,
        absorptionPct: wsAbsorption,
      };
    });

    return {
      kpiSummary,
      avgProgress,
      budgetPlan,
      budgetActual,
      absorptionPct,
      openActionsCount: openActions.length,
      escalatedActionsCount: escalatedActions.length,
      wsRows,
    };
  }, [kpis, endMonth, thresholds, programs, correctiveActions, workstreams]);

  async function handleSaveQuarterlyReview(e: React.FormEvent) {
    e.preventDefault();
    setIsSaving(true);

    const res = await upsertQuarterlyReviewAction({
      planningYearId: activeYear.id,
      quarter: selectedQuarter,
      strategicSummary,
      priorityUpdates,
      nextCycleNotes,
    });

    setIsSaving(false);
    if (!res.success) {
      onFeedback({ type: "error", text: res.error });
      return;
    }

    onFeedback({
      type: "success",
      text:
        res.message ??
        `Quarterly Strategic Review Q${selectedQuarter} berhasil disimpan.`,
    });
  }

  return (
    <div className="space-y-6">
      {/* Quarter Selector */}
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-sm font-bold text-foreground">
              Quarterly Strategic Review — {activeYear.year}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Evaluasi capaian strategis per kuartal, keputusan penyesuaian
              prioritas, dan masukan untuk siklus perencanaan berikutnya.
            </p>
          </div>
          {!isHead && (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-[11px] font-medium text-secondary-foreground">
              <ShieldCheck className="h-3.5 w-3.5" />
              Mode Baca (Hanya HC Head yang dapat menyimpan)
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {QUARTER_OPTIONS.map((opt) => {
            const isSelected = opt.quarter === selectedQuarter;
            const hasSaved = quarterlyReviews.some(
              (r) => r.quarter === opt.quarter
            );
            return (
              <button
                key={opt.quarter}
                type="button"
                onClick={() => onSelectQuarter(opt.quarter)}
                className={cn(
                  "flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors",
                  isSelected
                    ? "border-primary bg-primary text-primary-foreground shadow-xs"
                    : "border-border bg-background text-foreground hover:bg-secondary"
                )}
              >
                <div>
                  <div className="font-display text-sm font-bold">
                    {opt.label}
                  </div>
                  <div
                    className={cn(
                      "text-[11px]",
                      isSelected
                        ? "text-primary-foreground/80"
                        : "text-muted-foreground"
                    )}
                  >
                    {opt.range}
                  </div>
                </div>
                {hasSaved && (
                  <CheckCircle2
                    className={cn(
                      "h-4 w-4 shrink-0",
                      isSelected ? "text-primary-foreground" : "text-primary"
                    )}
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Quarter Snapshot */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Rata-rata Progres Program
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-foreground">
            {formatNumberId(snapshot.avgProgress)}%
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {programs.length} program pada {activeYear.year}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            KPI s.d. {MONTH_SHORT_LABELS_ID[endMonth - 1]} ({snapshot.kpiSummary.total})
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-md bg-brand-soft px-2 py-0.5 text-brand-text">
              On Track: {snapshot.kpiSummary.onTrack}
            </span>
            <span className="rounded-md bg-warning-soft px-2 py-0.5 text-warning-foreground">
              At Risk: {snapshot.kpiSummary.atRisk}
            </span>
            <span className="rounded-md bg-danger-soft px-2 py-0.5 text-danger-title">
              Critical: {snapshot.kpiSummary.critical}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Serapan Anggaran
          </p>
          <p className="mt-1.5 font-display text-xl font-bold text-foreground">
            {formatNumberId(snapshot.absorptionPct)}%
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {formatIdr(snapshot.budgetActual)} / {formatIdr(snapshot.budgetPlan)}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Corrective Action Terbuka
          </p>
          <p className="mt-1.5 font-display text-2xl font-bold text-foreground">
            {snapshot.openActionsCount}
          </p>
          <p className="mt-0.5 text-[11px] text-danger-title">
            {snapshot.escalatedActionsCount} dieskalasi ke HC Head
          </p>
        </div>
      </section>

      {/* Workstream Performance Summary */}
      {snapshot.wsRows.length > 0 && (
        <section className="rounded-xl border border-border bg-card">
          <div className="border-b border-border px-5 py-3.5">
            <h3 className="font-display text-xs font-bold tracking-wide text-muted-foreground uppercase">
              Ringkasan Workstream — Q{selectedQuarter} {activeYear.year}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/50 text-[11px] font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-2.5">Workstream</th>
                  <th className="px-3 py-2.5 text-right">Program</th>
                  <th className="px-3 py-2.5 text-right">Progres</th>
                  <th className="px-3 py-2.5 text-right">Budget Plan</th>
                  <th className="px-3 py-2.5 text-right">Budget Actual</th>
                  <th className="px-4 py-2.5 text-right">Serapan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {snapshot.wsRows.map((ws) => (
                  <tr key={ws.id}>
                    <td className="px-4 py-3 font-semibold text-foreground">
                      {ws.code ? `${ws.code} — ` : ""}
                      {ws.name}
                    </td>
                    <td className="px-3 py-3 text-right text-muted-foreground">
                      {ws.programCount}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-foreground">
                      {formatNumberId(ws.avgProgress)}%
                    </td>
                    <td className="px-3 py-3 text-right text-muted-foreground">
                      {formatIdr(ws.budgetPlan)}
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-foreground">
                      {formatIdr(ws.budgetActual)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-brand-text">
                      {formatNumberId(ws.absorptionPct)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Quarterly Strategic Review Form */}
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-display text-sm font-bold text-foreground">
              Catatan Evaluasi Strategis — Q{selectedQuarter} {activeYear.year}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Diisi oleh Head of Human Capital sebagai hasil evaluasi strategis
              kuartalan.
            </p>
          </div>
          {currentReview?.reviewed_at && (
            <div className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-[11px] text-secondary-foreground">
              <Calendar className="h-3.5 w-3.5" />
              Disimpan oleh {currentReview.reviewedByName} pada{" "}
              {formatDateTimeId(currentReview.reviewed_at)}
            </div>
          )}
        </div>

        <form onSubmit={handleSaveQuarterlyReview} className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="qr-strategic-summary">
              Evaluasi Strategis Kuartalan{" "}
              <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="qr-strategic-summary"
              rows={4}
              value={strategicSummary}
              onChange={(e) => setStrategicSummary(e.target.value)}
              disabled={!isHead || isSaving}
              placeholder="Ringkasan pencapaian strategis Q1–Q4, efektivitas program HC, dan dampak terhadap target perusahaan..."
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qr-priority-updates">
              Penyesuaian Prioritas (Update Priorities if Required)
            </Label>
            <Textarea
              id="qr-priority-updates"
              rows={3}
              value={priorityUpdates}
              onChange={(e) => setPriorityUpdates(e.target.value)}
              disabled={!isHead || isSaving}
              placeholder="Keputusan realokasi sumber daya, perubahan prioritas program/workstream, atau penyesuaian target..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="qr-next-cycle">
              Catatan untuk Next Planning Cycle
            </Label>
            <Textarea
              id="qr-next-cycle"
              rows={3}
              value={nextCycleNotes}
              onChange={(e) => setNextCycleNotes(e.target.value)}
              disabled={!isHead || isSaving}
              placeholder="Pembelajaran kunci (lessons learned) dan rekomendasi program/anggaran untuk siklus tahun perencanaan berikutnya..."
            />
          </div>

          {isHead ? (
            <div className="flex items-center justify-end">
              <Button type="submit" disabled={isSaving}>
                {isSaving ? (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                ) : (
                  <Save className="mr-1.5 h-4 w-4" />
                )}
                Simpan Quarterly Review (Q{selectedQuarter})
              </Button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Hanya HC Head atau Superadmin yang dapat menyimpan Quarterly
              Strategic Review.
            </p>
          )}
        </form>
      </section>
    </div>
  );
}