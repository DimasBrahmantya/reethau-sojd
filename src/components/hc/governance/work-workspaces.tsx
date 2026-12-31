"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, ShieldCheck, XCircle } from "lucide-react";
import {
  deleteActionItemAction,
  deleteWorkPlanAction,
  saveActionItemAction,
  saveWorkPlanAction,
  verifyActionItemAction,
} from "@/actions/hc-work";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  type GovernanceRow,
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
  completed: { label: "Selesai", className: TONE_AMBER },
  verified: { label: "Terverifikasi", className: TONE_GREEN },
};

const EDITABLE_ACTION_STATUS_OPTIONS: GovernanceOption[] = [
  { value: "open", label: "Open" },
  { value: "in_progress", label: "Berjalan" },
  { value: "blocked", label: "Terblokir" },
  { value: "completed", label: "Selesai" },
];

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

  const completedCount = data.rows.filter((r) => r.status === "completed").length;
  const inProgressCount = data.rows.filter((r) => r.status === "in_progress").length;
  const delayedCount = data.rows.filter((r) => r.status === "delayed").length;

  return (
    <HcResourceWorkspace
      title="Rencana Kerja Departemen"
      subtitle="Rencana kerja bulanan per departemen, terhubung ke KPI. Status otomatis Selesai saat progres 100%."
      entityLabel="Rencana Kerja"
      rows={data.rows}
      columns={columns}
      fields={fields}
      stats={[
        { label: "Total Rencana", value: data.rows.length },
        { label: "Berjalan", value: inProgressCount, tone: "blue" },
        { label: "Selesai", value: completedCount, tone: "green" },
        { label: "Terlambat", value: delayedCount, tone: "red" },
      ]}
      exportFileName="hc-rencana-kerja"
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
  canVerify,
}: {
  data: ActionItemData;
  canWrite: boolean;
  canVerify: boolean;
}) {
  const router = useRouter();
  const { lookups } = data;
  const [verifyingRow, setVerifyingRow] = useState<GovernanceRow | null>(null);
  const [verifyNotes, setVerifyNotes] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, startVerify] = useTransition();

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
      options: EDITABLE_ACTION_STATUS_OPTIONS,
      defaultValue: "open",
    },
    { name: "progress_pct", label: "Progres (%)", type: "number", step: "1", defaultValue: 0 },
    { name: "kpi_id", label: "KPI Terkait", type: "select", options: lookups.kpis },
    { name: "work_plan_id", label: "Rencana Kerja Terkait", type: "select", options: data.workPlans },
    { name: "description", label: "Deskripsi", type: "textarea", wide: true },
    { name: "expected_outcome", label: "Hasil yang Diharapkan", type: "textarea", wide: true },
    { name: "escalated_to", label: "Dieskalasi Ke", type: "text" },
    { name: "escalation_notes", label: "Catatan Eskalasi", type: "textarea", wide: true },
  ];

  const completedCount = data.rows.filter((r) => r.status === "completed").length;
  const verifiedCount = data.rows.filter((r) => r.status === "verified").length;
  const overdueCount = data.rows.filter((r) => r.overdue === "Terlambat").length;

  function openVerify(row: GovernanceRow) {
    setVerifyingRow(row);
    setVerifyNotes(String(row.verification_notes ?? ""));
    setVerifyError(null);
  }

  function handleVerifyDecision(decision: "verify" | "reject") {
    if (!verifyingRow) return;
    setVerifyError(null);
    startVerify(async () => {
      const res = await verifyActionItemAction(verifyingRow.id, decision, verifyNotes);
      if (!res.success) {
        setVerifyError(res.error);
        return;
      }
      setVerifyingRow(null);
      setVerifyNotes("");
      router.refresh();
    });
  }

  return (
    <>
      <HcResourceWorkspace
        title="Action Items"
        subtitle="Tindak lanjut lintas departemen dari review KPI dan rencana kerja. Status Selesai memerlukan verifikasi HC Head agar menjadi Terverifikasi."
        entityLabel="Action Item"
        rows={data.rows}
        columns={columns}
        fields={fields}
        stats={[
          { label: "Total Action", value: data.rows.length },
          {
            label: "Menunggu Verifikasi",
            value: completedCount,
            tone: "amber",
            hint: "Status Selesai",
          },
          { label: "Terverifikasi", value: verifiedCount, tone: "green" },
          { label: "Terlambat", value: overdueCount, tone: "red" },
        ]}
        exportFileName="hc-action-items"
        filters={[
          { key: "department_id", label: "Departemen", options: lookups.departments },
          { key: "status", label: "Status", options: toOptions(ACTION_STATUS) },
          { key: "assignee_profile_id", label: "PIC", options: lookups.profiles },
        ]}
        canWrite={canWrite}
        canEditRow={(row) => row.status !== "verified"}
        canDeleteRow={(row) => row.status !== "verified"}
        rowActions={(row) =>
          canVerify && (row.status === "completed" || row.status === "verified") ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-xs text-primary hover:bg-secondary"
              onClick={() => openVerify(row)}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {row.status === "verified" ? "Tinjau" : "Verifikasi"}
            </Button>
          ) : null
        }
        onSave={saveActionItemAction}
        onDelete={deleteActionItemAction}
      />

      <Dialog
        open={Boolean(verifyingRow)}
        onOpenChange={(open) => {
          if (!open) setVerifyingRow(null);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Verifikasi Action Item</DialogTitle>
            <DialogDescription>
              {verifyingRow ? String(verifyingRow.title) : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {verifyingRow && (
              <div className="rounded-md border border-border bg-secondary/40 p-3 text-xs space-y-1">
                <p>
                  <span className="text-muted-foreground">PIC:</span>{" "}
                  <strong>{String(verifyingRow.assignee_name ?? "-")}</strong> ·{" "}
                  <span className="text-muted-foreground">Departemen:</span>{" "}
                  <strong>{String(verifyingRow.department_name ?? "-")}</strong>
                </p>
                {verifyingRow.expected_outcome && (
                  <p>
                    <span className="text-muted-foreground">Hasil diharapkan:</span>{" "}
                    {String(verifyingRow.expected_outcome)}
                  </p>
                )}
                {verifyingRow.verified_by_name && (
                  <p>
                    <span className="text-muted-foreground">Diverifikasi oleh:</span>{" "}
                    <strong>{String(verifyingRow.verified_by_name)}</strong>
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="verify-notes">
                Catatan Verifikasi (wajib jika menolak)
              </Label>
              <Textarea
                id="verify-notes"
                rows={3}
                placeholder="Catatan hasil pengecekan atau alasan pengembalian..."
                value={verifyNotes}
                onChange={(e) => setVerifyNotes(e.target.value)}
              />
            </div>

            {verifyError && (
              <p role="alert" className="text-sm text-destructive">
                {verifyError}
              </p>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isVerifying}
              onClick={() => setVerifyingRow(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isVerifying}
              onClick={() => handleVerifyDecision("reject")}
            >
              {isVerifying ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <XCircle className="h-4 w-4" />
              )}
              Tolak (Kembalikan)
            </Button>
            {verifyingRow?.status === "completed" && (
              <Button
                type="button"
                disabled={isVerifying}
                onClick={() => handleVerifyDecision("verify")}
              >
                {isVerifying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                Verifikasi
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
