"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Printer,
  Send,
} from "lucide-react";
import {
  deleteKpiExceptionAction,
  deleteKpiMonitoringAction,
  saveKpiExceptionAction,
  saveKpiMonitoringAction,
} from "@/actions/hc-kpi";
import { PageTopbar } from "@/components/layout/page-topbar";
import { Button } from "@/components/ui/button";
import {
  KPI_DATA_STATUS_OPTIONS,
  KPI_DATA_STATUS_TONES,
  KPI_HEALTH_TONES,
  KPI_TREND_TONES,
} from "@/lib/hc/governance/kpi-rules";
import { printOperationalTemplatePdf } from "@/lib/hc/governance/operational-pdf";
import type { KpiMonitoringData } from "@/lib/queries/hc-governance-kpi";
import { cn } from "@/lib/utils/cn";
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

type KpiMonTab = "review" | "exceptions" | "recommendation";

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

const EXCEPTION_STATUS_TONES: Record<string, GovernanceTone> = {
  draft: { label: "Draft", className: TONE_GRAY },
  proposed: { label: "Proposed (Week-4)", className: TONE_AMBER },
  reviewed: { label: "Reviewed", className: TONE_BLUE },
  closed: { label: "Closed", className: TONE_GREEN },
};

const EXCEPTION_STATUS_OPTIONS: GovernanceOption[] = Object.entries(
  EXCEPTION_STATUS_TONES
).map(([value, t]) => ({ value, label: t.label }));

export function KpiMonitoringWorkspace({
  data,
  canWrite,
}: {
  data: KpiMonitoringData;
  canWrite: boolean;
}) {
  const router = useRouter();
  const { lookups, monthPeriod } = data;
  const [tab, setTab] = useState<KpiMonTab>("review");

  const columns: GovernanceColumn[] = [
    { key: "kpi_label", label: "KPI", className: "min-w-[220px]" },
    { key: "department_name", label: "Departemen" },
    {
      key: "data_status",
      label: "Status Data",
      kind: "badge",
      tones: KPI_DATA_STATUS_TONES,
    },
    { key: "target_value", label: "Target", kind: "number" },
    { key: "actual_value", label: "Aktual", kind: "number" },
    { key: "gap_value", label: "Gap", kind: "number" },
    { key: "achievement_pct", label: "Capaian", kind: "percent" },
    { key: "status", label: "Status", kind: "badge", tones: KPI_HEALTH_TONES },
    { key: "trend", label: "Tren", kind: "badge", tones: KPI_TREND_TONES },
    { key: "root_cause", label: "Akar Masalah", className: "min-w-[180px]" },
    { key: "next_action", label: "Tindak Lanjut", className: "min-w-[180px]" },
  ];

  const fields: GovernanceField[] = [
    {
      name: "kpi_id",
      label: "KPI",
      type: "select",
      required: true,
      options: lookups.kpis,
      wide: true,
    },
    {
      name: "month_period",
      label: "Periode",
      type: "month",
      required: true,
      defaultValue: monthPeriod,
    },
    {
      name: "data_status",
      label: "Status Data",
      type: "select",
      required: true,
      options: KPI_DATA_STATUS_OPTIONS,
      defaultValue: "recorded",
    },
    { name: "review_date", label: "Tanggal Review", type: "date" },
    {
      name: "target_value",
      label: "Target Bulan Ini",
      type: "number",
      placeholder: "Kosongkan = target master KPI",
    },
    {
      name: "actual_value",
      label: "Aktual",
      type: "number",
      placeholder: "Wajib diisi jika Status Data = Tercatat",
    },
    { name: "root_cause", label: "Akar Masalah", type: "textarea", wide: true },
    { name: "risk", label: "Risiko", type: "textarea" },
    { name: "impact", label: "Dampak", type: "textarea" },
    { name: "next_action", label: "Tindak Lanjut", type: "textarea", wide: true },
    { name: "notes", label: "Catatan", type: "textarea", wide: true },
  ];

  const exceptionColumns: GovernanceColumn[] = [
    { key: "kpi_label", label: "KPI", className: "min-w-[200px]" },
    { key: "department_name", label: "Departemen" },
    { key: "facts", label: "Fakta / Data Pendukung", className: "min-w-[220px]" },
    {
      key: "decision_requested",
      label: "Keputusan Diminta",
      className: "min-w-[180px]",
    },
    { key: "priority", label: "Prioritas", kind: "badge", tones: PRIORITY_TONES },
    {
      key: "status",
      label: "Status",
      kind: "badge",
      tones: EXCEPTION_STATUS_TONES,
    },
    { key: "proposer_name", label: "Pengusul" },
  ];

  const exceptionFields: GovernanceField[] = [
    {
      name: "kpi_id",
      label: "KPI Bermasalah",
      type: "select",
      required: true,
      options: lookups.kpis,
      wide: true,
    },
    {
      name: "priority",
      label: "Prioritas",
      type: "select",
      required: true,
      options: PRIORITY_OPTIONS,
      defaultValue: "high",
    },
    {
      name: "status",
      label: "Status Exception",
      type: "select",
      required: true,
      options: EXCEPTION_STATUS_OPTIONS,
      defaultValue: "proposed",
    },
    {
      name: "related_department_ids",
      label: "Departemen Terkait",
      type: "multiselect",
      options: lookups.departments,
    },
    {
      name: "required_participant_ids",
      label: "Peserta Wajib (Week-4)",
      type: "multiselect",
      options: lookups.profiles,
    },
    {
      name: "facts",
      label: "Fakta / Data Pendukung",
      type: "textarea",
      required: true,
      wide: true,
    },
    { name: "impact_urgency", label: "Dampak / Urgensi", type: "textarea", wide: true },
    {
      name: "attempted_solution",
      label: "Solusi yang Sudah Dicoba",
      type: "textarea",
      wide: true,
    },
    {
      name: "proposed_support",
      label: "Usulan Dukungan Lintas Departemen",
      type: "textarea",
      wide: true,
    },
    {
      name: "decision_requested",
      label: "Keputusan yang Diminta (Week-4)",
      type: "textarea",
      wide: true,
    },
    {
      name: "document_id",
      label: "Dokumen Pendukung (Opsional)",
      type: "select",
      options: data.documents,
    },
    {
      name: "evidence_url",
      label: "Tautan Bukti Eksternal (Opsional)",
      type: "text",
      placeholder: "https://...",
    },
  ];

  const onTrackCount = data.rows.filter((r) => r.status === "on_track").length;
  const atRiskCount = data.rows.filter((r) => r.status === "at_risk").length;
  const offTrackCount = data.rows.filter((r) => r.status === "off_track").length;
  const proposedExceptions = data.exceptions.filter(
    (e) => e.status === "proposed" || e.priority === "high"
  );

  function handlePrintTemplate03() {
    printOperationalTemplatePdf({
      templateCode: "03 | DEPARTMENT KPI MONITORING & EXCEPTION PREPARATION",
      docRef: `03 | KPI MONITORING · ${monthPeriod}`,
      title: `Department KPI Monitoring & Exception Preparation — ${monthPeriod}`,
      subtitle: "Minggu 3 • PREPARE • Validasi Department KPI dan persiapan exception untuk rapat Minggu ke-4.",
      sections: [
        {
          heading: "Ringkasan Periode",
          keyValues: [
            { label: "Periode", value: monthPeriod },
            { label: "Total KPI Dimonitor", value: data.rows.length },
            {
              label: "Distribusi Status",
              value: `On Track: ${onTrackCount} · At Risk: ${atRiskCount} · Off Track: ${offTrackCount}`,
            },
            { label: "Total Exception Lintas Dept", value: data.exceptions.length },
          ],
        },
        {
          heading: "A. REVIEW KINERJA DAN PROGRAM",
          headers: [
            "No.",
            "KPI",
            "Departemen",
            "Target",
            "Aktual",
            "Capaian",
            "Status",
            "Akar Masalah",
            "Tindak Lanjut",
          ],
          rows: data.rows.map((e, idx) => [
            idx + 1,
            String(e.kpi_label ?? "-"),
            String(e.department_name ?? "-"),
            `${e.target_value ?? "-"} ${e.unit ?? ""}`.trim(),
            e.actual_value == null
              ? KPI_DATA_STATUS_TONES[
                  String(e.data_status) as keyof typeof KPI_DATA_STATUS_TONES
                ]?.label ?? "-"
              : `${e.actual_value} ${e.unit ?? ""}`.trim(),
            e.achievement_pct == null ? "-" : `${e.achievement_pct}%`,
            e.status
              ? KPI_HEALTH_TONES[String(e.status) as keyof typeof KPI_HEALTH_TONES]
                  ?.label ?? String(e.status)
              : "-",
            String(e.root_cause ?? "-"),
            String(e.next_action ?? "-"),
          ]),
        },
        {
          heading: "B. EXCEPTION / ISU KPI LINTAS DEPARTEMEN",
          headers: [
            "No.",
            "KPI",
            "Departemen",
            "Fakta Pendukung",
            "Dampak / Urgensi",
            "Usulan Dukungan",
            "Keputusan Diminta",
            "Status",
          ],
          rows: data.exceptions.map((ex, idx) => [
            idx + 1,
            String(ex.kpi_label ?? "-"),
            String(ex.department_name ?? "-"),
            String(ex.facts ?? "-"),
            String(ex.impact_urgency ?? "-"),
            String(ex.proposed_support ?? "-"),
            String(ex.decision_requested ?? "-"),
            EXCEPTION_STATUS_TONES[String(ex.status)]?.label ?? String(ex.status),
          ]),
        },
      ],
      signatures: [
        { role: "Disusun oleh" },
        { role: "Diperiksa oleh" },
        { role: "Disetujui oleh" },
      ],
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="03 | Monitoring KPI & Exception"
        subtitle="Validasi realisasi KPI bulanan dan siapkan exception lintas departemen untuk rapat Minggu ke-4."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              aria-label="Periode monitoring"
              value={monthPeriod}
              onChange={(e) => {
                if (e.target.value)
                  router.push(`/hc/kpi-monitoring?month=${e.target.value}`);
              }}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            />
            <Button size="sm" variant="outline" onClick={handlePrintTemplate03}>
              <Printer className="h-4 w-4" />
              Cetak PDF (03)
            </Button>
          </div>
        }
      />

      <div className="flex flex-1 flex-col gap-5 p-6 xl:px-8">
        {/* 3 Tabs */}
        <div
          role="tablist"
          aria-label="Bagian KPI Monitoring"
          className="inline-flex flex-wrap gap-1 self-start rounded-lg border border-border bg-card p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "review"}
            onClick={() => setTab("review")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
              tab === "review"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            A. Review Kinerja ({data.rows.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "exceptions"}
            onClick={() => setTab("exceptions")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
              tab === "exceptions"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            B. Exception Lintas Dept ({data.exceptions.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "recommendation"}
            onClick={() => setTab("recommendation")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
              tab === "recommendation"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Send className="h-3.5 w-3.5" />
            C. Rekomendasi W4 ({proposedExceptions.length})
          </button>
        </div>

        {tab === "review" && (
          <section className="rounded-xl border border-border bg-card p-5">
            <HcResourceWorkspace
              embedded
              title="A. Review Kinerja Bulanan"
              subtitle="Input realisasi KPI per bulan. Status, gap, dan tren dihitung otomatis dari target dan ambang KPI."
              entityLabel="Monitoring KPI"
              rows={data.rows}
              columns={columns}
              fields={fields}
              stats={[
                { label: `Total (${monthPeriod})`, value: data.rows.length },
                { label: "On Track", value: onTrackCount, tone: "green" },
                { label: "At Risk", value: atRiskCount, tone: "amber" },
                { label: "Off Track", value: offTrackCount, tone: "red" },
              ]}
              exportFileName={`hc-kpi-monitoring-${monthPeriod}`}
              filters={[
                {
                  key: "department_name",
                  label: "Departemen",
                  options: lookups.departments.map((d) => ({
                    value: d.label,
                    label: d.label,
                  })),
                },
                {
                  key: "data_status",
                  label: "Status Data",
                  options: KPI_DATA_STATUS_OPTIONS,
                },
              ]}
              canWrite={canWrite}
              emptyText={`Belum ada data monitoring untuk ${monthPeriod}.`}
              onSave={saveKpiMonitoringAction}
              onDelete={deleteKpiMonitoringAction}
            />
          </section>
        )}

        {tab === "exceptions" && (
          <section className="rounded-xl border border-border bg-card p-5">
            <HcResourceWorkspace
              embedded
              title="B. Exception / Isu KPI Lintas Departemen"
              subtitle="Angkat KPI yang memerlukan dukungan atau keputusan bersama pada rapat Cross-Department KPI Review Minggu ke-4."
              entityLabel="Exception KPI"
              rows={data.exceptions}
              columns={exceptionColumns}
              fields={exceptionFields}
              exportFileName={`hc-kpi-exceptions-${monthPeriod}`}
              filters={[
                {
                  key: "status",
                  label: "Status",
                  options: EXCEPTION_STATUS_OPTIONS,
                },
                {
                  key: "priority",
                  label: "Prioritas",
                  options: PRIORITY_OPTIONS,
                },
              ]}
              canWrite={canWrite}
              emptyText={`Belum ada exception KPI untuk ${monthPeriod}.`}
              onSave={(values, id) =>
                saveKpiExceptionAction(
                  { ...values, month_period: monthPeriod },
                  id
                )
              }
              onDelete={deleteKpiExceptionAction}
            />
          </section>
        )}

        {tab === "recommendation" && (
          <section className="space-y-4 rounded-xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-foreground">
                  C. Rekomendasi Agenda Rapat Minggu ke-4 ({monthPeriod})
                </h2>
                <p className="text-xs text-muted-foreground">
                  Daftar otomatis exception KPI prioritas tinggi / berstatus Proposed yang perlu dibahas di rapat Cross-Department Review.
                </p>
              </div>
              <Link
                href="/hc/meetings"
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Buka Meeting &amp; Review W4
              </Link>
            </div>

            {proposedExceptions.length === 0 ? (
              <div className="rounded-lg border border-border bg-background p-8 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-600" />
                <p className="mt-2 text-sm font-semibold text-foreground">
                  Tidak ada exception prioritas untuk periode {monthPeriod}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tambahkan exception di Bagian B jika ada KPI yang membutuhkan dukungan lintas departemen.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {proposedExceptions.map((ex, idx) => (
                  <div
                    key={ex.id}
                    className="rounded-lg border border-border bg-background p-4 text-sm space-y-2"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-xs font-bold text-primary">
                        #{idx + 1}
                      </span>
                      <span className="font-semibold text-foreground">
                        {String(ex.kpi_label)}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        ({String(ex.department_name)})
                      </span>
                      <span
                        className={cn(
                          "ml-auto inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium",
                          EXCEPTION_STATUS_TONES[String(ex.status)]?.className ??
                            TONE_GRAY
                        )}
                      >
                        {EXCEPTION_STATUS_TONES[String(ex.status)]?.label ??
                          String(ex.status)}
                      </span>
                    </div>
                    <p className="text-xs text-foreground">
                      <strong>Fakta:</strong> {String(ex.facts)}
                    </p>
                    {ex.proposed_support && (
                      <p className="text-xs text-muted-foreground">
                        <strong>Usulan Dukungan:</strong>{" "}
                        {String(ex.proposed_support)}
                      </p>
                    )}
                    {ex.decision_requested && (
                      <p className="text-xs text-muted-foreground">
                        <strong>Keputusan Diminta:</strong>{" "}
                        {String(ex.decision_requested)}
                      </p>
                    )}
                    {(ex.document_label || ex.evidence_url) && (
                      <p className="text-xs text-muted-foreground">
                        <strong>Bukti:</strong>{" "}
                        {[ex.document_label, ex.evidence_url]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
