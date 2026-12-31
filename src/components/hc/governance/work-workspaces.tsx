"use client";

import {
  deleteActionItemAction,
  deleteWorkPlanAction,
  saveActionItemAction,
  saveWorkPlanAction,
} from "@/actions/hc-work";
import type {
  ActionItemData,
  WorkPlanData,
} from "@/lib/queries/hc-governance-work";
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

const ACTION_STATUS: Record<string, GovernanceTone> = {
  open: { label: "Open", className: TONE_GRAY },
  in_progress: { label: "Berjalan", className: TONE_BLUE },
  blocked: { label: "Terblokir", className: TONE_RED },
  completed: { label: "Selesai", className: TONE_GREEN },
  verified: { label: "Terverifikasi", className: TONE_GREEN },
};

function toOptions(tones: Record<string, GovernanceTone>): GovernanceOption[] {
  return Object.entries(tones).map(([value, t]) => ({ value, label: t.label }));
}

export function WorkPlanWorkspace({
  data,
  canWrite,
}: {
  data: WorkPlanData;
  canWrite: boolean;
}) {
  const { lookups } = data;
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const columns: GovernanceColumn[] = [
    { key: "month_period", label: "Periode" },
    { key: "department_name", label: "Departemen" },
    { key: "title", label: "Rencana Kerja", className: "min-w-[240px]" },
    { key: "owner_name", label: "PIC" },
    { key: "due_date", label: "Tenggat", kind: "date" },
    { key: "priority", label: "Prioritas", kind: "badge", tones: PRIORITY_TONES },
    { key: "progress_pct", label: "Progres", kind: "percent" },
    { key: "status", label: "Status", kind: "badge", tones: WORK_PLAN_STATUS },
  ];

  const fields: GovernanceField[] = [
    { name: "title", label: "Judul Rencana", type: "text", required: true, wide: true },
    {
      name: "department_id",
      label: "Departemen",
      type: "select",
      required: true,
      options: lookups.departments,
    },
    {
      name: "month_period",
      label: "Periode",
      type: "month",
      required: true,
      defaultValue: defaultMonth,
    },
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
      defaultValue: "not_started",
    },
    { name: "progress_pct", label: "Progres (%)", type: "number", step: "1", defaultValue: 0 },
    { name: "awp_ref", label: "Referensi Annual Work Plan", type: "text" },
    { name: "description", label: "Deskripsi", type: "textarea", wide: true },
    { name: "expected_result", label: "Hasil yang Diharapkan", type: "textarea", wide: true },
    { name: "success_metric", label: "Indikator Keberhasilan", type: "textarea", wide: true },
    { name: "risk_support", label: "Risiko / Dukungan Dibutuhkan", type: "textarea", wide: true },
    { name: "review_actual", label: "Review: Realisasi", type: "textarea", wide: true },
    { name: "review_obstacles", label: "Review: Kendala", type: "textarea", wide: true },
    { name: "review_follow_up", label: "Review: Tindak Lanjut", type: "textarea", wide: true },
  ];

  return (
    <HcResourceWorkspace
      title="Rencana Kerja Departemen"
      subtitle="Rencana kerja bulanan per departemen, terhubung ke KPI. Status otomatis Selesai saat progres 100%."
      entityLabel="Rencana Kerja"
      rows={data.rows}
      columns={columns}
      fields={fields}
      filters={[
        { key: "month_period", label: "Periode", options: data.months },
        { key: "department_id", label: "Departemen", options: lookups.departments },
        { key: "status", label: "Status", options: toOptions(WORK_PLAN_STATUS) },
      ]}
      canWrite={canWrite}
      onSave={saveWorkPlanAction}
      onDelete={deleteWorkPlanAction}
    />
  );
}

export function ActionItemWorkspace({
  data,
  canWrite,
}: {
  data: ActionItemData;
  canWrite: boolean;
}) {
  const { lookups } = data;

  const columns: GovernanceColumn[] = [
    { key: "title", label: "Action Item", className: "min-w-[240px]" },
    { key: "department_name", label: "Departemen" },
    { key: "assignee_name", label: "Penanggung Jawab" },
    { key: "due_date", label: "Tenggat", kind: "date" },
    {
      key: "overdue",
      label: "SLA",
      kind: "badge",
      tones: { Terlambat: { label: "Terlambat", className: TONE_RED } },
    },
    { key: "priority", label: "Prioritas", kind: "badge", tones: PRIORITY_TONES },
    { key: "progress_pct", label: "Progres", kind: "percent" },
    { key: "status", label: "Status", kind: "badge", tones: ACTION_STATUS },
  ];

  const fields: GovernanceField[] = [
    { name: "title", label: "Judul Tindakan", type: "text", required: true, wide: true },
    {
      name: "department_id",
      label: "Departemen",
      type: "select",
      required: true,
      options: lookups.departments,
    },
    {
      name: "assignee_profile_id",
      label: "Penanggung Jawab",
      type: "select",
      required: true,
      options: lookups.profiles,
    },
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
      options: toOptions(ACTION_STATUS),
      defaultValue: "open",
    },
    { name: "progress_pct", label: "Progres (%)", type: "number", step: "1", defaultValue: 0 },
    { name: "kpi_id", label: "KPI Terkait", type: "select", options: lookups.kpis },
    { name: "work_plan_id", label: "Rencana Kerja Terkait", type: "select", options: data.workPlans },
    { name: "description", label: "Deskripsi", type: "textarea", wide: true },
    { name: "expected_outcome", label: "Hasil yang Diharapkan", type: "textarea", wide: true },
    { name: "escalated_to", label: "Dieskalasi Ke", type: "text" },
    { name: "escalation_notes", label: "Catatan Eskalasi", type: "textarea", wide: true },
    { name: "verification_notes", label: "Catatan Verifikasi", type: "textarea", wide: true },
  ];

  return (
    <HcResourceWorkspace
      title="Action Items"
      subtitle="Tindak lanjut lintas departemen dari review KPI dan rencana kerja, lengkap dengan eskalasi dan verifikasi."
      entityLabel="Action Item"
      rows={data.rows}
      columns={columns}
      fields={fields}
      filters={[
        { key: "department_id", label: "Departemen", options: lookups.departments },
        { key: "status", label: "Status", options: toOptions(ACTION_STATUS) },
        { key: "assignee_profile_id", label: "PIC", options: lookups.profiles },
      ]}
      canWrite={canWrite}
      onSave={saveActionItemAction}
      onDelete={deleteActionItemAction}
    />
  );
}
