"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  History,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  deleteWorkPlanAction,
  saveDepartmentWorkPlanHeaderAction,
  saveWorkPlanAction,
} from "@/actions/hc-work";
import { PageTopbar } from "@/components/layout/page-topbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { printOperationalTemplatePdf } from "@/lib/hc/governance/operational-pdf";
import type { WorkPlanData } from "@/lib/queries/hc-governance-work";
import { cn } from "@/lib/utils/cn";
import { formatDateId, formatDateTimeId } from "@/lib/utils/format";
import { HcResourceWorkspace } from "./resource-workspace";
import {
  TONE_AMBER,
  TONE_BLUE,
  TONE_GRAY,
  TONE_GREEN,
  TONE_RED,
  type GovernanceColumn,
  type GovernanceField,
  type GovernanceOption,
  type GovernanceTone,
} from "./types";

type WorkPlanTab = "previous" | "current" | "commitment";

const PRIORITY_TONES: Record<string, GovernanceTone> = {
  high: { label: "Tinggi", className: TONE_RED },
  medium: { label: "Sedang", className: TONE_AMBER },
  low: { label: "Rendah", className: TONE_GRAY },
};

const PRIORITY_OPTIONS: GovernanceOption[] = [
  { value: "high", label: "Tinggi" },
  { value: "medium", label: "Sedang" },
  { value: "low", label: "Rendah" },
];

const WORK_PLAN_STATUS: Record<string, GovernanceTone> = {
  not_started: { label: "Belum Mulai", className: TONE_GRAY },
  in_progress: { label: "Berjalan", className: TONE_BLUE },
  completed: { label: "Selesai", className: TONE_GREEN },
  delayed: { label: "Terlambat", className: TONE_RED },
  cancelled: { label: "Dibatalkan", className: TONE_GRAY },
};

function toOptions(tones: Record<string, GovernanceTone>): GovernanceOption[] {
  return Object.entries(tones).map(([value, t]) => ({ value, label: t.label }));
}

function defaultMonthPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(period: string): string {
  const [y, m] = period.split("-").map(Number);
  if (!y || !m) return period;
  return new Date(y, m - 1, 1).toLocaleDateString("id-ID", {
    month: "long",
    year: "numeric",
  });
}

export function WorkPlanDocumentWorkspace({
  data,
  canWrite,
  canFinalize,
}: {
  data: WorkPlanData;
  canWrite: boolean;
  canFinalize: boolean;
}) {
  const router = useRouter();
  const { lookups } = data;
  const [selectedDeptId, setSelectedDeptId] = useState<string>(
    lookups.departments[0]?.value ?? ""
  );
  const [selectedMonth, setSelectedMonth] = useState<string>(
    data.months[0]?.value ?? defaultMonthPeriod()
  );
  const [tab, setTab] = useState<WorkPlanTab>("current");
  const [isSavingHeader, startHeaderTransition] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const selectedDeptName = useMemo(
    () =>
      lookups.departments.find((d) => d.value === selectedDeptId)?.label ?? "-",
    [lookups.departments, selectedDeptId]
  );

  const activeHeader = useMemo(
    () =>
      data.headers.find(
        (h) =>
          h.department_id === selectedDeptId && h.month_period === selectedMonth
      ) ?? null,
    [data.headers, selectedDeptId, selectedMonth]
  );

  const docStatus = activeHeader?.status ?? "draft";
  const isFinalized = docStatus === "finalized";
  const editable = canWrite && !isFinalized;

  const [deptHeadId, setDeptHeadId] = useState(
    activeHeader?.department_head_id ?? ""
  );
  const [meetingDate, setMeetingDate] = useState(
    activeHeader?.meeting_date ?? ""
  );
  const [priorities, setPriorities] = useState(activeHeader?.priorities ?? "");
  const [supportNeeded, setSupportNeeded] = useState(
    activeHeader?.support_needed ?? ""
  );
  const [headNotes, setHeadNotes] = useState(activeHeader?.head_notes ?? "");

  function syncHeaderFields(nextDeptId: string, nextMonth: string) {
    const nextHeader =
      data.headers.find(
        (h) => h.department_id === nextDeptId && h.month_period === nextMonth
      ) ?? null;
    setDeptHeadId(nextHeader?.department_head_id ?? "");
    setMeetingDate(nextHeader?.meeting_date ?? "");
    setPriorities(nextHeader?.priorities ?? "");
    setSupportNeeded(nextHeader?.support_needed ?? "");
    setHeadNotes(nextHeader?.head_notes ?? "");
    setNotice(null);
  }

  const scopedRows = useMemo(
    () =>
      data.rows.filter(
        (r) =>
          (!selectedDeptId || r.department_id === selectedDeptId) &&
          r.month_period === selectedMonth
      ),
    [data.rows, selectedDeptId, selectedMonth]
  );

  const previousRows = useMemo(
    () => scopedRows.filter((r) => Boolean(r.is_previous_review)),
    [scopedRows]
  );
  const currentRows = useMemo(
    () => scopedRows.filter((r) => !r.is_previous_review),
    [scopedRows]
  );

  const resolvedHeadName = useMemo(() => {
    if (!deptHeadId) return activeHeader?.department_head_name ?? "-";
    return (
      lookups.profiles.find((p) => p.value === deptHeadId)?.label ??
      activeHeader?.department_head_name ??
      "-"
    );
  }, [deptHeadId, lookups.profiles, activeHeader]);

  const previousColumns: GovernanceColumn[] = [
    { key: "title", label: "Program / Prioritas Sebelumnya", className: "min-w-[220px]" },
    { key: "kpi_label", label: "KPI Terkait" },
    { key: "owner_name", label: "PIC" },
    { key: "review_actual", label: "Realisasi", className: "min-w-[160px]" },
    { key: "progress_pct", label: "Progres", kind: "percent" },
    { key: "status", label: "Status", kind: "badge", tones: WORK_PLAN_STATUS },
    { key: "review_obstacles", label: "Kendala", className: "min-w-[160px]" },
    { key: "review_follow_up", label: "Tindak Lanjut", className: "min-w-[160px]" },
  ];

  const previousFields: GovernanceField[] = [
    { name: "title", label: "Program / Prioritas Sebelumnya", type: "text", required: true, wide: true },
    { name: "owner_profile_id", label: "PIC", type: "select", options: lookups.profiles },
    { name: "kpi_id", label: "KPI Terkait", type: "select", options: lookups.kpis },
    { name: "start_date", label: "Tanggal Mulai", type: "date", required: true },
    { name: "due_date", label: "Tenggat", type: "date", required: true },
    {
      name: "priority",
      label: "Prioritas",
      type: "select",
      required: true,
      options: PRIORITY_OPTIONS,
      defaultValue: "medium",
    },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      options: toOptions(WORK_PLAN_STATUS),
      defaultValue: "in_progress",
    },
    { name: "progress_pct", label: "Progres (%)", type: "number", step: "1", defaultValue: 0 },
    { name: "success_metric", label: "Target / Ukuran Keberhasilan", type: "textarea", wide: true },
    { name: "review_actual", label: "Realisasi", type: "textarea", wide: true },
    { name: "review_obstacles", label: "Kendala / Pembelajaran", type: "textarea", wide: true },
    { name: "review_follow_up", label: "Tindak Lanjut", type: "textarea", wide: true },
  ];

  const currentColumns: GovernanceColumn[] = [
    { key: "title", label: "Rencana Kerja", className: "min-w-[220px]" },
    { key: "kpi_label", label: "KPI Terkait" },
    { key: "awp_ref", label: "Ref AWP" },
    { key: "owner_name", label: "PIC" },
    { key: "due_date", label: "Tenggat", kind: "date" },
    { key: "priority", label: "Prioritas", kind: "badge", tones: PRIORITY_TONES },
    { key: "progress_pct", label: "Progres", kind: "percent" },
    { key: "status", label: "Status", kind: "badge", tones: WORK_PLAN_STATUS },
  ];

  const currentFields: GovernanceField[] = [
    { name: "title", label: "Judul Rencana Kerja", type: "text", required: true, wide: true },
    { name: "owner_profile_id", label: "PIC", type: "select", options: lookups.profiles },
    { name: "kpi_id", label: "KPI Terkait", type: "select", options: lookups.kpis },
    { name: "awp_ref", label: "Referensi Annual Work Plan", type: "text" },
    { name: "start_date", label: "Tanggal Mulai", type: "date", required: true },
    { name: "due_date", label: "Tenggat", type: "date", required: true },
    {
      name: "priority",
      label: "Prioritas",
      type: "select",
      required: true,
      options: PRIORITY_OPTIONS,
      defaultValue: "medium",
    },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      options: toOptions(WORK_PLAN_STATUS),
      defaultValue: "not_started",
    },
    { name: "progress_pct", label: "Progres (%)", type: "number", step: "1", defaultValue: 0 },
    { name: "description", label: "Deskripsi Aktivitas", type: "textarea", wide: true },
    { name: "expected_result", label: "Output / Hasil yang Diharapkan", type: "textarea", wide: true },
    { name: "success_metric", label: "Ukuran Keberhasilan", type: "textarea", wide: true },
    { name: "risk_support", label: "Risiko / Dukungan Dibutuhkan", type: "textarea", wide: true },
  ];

  function handleSaveHeader(nextStatus: "draft" | "finalized") {
    if (!selectedDeptId || !selectedMonth) return;
    if (
      nextStatus === "finalized" &&
      !window.confirm(
        "Finalisasi Monthly Department Work Plan ini? Setelah difinalisasi, item rencana kerja terkunci sampai dibuka kembali ke Draft."
      )
    ) {
      return;
    }
    setNotice(null);
    startHeaderTransition(async () => {
      const res = await saveDepartmentWorkPlanHeaderAction({
        department_id: selectedDeptId,
        month_period: selectedMonth,
        department_head_id: deptHeadId || null,
        meeting_date: meetingDate || null,
        priorities: priorities.trim() || null,
        support_needed: supportNeeded.trim() || null,
        head_notes: headNotes.trim() || null,
        status: nextStatus,
      });
      setNotice({
        ok: res.success,
        text: (res.success ? res.message : res.error) ?? "",
      });
      if (res.success) router.refresh();
    });
  }

  function handlePrintTemplate01() {
    const templateCode = "01 | MONTHLY DEPARTMENT WORK PLAN";
    printOperationalTemplatePdf({
      templateCode,
      docRef: `${templateCode} · ${selectedDeptName} · ${selectedMonth}`,
      title: `Monthly Department Work Plan — ${selectedDeptName}`,
      subtitle: `Periode: ${formatMonthLabel(selectedMonth)} · Status Dokumen: ${isFinalized ? "Finalized" : "Draft"}`,
      sections: [
        {
          heading: "Identitas Dokumen",
          keyValues: [
            { label: "Bulan / Tahun", value: formatMonthLabel(selectedMonth) },
            { label: "Departemen", value: selectedDeptName },
            { label: "Department Head", value: resolvedHeadName },
            {
              label: "Tanggal Meeting",
              value: meetingDate ? formatDateId(meetingDate) : "-",
            },
          ],
        },
        {
          heading: "A. REVIEW BULAN SEBELUMNYA",
          headers: [
            "No.",
            "Program / Prioritas Sebelumnya",
            "KPI / Target",
            "Realisasi",
            "Status",
            "PIC",
            "Kendala / Pembelajaran",
            "Tindak Lanjut",
          ],
          rows: previousRows.map((r, idx) => [
            idx + 1,
            String(r.title ?? "-"),
            [r.kpi_label, r.success_metric].filter(Boolean).join(" / ") || "-",
            String(r.review_actual || `${r.progress_pct ?? 0}%`),
            WORK_PLAN_STATUS[String(r.status)]?.label ?? String(r.status),
            String(r.owner_name ?? "-"),
            String(r.review_obstacles ?? "-"),
            String(r.review_follow_up ?? "-"),
          ]),
        },
        {
          heading: "B. RENCANA KERJA BULAN BERJALAN",
          headers: [
            "No.",
            "Rencana Kerja",
            "KPI / Ref AWP",
            "Output & Ukuran Keberhasilan",
            "Tenggat",
            "Prioritas",
            "PIC",
            "Risiko / Dukungan",
          ],
          rows: currentRows.map((r, idx) => [
            idx + 1,
            String(r.title ?? "-"),
            [r.kpi_label, r.awp_ref].filter(Boolean).join(" · ") || "-",
            [r.expected_result, r.success_metric].filter(Boolean).join(" / ") || "-",
            r.due_date ? formatDateId(String(r.due_date)) : "-",
            PRIORITY_TONES[String(r.priority)]?.label ?? String(r.priority),
            String(r.owner_name ?? "-"),
            String(r.risk_support ?? "-"),
          ]),
        },
        {
          heading: "C. KONFIRMASI & KOMITMEN",
          keyValues: [
            { label: "Prioritas Utama Bulan Ini", value: priorities || "-" },
            {
              label: "Dukungan / Keputusan Dibutuhkan",
              value: supportNeeded || "-",
            },
            { label: "Catatan Department Head", value: headNotes || "-" },
            {
              label: "Status & Finalisasi",
              value: isFinalized
                ? `Finalized oleh ${activeHeader?.finalized_by_name ?? "-"}${activeHeader?.finalized_at ? ` (${formatDateTimeId(activeHeader.finalized_at)})` : ""}`
                : "Draft",
            },
          ],
        },
      ],
      signatures: [
        { role: "Disusun oleh" },
        { role: "Diperiksa oleh", name: resolvedHeadName !== "-" ? resolvedHeadName : undefined },
        { role: "Disetujui oleh" },
      ],
    });
  }

  const completedCount = currentRows.filter((r) => r.status === "completed").length;
  const delayedCount = scopedRows.filter((r) => r.status === "delayed").length;

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="01 | Monthly Department Work Plan"
        subtitle="Evaluasi bulan lalu, tetapkan prioritas bulan berjalan, dan konfirmasi komitmen departemen."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold",
                isFinalized ? TONE_GREEN : TONE_AMBER
              )}
            >
              {isFinalized && <Lock className="h-3 w-3" />}
              {isFinalized ? "Finalized" : "Draft"}
            </span>
            <Button size="sm" variant="outline" onClick={handlePrintTemplate01}>
              <Printer className="h-4 w-4" />
              Cetak PDF (01)
            </Button>
          </div>
        }
      />

      <div className="flex flex-1 flex-col gap-5 p-6 xl:px-8">
        {/* Document Context Selector */}
        <section className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4">
          <div className="min-w-[220px] flex-1 sm:max-w-xs space-y-1">
            <Label htmlFor="wp-dept">Departemen</Label>
            <select
              id="wp-dept"
              value={selectedDeptId}
              onChange={(e) => {
                const next = e.target.value;
                setSelectedDeptId(next);
                syncHeaderFields(next, selectedMonth);
              }}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              {lookups.departments.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="wp-month">Periode Bulan</Label>
            <Input
              id="wp-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) {
                  setSelectedMonth(e.target.value);
                  syncHeaderFields(selectedDeptId, e.target.value);
                }
              }}
              className="h-9 w-44"
            />
          </div>
          <div className="ml-auto grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-border bg-background px-3 py-1.5 text-center">
              <p className="text-[11px] text-muted-foreground">Review (A)</p>
              <p className="font-display text-base font-bold text-foreground">
                {previousRows.length}
              </p>
            </div>
            <div className="rounded-md border border-border bg-background px-3 py-1.5 text-center">
              <p className="text-[11px] text-muted-foreground">Rencana (B)</p>
              <p className="font-display text-base font-bold text-foreground">
                {currentRows.length}
              </p>
            </div>
            <div className="rounded-md border border-border bg-background px-3 py-1.5 text-center">
              <p className="text-[11px] text-muted-foreground">Selesai</p>
              <p className="font-display text-base font-bold text-emerald-700">
                {completedCount}
              </p>
            </div>
            <div className="rounded-md border border-border bg-background px-3 py-1.5 text-center">
              <p className="text-[11px] text-muted-foreground">Terlambat</p>
              <p className="font-display text-base font-bold text-red-700">
                {delayedCount}
              </p>
            </div>
          </div>
        </section>

        {/* 3 Document Tabs */}
        <div
          role="tablist"
          aria-label="Bagian Monthly Department Work Plan"
          className="inline-flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "previous"}
            onClick={() => setTab("previous")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
              tab === "previous"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <History className="h-3.5 w-3.5" />
            A. Review Bulan Lalu ({previousRows.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "current"}
            onClick={() => setTab("current")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
              tab === "current"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ClipboardList className="h-3.5 w-3.5" />
            B. Rencana Bulan Berjalan ({currentRows.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "commitment"}
            onClick={() => setTab("commitment")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
              tab === "commitment"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            C. Konfirmasi &amp; Komitmen
          </button>
        </div>

        {isFinalized && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Dokumen Work Plan <strong>{selectedDeptName}</strong> ({formatMonthLabel(selectedMonth)}) sudah{" "}
              <strong>Finalized</strong>
              {activeHeader?.finalized_by_name
                ? ` oleh ${activeHeader.finalized_by_name}`
                : ""}
              {activeHeader?.finalized_at
                ? ` pada ${formatDateTimeId(activeHeader.finalized_at)}`
                : ""}
              . Item terkunci sampai dibuka kembali ke Draft di Bagian C.
            </span>
          </div>
        )}

        {tab === "previous" && (
          <section className="rounded-xl border border-border bg-card p-5">
            <HcResourceWorkspace
              embedded
              title="A. Review Bulan Lalu"
              subtitle="Evaluasi realisasi, kendala, pembelajaran, dan tindak lanjut program bulan sebelumnya."
              entityLabel="Review Bulan Lalu"
              rows={previousRows}
              columns={previousColumns}
              fields={previousFields}
              exportFileName={`work-plan-review-${selectedMonth}`}
              filters={[
                { key: "status", label: "Status", options: toOptions(WORK_PLAN_STATUS) },
              ]}
              canWrite={editable}
              onSave={(values, id) =>
                saveWorkPlanAction(
                  {
                    ...values,
                    department_id: selectedDeptId,
                    month_period: selectedMonth,
                    is_previous_review: true,
                  },
                  id
                )
              }
              onDelete={deleteWorkPlanAction}
            />
          </section>
        )}

        {tab === "current" && (
          <section className="rounded-xl border border-border bg-card p-5">
            <HcResourceWorkspace
              embedded
              title="B. Rencana Bulan Berjalan"
              subtitle="Prioritas kerja departemen bulan ini beserta KPI terkait, output, ukuran keberhasilan, dan dukungan yang dibutuhkan."
              entityLabel="Rencana Kerja"
              rows={currentRows}
              columns={currentColumns}
              fields={currentFields}
              exportFileName={`work-plan-rencana-${selectedMonth}`}
              filters={[
                { key: "status", label: "Status", options: toOptions(WORK_PLAN_STATUS) },
                { key: "priority", label: "Prioritas", options: PRIORITY_OPTIONS },
              ]}
              canWrite={editable}
              onSave={(values, id) =>
                saveWorkPlanAction(
                  {
                    ...values,
                    department_id: selectedDeptId,
                    month_period: selectedMonth,
                    is_previous_review: false,
                  },
                  id
                )
              }
              onDelete={deleteWorkPlanAction}
            />
          </section>
        )}

        {tab === "commitment" && (
          <section className="space-y-5 rounded-xl border border-border bg-card p-6">
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                C. Konfirmasi &amp; Komitmen
              </h2>
              <p className="text-xs text-muted-foreground">
                Ringkasan prioritas utama, kebutuhan dukungan lintas departemen, serta finalisasi dokumen Work Plan.
              </p>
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

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wp-head">Department Head</Label>
                <select
                  id="wp-head"
                  disabled={!editable || isSavingHeader}
                  value={deptHeadId}
                  onChange={(e) => setDeptHeadId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <option value="">Pilih Department Head...</option>
                  {lookups.profiles.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wp-meeting-date">Tanggal Meeting</Label>
                <Input
                  id="wp-meeting-date"
                  type="date"
                  disabled={!editable || isSavingHeader}
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="wp-priorities">Prioritas Utama Bulan Ini</Label>
                <Textarea
                  id="wp-priorities"
                  rows={3}
                  disabled={!editable || isSavingHeader}
                  placeholder="Tuliskan 3–5 fokus utama departemen pada periode ini..."
                  value={priorities}
                  onChange={(e) => setPriorities(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="wp-support">
                  Dukungan / Keputusan yang Dibutuhkan
                </Label>
                <Textarea
                  id="wp-support"
                  rows={3}
                  disabled={!editable || isSavingHeader}
                  placeholder="Dukungan lintas departemen, anggaran, atau keputusan manajemen yang diperlukan..."
                  value={supportNeeded}
                  onChange={(e) => setSupportNeeded(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="wp-notes">Catatan Department Head</Label>
                <Textarea
                  id="wp-notes"
                  rows={3}
                  disabled={!editable || isSavingHeader}
                  placeholder="Catatan tambahan atau komitmen penutup..."
                  value={headNotes}
                  onChange={(e) => setHeadNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
              {editable && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSavingHeader}
                  onClick={() => handleSaveHeader("draft")}
                >
                  {isSavingHeader ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Simpan Draft
                </Button>
              )}
              {canFinalize && !isFinalized && (
                <Button
                  type="button"
                  disabled={isSavingHeader}
                  onClick={() => handleSaveHeader("finalized")}
                >
                  {isSavingHeader ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Finalisasi Work Plan
                </Button>
              )}
              {canFinalize && isFinalized && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSavingHeader}
                  onClick={() => handleSaveHeader("draft")}
                >
                  {isSavingHeader ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  Buka Kembali ke Draft
                </Button>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
