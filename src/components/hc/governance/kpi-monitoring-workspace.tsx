"use client";

import { useRouter } from "next/navigation";
import {
  deleteKpiMonitoringAction,
  saveKpiMonitoringAction,
} from "@/actions/hc-kpi";
import type { KpiMonitoringData } from "@/lib/queries/hc-governance-kpi";
import {
  KPI_DATA_STATUS_OPTIONS,
  KPI_DATA_STATUS_TONES,
  KPI_HEALTH_TONES,
  KPI_TREND_TONES,
} from "@/lib/hc/governance/kpi-rules";
import { HcResourceWorkspace } from "./resource-workspace";
import type { GovernanceColumn, GovernanceField } from "./types";

export function KpiMonitoringWorkspace({
  data,
  canWrite,
}: {
  data: KpiMonitoringData;
  canWrite: boolean;
}) {
  const router = useRouter();
  const { lookups, monthPeriod } = data;

  const columns: GovernanceColumn[] = [
    { key: "kpi_label", label: "KPI", className: "min-w-[220px]" },
    { key: "department_name", label: "Departemen" },
    { key: "data_status", label: "Status Data", kind: "badge", tones: KPI_DATA_STATUS_TONES },
    { key: "target_value", label: "Target", kind: "number" },
    { key: "actual_value", label: "Aktual", kind: "number" },
    { key: "gap_value", label: "Gap", kind: "number" },
    { key: "achievement_pct", label: "Capaian", kind: "percent" },
    { key: "status", label: "Status", kind: "badge", tones: KPI_HEALTH_TONES },
    { key: "trend", label: "Tren", kind: "badge", tones: KPI_TREND_TONES },
    { key: "root_cause", label: "Akar Masalah", className: "min-w-[200px]" },
    { key: "next_action", label: "Tindak Lanjut", className: "min-w-[200px]" },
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

  const onTrackCount = data.rows.filter((r) => r.status === "on_track").length;
  const atRiskCount = data.rows.filter((r) => r.status === "at_risk").length;
  const offTrackCount = data.rows.filter((r) => r.status === "off_track").length;

  return (
    <HcResourceWorkspace
      title="Monitoring KPI Bulanan"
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
          options: lookups.departments.map((d) => ({ value: d.label, label: d.label })),
        },
        {
          key: "data_status",
          label: "Status Data",
          options: KPI_DATA_STATUS_OPTIONS,
        },
      ]}
      canWrite={canWrite}
      toolbar={
        <input
          type="month"
          aria-label="Periode monitoring"
          value={monthPeriod}
          onChange={(e) => {
            if (e.target.value) router.push(`/hc/kpi-monitoring?month=${e.target.value}`);
          }}
          className="h-9 rounded-md border border-input bg-background px-3 text-xs font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        />
      }
      emptyText={`Belum ada data monitoring untuk ${monthPeriod}.`}
      onSave={saveKpiMonitoringAction}
      onDelete={deleteKpiMonitoringAction}
    />
  );
}
