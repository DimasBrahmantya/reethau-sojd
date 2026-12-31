"use client";

import { deleteKpiAction, saveKpiAction } from "@/actions/hc-kpi";
import type { KpiWorkspaceData } from "@/lib/queries/hc-governance-kpi";
import {
  KPI_DIRECTION_OPTIONS,
  KPI_HEALTH_TONES,
  KPI_PERIOD_OPTIONS,
} from "@/lib/hc/governance/kpi-rules";
import { HcResourceWorkspace } from "./resource-workspace";
import type { GovernanceColumn, GovernanceField } from "./types";

export function KpiWorkspace({
  data,
  canWrite,
}: {
  data: KpiWorkspaceData;
  canWrite: boolean;
}) {
  const { lookups } = data;

  const columns: GovernanceColumn[] = [
    { key: "code", label: "Kode" },
    { key: "name", label: "Nama KPI", className: "min-w-[220px]" },
    { key: "department_name", label: "Departemen" },
    { key: "owner_name", label: "PIC" },
    { key: "unit", label: "Satuan" },
    { key: "target_value", label: "Target", kind: "number" },
    { key: "actual_value", label: "Aktual", kind: "number" },
    { key: "achievement_pct", label: "Capaian", kind: "percent" },
    { key: "status", label: "Status", kind: "badge", tones: KPI_HEALTH_TONES },
  ];

  const fields: GovernanceField[] = [
    { name: "code", label: "Kode KPI", type: "text", required: true },
    { name: "name", label: "Nama KPI", type: "text", required: true },
    {
      name: "department_id",
      label: "Departemen",
      type: "select",
      required: true,
      options: lookups.departments,
    },
    {
      name: "owner_profile_id",
      label: "PIC / Pemilik KPI",
      type: "select",
      options: lookups.profiles,
    },
    { name: "unit", label: "Satuan", type: "text", required: true, defaultValue: "%" },
    {
      name: "period",
      label: "Periode Pengukuran",
      type: "select",
      required: true,
      options: KPI_PERIOD_OPTIONS,
      defaultValue: "monthly",
    },
    {
      name: "direction",
      label: "Arah Penilaian",
      type: "select",
      required: true,
      options: KPI_DIRECTION_OPTIONS,
      defaultValue: "higher_better",
    },
    { name: "target_value", label: "Target", type: "number", required: true },
    { name: "weight_pct", label: "Bobot (%)", type: "number" },
    {
      name: "on_track_threshold",
      label: "Batas On Track (% capaian)",
      type: "number",
      defaultValue: 100,
    },
    {
      name: "at_risk_threshold",
      label: "Batas At Risk (% capaian)",
      type: "number",
      defaultValue: 80,
    },
    { name: "data_frequency", label: "Frekuensi Data", type: "text" },
    { name: "formula_notes", label: "Rumus / Cara Hitung", type: "textarea", wide: true },
    { name: "critical_rule", label: "Aturan Kritis", type: "textarea", wide: true },
    { name: "notes", label: "Catatan", type: "textarea", wide: true },
  ];

  return (
    <HcResourceWorkspace
      title="KPI Departemen"
      subtitle="Master KPI per departemen: target, arah penilaian, dan ambang status. Nilai aktual otomatis mengikuti Monitoring KPI bulan terakhir."
      entityLabel="KPI"
      rows={data.rows}
      columns={columns}
      fields={fields}
      filters={[
        { key: "department_id", label: "Departemen", options: lookups.departments },
        {
          key: "status",
          label: "Status",
          options: Object.entries(KPI_HEALTH_TONES).map(([value, t]) => ({
            value,
            label: t.label,
          })),
        },
      ]}
      canWrite={canWrite}
      onSave={saveKpiAction}
      onDelete={deleteKpiAction}
    />
  );
}
