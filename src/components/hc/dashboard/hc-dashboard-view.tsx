"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarRange,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  FolderKanban,
  Gauge,
  ShieldAlert,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";
import { HcExportButtons } from "@/components/hc/hc-export-buttons";
import { PageTopbar } from "@/components/layout/page-topbar";
import {
  ACTIVITY_STATUS_CLASSES,
  ACTIVITY_STATUS_LABELS,
} from "@/lib/hc/activity-rules";
import {
  PERFORMANCE_STATUS_CLASSES,
  PERFORMANCE_STATUS_LABELS,
} from "@/lib/hc/kpi-status";
import {
  formatIdr,
  formatNumberId,
  MONTH_FULL_LABELS_ID,
  PLANNING_YEAR_STATUS_CLASSES,
  PLANNING_YEAR_STATUS_LABELS,
} from "@/lib/hc/planning-rules";
import type { HcGovernanceOverview } from "@/lib/queries/hc-governance-overview";
import type { HcDashboardData } from "@/lib/queries/hc-reviews";
import { cn } from "@/lib/utils/cn";
import { formatDateId, formatDateTimeId } from "@/lib/utils/format";

interface HcDashboardViewProps {
  data: HcDashboardData;
  governanceOverview: HcGovernanceOverview;
  roleBadgeLabel: string;
  roleBadgeClass: string;
  isValidator: boolean;
  showUserLink: boolean;
}

export function HcDashboardView({
  data,
  governanceOverview,
  roleBadgeLabel,
  roleBadgeClass,
  isValidator,
  showUserLink,
}: HcDashboardViewProps) {
  const router = useRouter();
  const {
    planningYears,
    activeYear,
    referenceMonth,
    summary,
    workstreamBreakdown,
    atRiskAndCriticalKpis,
    atRiskPrograms,
    upcomingActivities,
  } = data;

  const refMonthLabel = MONTH_FULL_LABELS_ID[referenceMonth - 1];
  const kpiTotal = summary.kpiSummary.total;
  const onTrackPct =
    kpiTotal > 0 ? Math.round((summary.kpiSummary.onTrack / kpiTotal) * 100) : 0;
  const atRiskPct =
    kpiTotal > 0 ? Math.round((summary.kpiSummary.atRisk / kpiTotal) * 100) : 0;
  const criticalPct =
    kpiTotal > 0 ? Math.max(0, 100 - onTrackPct - atRiskPct) : 0;

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Annual HC Dashboard"
        subtitle="HC Annual Work Plan, Execution & Monitoring — PT Reethau Cipta Energi"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {planningYears.length > 0 && activeYear && (
              <select
                aria-label="Pilih Tahun Perencanaan"
                value={activeYear.id}
                onChange={(e) => router.push(`/hc?yearId=${e.target.value}`)}
                className="h-8 rounded-md border border-input bg-card px-2.5 text-xs font-semibold text-foreground"
              >
                {planningYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.year} — {y.title}
                  </option>
                ))}
              </select>
            )}
            <span
              className={`inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-semibold ${roleBadgeClass}`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {roleBadgeLabel}
            </span>
            {showUserLink && (
              <Link
                href="/users"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
              >
                <Users className="h-3.5 w-3.5" />
                Kelola Anggota HC
              </Link>
            )}
          </div>
        }
      />

      <div className="mx-auto w-full max-w-[1188px] space-y-6 px-6 py-7 xl:px-8">
        {!activeYear ? (
          <section className="rounded-xl border border-border bg-card p-10 text-center">
            <CalendarRange className="mx-auto h-10 w-10 text-muted-foreground/60" />
            <h2 className="mt-3 font-display text-base font-bold text-foreground">
              Belum Ada Annual Work Plan HC
            </h2>
            <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
              Mulai dengan membuat Tahun Perencanaan, HC Objectives, Workstreams,
              dan Program Tahunan di halaman Annual Planning.
            </p>
            <div className="mt-4">
              <Link
                href="/hc/planning"
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-brand-dark"
              >
                Buka Annual Planning
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Active Year Context Banner */}
            <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-foreground">
                    {activeYear.title}
                  </h2>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                      PLANNING_YEAR_STATUS_CLASSES[activeYear.status]
                    )}
                  >
                    {PLANNING_YEAR_STATUS_LABELS[activeYear.status]}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Evaluasi KPI mengacu pada periode{" "}
                  <strong className="text-foreground">
                    {refMonthLabel} {activeYear.year}
                  </strong>{" "}
                  (Threshold: On Track &ge; {activeYear.on_track_min_pct}%, At
                  Risk &ge; {activeYear.at_risk_min_pct}%).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <HcExportButtons
                  type="annual_work_plan"
                  planningYearId={activeYear.id}
                  pdfLabel="PDF Work Plan"
                  xlsxLabel="Excel Work Plan"
                />
                <Link
                  href={`/hc/planning?yearId=${activeYear.id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                >
                  Annual Planning
                </Link>
                <Link
                  href={`/hc/reviews?yearId=${activeYear.id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-brand-dark"
                >
                  Buka Review KPI
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </section>

            {/* 6 KPI Summary Cards */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* 1. Total Program */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Total Program
                  </p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-primary">
                    <FolderKanban className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-foreground">
                  {summary.totalPrograms}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summary.approvedLockedPrograms} disetujui &amp; terkunci ·{" "}
                  {summary.totalPrograms - summary.approvedLockedPrograms} dalam
                  draft/review
                </p>
              </div>

              {/* 2. Rata-rata Progres Program */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Rata-rata Progres Program
                  </p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-primary">
                    <Gauge className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-foreground">
                  {formatNumberId(summary.avgProgramProgressPct)}%
                </p>
                <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{
                      width: `${Math.min(100, Math.max(0, summary.avgProgramProgressPct))}%`,
                    }}
                  />
                </div>
              </div>

              {/* 3. Distribusi Status KPI */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Distribusi KPI ({kpiTotal} KPI)
                  </p>
                  <Link
                    href={`/hc/reviews?yearId=${activeYear.id}`}
                    className="text-[11px] font-semibold text-primary hover:underline"
                  >
                    Detail
                  </Link>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 text-brand-text">
                    <CheckCircle2 className="h-3 w-3" />
                    {summary.kpiSummary.onTrack} On Track
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-warning-soft px-2 py-0.5 text-warning-foreground">
                    <AlertTriangle className="h-3 w-3" />
                    {summary.kpiSummary.atRisk} At Risk
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-md bg-danger-soft px-2 py-0.5 text-danger-title">
                    <AlertOctagon className="h-3 w-3" />
                    {summary.kpiSummary.critical} Critical
                  </span>
                </div>
                <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-secondary">
                  {kpiTotal > 0 && (
                    <>
                      <div
                        className="h-full bg-primary"
                        style={{ width: `${onTrackPct}%` }}
                      />
                      <div
                        className="h-full bg-warning"
                        style={{ width: `${atRiskPct}%` }}
                      />
                      <div
                        className="h-full bg-destructive"
                        style={{ width: `${criticalPct}%` }}
                      />
                    </>
                  )}
                </div>
              </div>

              {/* 4. Budget Plan vs Budget Actual */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Budget Plan vs Actual
                  </p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-primary">
                    <Wallet className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <p className="font-display text-lg font-bold text-foreground">
                    {formatIdr(summary.budgetActualTotal)}
                  </p>
                  <span
                    className={cn(
                      "rounded-md px-2 py-0.5 text-xs font-bold",
                      summary.isOverBudget
                        ? "bg-danger-soft text-danger-title"
                        : "bg-brand-soft text-brand-text"
                    )}
                  >
                    {formatNumberId(summary.budgetAbsorptionPct)}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  dari rencana {formatIdr(summary.budgetPlanTotal)}
                </p>
              </div>

              {/* 5. Antrean Validasi */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Antrean Validasi Progres
                  </p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                    <CheckSquare className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-foreground">
                  {summary.pendingValidationsCount}
                </p>
                <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                  <span>Kiriman progres menunggu validasi</span>
                  {isValidator && (
                    <Link
                      href={`/hc/validations?yearId=${activeYear.id}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      Validasi &rarr;
                    </Link>
                  )}
                </div>
              </div>

              {/* 6. Corrective Action Terbuka */}
              <div className="rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Corrective Action Terbuka
                  </p>
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-danger-soft text-destructive">
                    <ClipboardList className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2 font-display text-2xl font-bold text-foreground">
                  {summary.openCorrectiveActionsCount}
                </p>
                <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    {summary.escalatedActionsCount} eskalasi ·{" "}
                    {summary.overdueActionsCount} lewat deadline
                  </span>
                  <Link
                    href={`/hc/reviews?yearId=${activeYear.id}&tab=actions`}
                    className="font-semibold text-primary hover:underline"
                  >
                    Pantau &rarr;
                  </Link>
                </div>
              </div>
            </section>
            {/* Breakdown Progres & Serapan Anggaran per Workstream */}
            <section className="rounded-xl border border-border bg-card">
              <div className="flex flex-col gap-1 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="font-display text-sm font-bold text-foreground">
                    Breakdown Progres &amp; Serapan Anggaran per Workstream
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Perbandingan rata-rata progres program, realisasi biaya, dan
                    kesehatan KPI per workstream.
                  </p>
                </div>
                <Link
                  href={`/hc/planning?yearId=${activeYear.id}`}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Kelola Workstream &rarr;
                </Link>
              </div>

              {workstreamBreakdown.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted-foreground">
                  Belum ada workstream pada tahun perencanaan ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-secondary/50 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                      <tr>
                        <th className="px-5 py-3">Workstream</th>
                        <th className="px-3 py-3 text-right">Program</th>
                        <th className="px-3 py-3">Progres Program</th>
                        <th className="px-3 py-3">Serapan Anggaran</th>
                        <th className="px-5 py-3 text-right">Kesehatan KPI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {workstreamBreakdown.map((ws) => (
                        <tr
                          key={ws.id}
                          className="transition-colors hover:bg-secondary/25"
                        >
                          <td className="px-5 py-3.5 align-top">
                            <div className="font-semibold text-foreground">
                              {ws.code ? `${ws.code} — ` : ""}
                              {ws.name}
                            </div>
                            {ws.objectiveTitle && (
                              <div className="mt-0.5 text-[11px] text-muted-foreground">
                                Objective:{" "}
                                {ws.objectiveCode
                                  ? `${ws.objectiveCode} · `
                                  : ""}
                                {ws.objectiveTitle}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3.5 text-right align-top font-semibold text-foreground">
                            {ws.programCount}
                          </td>
                          <td className="min-w-[160px] px-3 py-3.5 align-top">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-foreground">
                                {formatNumberId(ws.avgProgressPct)}%
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-secondary">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{
                                  width: `${Math.min(100, Math.max(0, ws.avgProgressPct))}%`,
                                }}
                              />
                            </div>
                          </td>
                          <td className="min-w-[200px] px-3 py-3.5 align-top">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-semibold text-foreground">
                                {formatIdr(ws.budgetActualTotal)}
                              </span>
                              <span
                                className={cn(
                                  "font-bold",
                                  ws.budgetActualTotal > ws.budgetPlanTotal
                                    ? "text-destructive"
                                    : "text-brand-text"
                                )}
                              >
                                {formatNumberId(ws.budgetAbsorptionPct)}%
                              </span>
                            </div>
                            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                              <div
                                className={cn(
                                  "h-full rounded-full",
                                  ws.budgetActualTotal > ws.budgetPlanTotal
                                    ? "bg-destructive"
                                    : "bg-brand-secondary"
                                )}
                                style={{
                                  width: `${Math.min(100, Math.max(0, ws.budgetAbsorptionPct))}%`,
                                }}
                              />
                            </div>
                            <div className="mt-1 text-[10px] text-muted-foreground">
                              Plan: {formatIdr(ws.budgetPlanTotal)}
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-right align-top">
                            <div className="flex flex-wrap justify-end gap-1 text-[10px] font-semibold">
                              <span className="rounded bg-brand-soft px-1.5 py-0.5 text-brand-text">
                                OT: {ws.kpiOnTrack}
                              </span>
                              <span className="rounded bg-warning-soft px-1.5 py-0.5 text-warning-foreground">
                                AR: {ws.kpiAtRisk}
                              </span>
                              <span className="rounded bg-danger-soft px-1.5 py-0.5 text-danger-title">
                                CR: {ws.kpiCritical}
                              </span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Bottom 2-column grid: At Risk / Critical + Upcoming Deadlines */}
            <section className="grid gap-6 lg:grid-cols-2">
              {/* Daftar KPI & Program At Risk / Critical */}
              <div className="rounded-xl border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-destructive" />
                    <h3 className="font-display text-sm font-bold text-foreground">
                      KPI &amp; Program At Risk / Critical
                    </h3>
                  </div>
                  <Link
                    href={`/hc/reviews?yearId=${activeYear.id}`}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Tindak Lanjut &rarr;
                  </Link>
                </div>

                {atRiskAndCriticalKpis.length === 0 ? (
                  <div className="p-8 text-center">
                    <CheckCircle2 className="mx-auto h-8 w-8 text-primary" />
                    <p className="mt-2 text-xs font-semibold text-foreground">
                      Seluruh KPI Berstatus On Track
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Tidak ada KPI At Risk atau Critical pada periode{" "}
                      {refMonthLabel} {activeYear.year}.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {atRiskPrograms.length > 0 && (
                      <div className="bg-secondary/35 px-5 py-3">
                        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                          Program Terdampak ({atRiskPrograms.length})
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {atRiskPrograms.map((prog) => (
                            <span
                              key={prog.programId}
                              className={cn(
                                "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold",
                                PERFORMANCE_STATUS_CLASSES[prog.worstStatus]
                              )}
                            >
                              {prog.programCode ? `${prog.programCode} · ` : ""}
                              {prog.programTitle} (
                              {prog.criticalKpiCount > 0
                                ? `${prog.criticalKpiCount} Critical`
                                : ""}
                              {prog.criticalKpiCount > 0 &&
                              prog.atRiskKpiCount > 0
                                ? ", "
                                : ""}
                              {prog.atRiskKpiCount > 0
                                ? `${prog.atRiskKpiCount} At Risk`
                                : ""}
                              )
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {atRiskAndCriticalKpis.slice(0, 8).map((item) => (
                      <div
                        key={item.kpiId}
                        className="flex items-start justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                PERFORMANCE_STATUS_CLASSES[item.status]
                              )}
                            >
                              {PERFORMANCE_STATUS_LABELS[item.status]}
                            </span>
                            <span className="truncate text-xs font-semibold text-foreground">
                              {item.kpiName}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-muted-foreground">
                            {item.programCode ? `${item.programCode} · ` : ""}
                            {item.programTitle} ({item.workstreamName})
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <div className="text-xs font-bold text-foreground">
                            {formatNumberId(item.achievementPct)}%
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            {formatNumberId(item.actualValue)} /{" "}
                            {formatNumberId(
                              item.proRataTargetValue ?? item.targetValue
                            )}{" "}
                            {item.unit}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Daftar Aktivitas Mendekati Deadline */}
              <div className="rounded-xl border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-5 py-4">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-warning" />
                    <h3 className="font-display text-sm font-bold text-foreground">
                      Aktivitas Mendekati Deadline
                    </h3>
                  </div>
                  <Link
                    href={`/hc/activities?yearId=${activeYear.id}`}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Semua Aktivitas &rarr;
                  </Link>
                </div>

                {upcomingActivities.length === 0 ? (
                  <div className="p-8 text-center">
                    <CheckCircle2 className="mx-auto h-8 w-8 text-primary" />
                    <p className="mt-2 text-xs font-semibold text-foreground">
                      Tidak Ada Aktivitas Tertunda
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      Semua aktivitas pada tahun perencanaan ini sudah selesai
                      atau belum dijadwalkan.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-border">
                    {upcomingActivities.map((act) => (
                      <div
                        key={act.id}
                        className="flex items-start justify-between gap-3 px-5 py-3.5"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-foreground">
                            {act.title}
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {act.programCode ? `${act.programCode} · ` : ""}
                            {act.programTitle} · PIC:{" "}
                            <strong className="text-foreground">
                              {act.picName ?? "Belum ditugaskan"}
                            </strong>
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                "inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                ACTIVITY_STATUS_CLASSES[act.status]
                              )}
                            >
                              {ACTIVITY_STATUS_LABELS[act.status]}
                            </span>
                            <span className="text-[11px] font-medium text-muted-foreground">
                              Progres: {formatNumberId(act.progressPct)}%
                            </span>
                          </div>
                        </div>

                        <div className="shrink-0 text-right">
                          <div className="text-xs font-semibold text-foreground">
                            {formatDateId(act.dueDate)}
                          </div>
                          <span
                            className={cn(
                              "mt-1 inline-flex rounded-md px-2 py-0.5 text-[10px] font-semibold",
                              act.isOverdue
                                ? "bg-danger-soft text-danger-title"
                                : act.daysUntilDue <= 7
                                  ? "bg-warning-soft text-warning-foreground"
                                  : "bg-secondary text-secondary-foreground"
                            )}
                          >
                            {act.isOverdue
                              ? `Terlambat ${Math.abs(act.daysUntilDue)} hari`
                              : act.daysUntilDue === 0
                                ? "Jatuh tempo hari ini"
                                : `H-${act.daysUntilDue}`}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* Governance HC (Monthly Management / MIR) Overview */}
        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h3 className="font-display text-sm font-bold text-foreground">
                Governance HC &amp; Monthly Management
              </h3>
              <p className="text-xs text-muted-foreground">
                Ringkasan KPI Departemen, Exception Minggu ke-4, Action Tracker, Dokumen &amp; Budaya Kerja.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <Link href="/hc/work-plans" className="text-primary hover:underline">
                Work Plan (01)
              </Link>
              <span className="text-border">·</span>
              <Link href="/hc/culture" className="text-primary hover:underline">
                Culture (02)
              </Link>
              <span className="text-border">·</span>
              <Link href="/hc/kpi-monitoring" className="text-primary hover:underline">
                Monitoring KPI (03)
              </Link>
              <span className="text-border">·</span>
              <Link href="/hc/meetings" className="text-primary hover:underline">
                Meeting W4 (04)
              </Link>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              href="/hc/kpi-monitoring"
              className="rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary/40"
            >
              <p className="text-xs font-semibold text-muted-foreground">
                KPI Departemen &amp; Exception
              </p>
              <p className="mt-1.5 font-display text-xl font-bold text-foreground">
                {governanceOverview.kpis.total} KPI
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                <span className="font-semibold text-amber-700">
                  {governanceOverview.kpis.atRisk} At Risk
                </span>{" "}
                ·{" "}
                <span className="font-semibold text-red-700">
                  {governanceOverview.kpis.offTrack} Off Track
                </span>{" "}
                · {governanceOverview.exceptions.proposed} exception W4
              </p>
            </Link>

            <Link
              href="/hc/action-items"
              className="rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary/40"
            >
              <p className="text-xs font-semibold text-muted-foreground">
                Action Tracker
              </p>
              <p className="mt-1.5 font-display text-xl font-bold text-foreground">
                {governanceOverview.actions.total} Action
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                <span className="font-semibold text-amber-700">
                  {governanceOverview.actions.awaitingVerification} tunggu verifikasi
                </span>{" "}
                ·{" "}
                <span className="font-semibold text-red-700">
                  {governanceOverview.actions.overdue} terlambat
                </span>
              </p>
            </Link>

            <Link
              href="/hc/documents"
              className="rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary/40"
            >
              <p className="text-xs font-semibold text-muted-foreground">
                Document Control
              </p>
              <p className="mt-1.5 font-display text-xl font-bold text-foreground">
                {governanceOverview.documents.total} Dokumen
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                <span className="font-semibold text-amber-700">
                  {governanceOverview.documents.pendingReview} pending review
                </span>{" "}
                ·{" "}
                <span className="font-semibold text-emerald-700">
                  {governanceOverview.documents.approved} disetujui
                </span>
              </p>
            </Link>

            <Link
              href="/hc/meetings"
              className="rounded-lg border border-border bg-background p-4 transition-colors hover:border-primary/40"
            >
              <p className="text-xs font-semibold text-muted-foreground">
                Meeting &amp; Culture Session
              </p>
              <p className="mt-1.5 font-display text-xl font-bold text-foreground">
                {governanceOverview.meetings.total} Rapat · {governanceOverview.culture.total} Sesi
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {governanceOverview.meetings.draftMinutes} notulen draft ·{" "}
                {governanceOverview.culture.finalized} sesi budaya final
              </p>
            </Link>
          </div>

          <div className="border-t border-border pt-4">
            <h4 className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
              Recent Audit &amp; Activities Governance
            </h4>
            {governanceOverview.recentAuditLogs.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Belum ada riwayat approval dokumen, verifikasi action, atau finalisasi dokumen governance.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border rounded-lg border border-border bg-background">
                {governanceOverview.recentAuditLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <span className="text-foreground">{log.summary}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {log.actorName} · {formatDateTimeId(log.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
