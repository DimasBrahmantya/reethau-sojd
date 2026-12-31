"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  deleteGovernanceRecord,
  GovernanceError,
  saveGovernanceRecord,
  zMonth,
  zOptDate,
  zOptNumber,
  zOptText,
  zOptUuid,
  zText,
  zUuid,
} from "@/lib/hc/governance/crud";
import {
  computeKpi,
  computeTrend,
  previousMonthPeriod,
  type KpiDirection,
} from "@/lib/hc/governance/kpi-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionResult } from "@/types/action";

function revalidateKpiPaths() {
  revalidatePath("/hc/kpi");
  revalidatePath("/hc/kpi-monitoring");
  revalidatePath("/hc/meetings");
  revalidatePath("/hc");
}

const kpiSchema = z.object({
  code: zText("Kode KPI", 40),
  name: zText("Nama KPI", 200),
  department_id: zUuid("Departemen"),
  owner_profile_id: zOptUuid(),
  unit: zText("Satuan", 20),
  period: z.enum(["monthly", "quarterly", "annually"], {
    error: "Periode KPI tidak valid.",
  }),
  direction: z.enum(["higher_better", "lower_better"], {
    error: "Arah KPI tidak valid.",
  }),
  target_value: z.number({ error: "Target wajib diisi." }).finite(),
  weight_pct: zOptNumber(),
  on_track_threshold: z.number().min(1).max(200).nullable().optional().transform((v) => v ?? 100),
  at_risk_threshold: z.number().min(0).max(200).nullable().optional().transform((v) => v ?? 80),
  data_frequency: zOptText(120),
  formula_notes: zOptText(),
  critical_rule: zOptText(),
  notes: zOptText(),
});

export async function saveKpiAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  return saveGovernanceRecord({
    table: "hc_kpis",
    schema: kpiSchema,
    input,
    id,
    entityLabel: "KPI",
    revalidate: revalidateKpiPaths,
    insertOnly: (actor) => ({ created_by: actor.id }),
    prepare: async (data, { id: kpiId }) => {
      if (data.at_risk_threshold >= data.on_track_threshold) {
        throw new GovernanceError(
          "Batas At Risk harus lebih kecil dari batas On Track."
        );
      }
      if (!kpiId) return {};
      const { data: existing } = await createAdminClient()
        .from("hc_kpis")
        .select("actual_value")
        .eq("id", kpiId)
        .maybeSingle();
      const actual = existing?.actual_value == null ? null : Number(existing.actual_value);
      const c = computeKpi(
        data.target_value,
        actual,
        data.direction as KpiDirection,
        data.on_track_threshold,
        data.at_risk_threshold
      );
      return { gap_value: c.gap, achievement_pct: c.achievementPct, status: c.status };
    },
  });
}

export async function deleteKpiAction(id: string): Promise<ActionResult> {
  return deleteGovernanceRecord({
    table: "hc_kpis",
    id,
    entityLabel: "KPI",
    revalidate: revalidateKpiPaths,
  });
}

const monitoringSchema = z.object({
  kpi_id: zUuid("KPI"),
  month_period: zMonth("Periode"),
  target_value: zOptNumber(),
  actual_value: zOptNumber(),
  data_status: z
    .enum(["recorded", "not_due", "no_data"], {
      error: "Status data tidak valid.",
    })
    .nullable()
    .optional(),
  review_date: zOptDate(),
  root_cause: zOptText(),
  risk: zOptText(),
  impact: zOptText(),
  next_action: zOptText(),
  notes: zOptText(),
});

export async function saveKpiMonitoringAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  return saveGovernanceRecord({
    table: "hc_kpi_monitoring",
    schema: monitoringSchema,
    input,
    id,
    entityLabel: "Monitoring KPI",
    revalidate: revalidateKpiPaths,
    prepare: async (data, { actor }) => {
      const admin = createAdminClient();
      const { data: kpi } = await admin
        .from("hc_kpis")
        .select("target_value, direction, on_track_threshold, at_risk_threshold")
        .eq("id", data.kpi_id)
        .single();
      if (!kpi) throw new GovernanceError("KPI tidak ditemukan.");

      const target = data.target_value ?? Number(kpi.target_value);
      const resolvedDataStatus =
        data.data_status ?? (data.actual_value == null ? "no_data" : "recorded");

      if (resolvedDataStatus === "recorded" && data.actual_value == null) {
        throw new GovernanceError(
          "Nilai aktual wajib diisi jika status data Tercatat."
        );
      }

      const effectiveActual =
        resolvedDataStatus === "recorded" ? data.actual_value : null;

      const c = computeKpi(
        target,
        effectiveActual,
        kpi.direction as KpiDirection,
        Number(kpi.on_track_threshold),
        Number(kpi.at_risk_threshold)
      );

      const { data: prev } = await admin
        .from("hc_kpi_monitoring")
        .select("achievement_pct")
        .eq("kpi_id", data.kpi_id)
        .eq("month_period", previousMonthPeriod(data.month_period))
        .maybeSingle();

      return {
        target_value: target,
        actual_value: effectiveActual,
        gap_value: c.gap,
        achievement_pct: c.achievementPct,
        status: c.status,
        data_status: resolvedDataStatus,
        trend: computeTrend(
          c.achievementPct,
          prev?.achievement_pct == null ? null : Number(prev.achievement_pct)
        ),
        prepared_by: actor.id,
      };
    },
    after: async (row) => {
      await syncKpiFromLatestEntry(String(row.kpi_id));
    },
  });
}

export async function deleteKpiMonitoringAction(
  id: string
): Promise<ActionResult> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("hc_kpi_monitoring")
    .select("kpi_id")
    .eq("id", id)
    .maybeSingle();

  const result = await deleteGovernanceRecord({
    table: "hc_kpi_monitoring",
    id,
    entityLabel: "Monitoring KPI",
    revalidate: revalidateKpiPaths,
  });
  if (result.success && data?.kpi_id) await syncKpiFromLatestEntry(data.kpi_id);
  return result;
}

/** Keeps the KPI header (actual / status) aligned with its newest recorded month. */
async function syncKpiFromLatestEntry(kpiId: string) {
  const admin = createAdminClient();
  const { data: latest } = await admin
    .from("hc_kpi_monitoring")
    .select("actual_value, gap_value, achievement_pct, status")
    .eq("kpi_id", kpiId)
    .eq("data_status", "recorded")
    .order("month_period", { ascending: false })
    .limit(1)
    .maybeSingle();

  await admin
    .from("hc_kpis")
    .update({
      actual_value: latest?.actual_value ?? null,
      gap_value: latest?.gap_value ?? null,
      achievement_pct: latest?.achievement_pct ?? null,
      status: latest?.status ?? null,
    })
    .eq("id", kpiId);
}

// ----------------------------------------------------------------------------
// KPI Exceptions (Week-4 Cross-Department Preparation)
// ----------------------------------------------------------------------------

const kpiExceptionSchema = z.object({
  kpi_id: zUuid("KPI"),
  month_period: zMonth("Periode"),
  related_department_ids: z.array(z.string().uuid()).optional().default([]),
  required_participant_ids: z.array(z.string().uuid()).optional().default([]),
  facts: zText("Fakta pendukung", 4000),
  impact_urgency: zOptText(),
  attempted_solution: zOptText(),
  proposed_support: zOptText(),
  decision_requested: zOptText(),
  priority: z.enum(["high", "medium", "low"], { error: "Prioritas tidak valid." }).default("high"),
  status: z
    .enum(["draft", "proposed", "reviewed", "closed"], {
      error: "Status exception tidak valid.",
    })
    .default("proposed"),
  evidence_url: zOptText(500),
  document_id: zOptUuid(),
});

export async function saveKpiExceptionAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  return saveGovernanceRecord({
    table: "hc_kpi_exceptions",
    schema: kpiExceptionSchema,
    input,
    id,
    entityLabel: "Exception KPI",
    revalidate: revalidateKpiPaths,
    insertOnly: (actor) => ({ proposer_profile_id: actor.id }),
    prepare: async (data) => {
      const admin = createAdminClient();
      const [kpiRes, monRes] = await Promise.all([
        admin
          .from("hc_kpis")
          .select("department_id, status")
          .eq("id", data.kpi_id)
          .single(),
        admin
          .from("hc_kpi_monitoring")
          .select("id, status")
          .eq("kpi_id", data.kpi_id)
          .eq("month_period", data.month_period)
          .maybeSingle(),
      ]);
      if (!kpiRes.data) throw new GovernanceError("KPI tidak ditemukan.");
      return {
        department_id: kpiRes.data.department_id,
        monitoring_id: monRes.data?.id ?? null,
        status_snapshot: monRes.data?.status ?? kpiRes.data.status ?? null,
      };
    },
  });
}

export async function deleteKpiExceptionAction(id: string): Promise<ActionResult> {
  return deleteGovernanceRecord({
    table: "hc_kpi_exceptions",
    id,
    entityLabel: "Exception KPI",
    revalidate: revalidateKpiPaths,
  });
}
