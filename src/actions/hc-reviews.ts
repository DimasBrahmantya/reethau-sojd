"use server";

import { revalidatePath } from "next/cache";
import {
  AuthError,
  requireHcHead,
  requireHcMember,
  requireHcValidator,
} from "@/lib/auth/guard";
import { isHcHeadAccess, isHcValidatorAccess } from "@/lib/auth/roles";
import {
  deriveOverallReviewStatus,
  evaluateKpiForMonth,
  type KpiThresholds,
} from "@/lib/hc/kpi-status";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  closeCorrectiveActionSchema,
  createCorrectiveActionSchema,
  escalateCorrectiveActionSchema,
  updateCorrectiveActionProgressSchema,
  upsertKpiMonthlyActualSchema,
  upsertMonthlyReviewSchema,
  upsertQuarterlyReviewSchema,
  type CloseCorrectiveActionInput,
  type CreateCorrectiveActionInput,
  type EscalateCorrectiveActionInput,
  type UpdateCorrectiveActionProgressInput,
  type UpsertKpiMonthlyActualInput,
  type UpsertMonthlyReviewInput,
  type UpsertQuarterlyReviewInput,
} from "@/lib/validators/hc-reviews";
import type { ActionResult } from "@/types/action";
import type {
  HcCorrectiveActionStatus,
  HcKpiFrequency,
  HcPerformanceStatus,
} from "@/types/database";

function revalidateHcReviewPaths() {
  revalidatePath("/hc");
  revalidatePath("/hc/reviews");
  revalidatePath("/hc/planning");
}

function toNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Records or updates a KPI's actual value for a given month (1..12),
 * recalculates achievement % and status using `kpi-status.ts`, and syncs `hc_program_kpis`.
 */
export async function upsertKpiMonthlyActualAction(
  input: UpsertKpiMonthlyActualInput
): Promise<
  ActionResult<{
    kpiId: string;
    month: number;
    achievementPct: number;
    status: HcPerformanceStatus;
  }>
> {
  try {
    const user = await requireHcValidator();
    const parsed = upsertKpiMonthlyActualSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Data realisasi KPI tidak valid. Periksa kembali isian Anda.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();

    const [yearRes, kpiRes, existingEntryRes] = await Promise.all([
      supabase
        .from("hc_planning_years")
        .select("id, on_track_min_pct, at_risk_min_pct")
        .eq("id", parsed.data.planningYearId)
        .maybeSingle(),
      supabase
        .from("hc_program_kpis")
        .select("id, program_id, tracking_frequency, target_value")
        .eq("id", parsed.data.kpiId)
        .maybeSingle(),
      supabase
        .from("hc_kpi_monthly_entries")
        .select("id, target_value")
        .eq("kpi_id", parsed.data.kpiId)
        .eq("month", parsed.data.month)
        .maybeSingle(),
    ]);

    if (yearRes.error || !yearRes.data) {
      return {
        success: false,
        error: "Tahun perencanaan tidak ditemukan.",
      };
    }
    if (kpiRes.error || !kpiRes.data) {
      return {
        success: false,
        error: "KPI program tidak ditemukan.",
      };
    }

    const thresholds: KpiThresholds = {
      onTrackMinPct: toNumber(yearRes.data.on_track_min_pct, 100),
      atRiskMinPct: toNumber(yearRes.data.at_risk_min_pct, 70),
    };

    const frequency = kpiRes.data.tracking_frequency as HcKpiFrequency;
    const baseTarget = toNumber(kpiRes.data.target_value, 0);

    // For monthly KPIs: use explicit targetValue if provided, else existing entry target, else KPI default target.
    // For annual KPIs: always evaluate against annual target_value (pro-rata at month).
    const monthlyEntryTarget =
      frequency === "monthly"
        ? parsed.data.targetValue !== undefined
          ? parsed.data.targetValue
          : existingEntryRes.data
            ? toNumber(existingEntryRes.data.target_value, baseTarget)
            : baseTarget
        : Math.round(((baseTarget * parsed.data.month) / 12) * 100) / 100;

    const evaluation = evaluateKpiForMonth({
      trackingFrequency: frequency,
      month: parsed.data.month,
      targetValue: frequency === "annual" ? baseTarget : monthlyEntryTarget,
      actualValue: parsed.data.actualValue,
      thresholds,
    });

    const { error: upsertError } = await supabase
      .from("hc_kpi_monthly_entries")
      .upsert(
        {
          kpi_id: parsed.data.kpiId,
          month: parsed.data.month,
          target_value: monthlyEntryTarget,
          actual_value: parsed.data.actualValue,
          achievement_pct: evaluation.achievementPct,
          performance_status: evaluation.status,
          notes: parsed.data.notes,
          updated_by: user.id,
        },
        { onConflict: "kpi_id,month" }
      );

    if (upsertError) {
      return {
        success: false,
        error: mapPostgresError(
          upsertError,
          "Gagal menyimpan realisasi KPI bulanan."
        ),
      };
    }

    // Sync parent `hc_program_kpis` with the latest recorded month entry
    const { data: allEntries } = await supabase
      .from("hc_kpi_monthly_entries")
      .select("month, target_value, actual_value, achievement_pct, performance_status")
      .eq("kpi_id", parsed.data.kpiId)
      .order("month", { ascending: false })
      .limit(1);

    const latestEntry = allEntries?.[0];
    if (latestEntry) {
      await supabase
        .from("hc_program_kpis")
        .update({
          actual_value: toNumber(latestEntry.actual_value, 0),
          achievement_pct: toNumber(latestEntry.achievement_pct, 0),
          performance_status:
            latestEntry.performance_status as HcPerformanceStatus,
        })
        .eq("id", parsed.data.kpiId);
    }

    revalidateHcReviewPaths();
    return {
      success: true,
      message: "Realisasi KPI berhasil diperbarui.",
      data: {
        kpiId: parsed.data.kpiId,
        month: parsed.data.month,
        achievementPct: evaluation.achievementPct,
        status: evaluation.status,
      },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan realisasi KPI.",
    };
  }
}

/**
 * Saves or updates the Monthly Review summary & deviations notes for a planning year + month.
 * Automatically derives `overall_status` from all KPI statuses for that month.
 */
export async function upsertMonthlyReviewAction(
  input: UpsertMonthlyReviewInput
): Promise<ActionResult<{ id: string; overallStatus: HcPerformanceStatus }>> {
  try {
    const user = await requireHcValidator();
    const parsed = upsertMonthlyReviewSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Data review bulanan tidak valid. Periksa kembali isian Anda.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();

    const [yearRes, programsRes] = await Promise.all([
      supabase
        .from("hc_planning_years")
        .select("id, on_track_min_pct, at_risk_min_pct")
        .eq("id", parsed.data.planningYearId)
        .maybeSingle(),
      supabase
        .from("hc_programs")
        .select("id")
        .eq("planning_year_id", parsed.data.planningYearId),
    ]);

    if (yearRes.error || !yearRes.data) {
      return {
        success: false,
        error: "Tahun perencanaan tidak ditemukan.",
      };
    }

    const thresholds: KpiThresholds = {
      onTrackMinPct: toNumber(yearRes.data.on_track_min_pct, 100),
      atRiskMinPct: toNumber(yearRes.data.at_risk_min_pct, 70),
    };

    const programIds = (programsRes.data ?? []).map((p) => p.id);
    const kpisRes =
      programIds.length > 0
        ? await supabase
            .from("hc_program_kpis")
            .select("id, tracking_frequency, target_value, actual_value")
            .in("program_id", programIds)
        : { data: [] };

    const kpis = kpisRes.data ?? [];
    const kpiIds = kpis.map((k) => k.id);

    const entriesRes =
      kpiIds.length > 0
        ? await supabase
            .from("hc_kpi_monthly_entries")
            .select("kpi_id, month, target_value, actual_value")
            .in("kpi_id", kpiIds)
            .lte("month", parsed.data.month)
        : { data: [] };

    const entriesByKpi = new Map<
      string,
      Array<{ month: number; target_value: number; actual_value: number }>
    >();
    for (const row of entriesRes.data ?? []) {
      const list = entriesByKpi.get(row.kpi_id) ?? [];
      list.push({
        month: toNumber(row.month),
        target_value: toNumber(row.target_value),
        actual_value: toNumber(row.actual_value),
      });
      entriesByKpi.set(row.kpi_id, list);
    }

    const statuses: HcPerformanceStatus[] = kpis.map((kpi) => {
      const entries = entriesByKpi.get(kpi.id) ?? [];
      const exact = entries.find((e) => e.month === parsed.data.month);
      const freq = kpi.tracking_frequency as HcKpiFrequency;
      const baseTarget = toNumber(kpi.target_value, 0);

      let targetVal = baseTarget;
      let actualVal = 0;

      if (freq === "monthly") {
        targetVal = exact ? exact.target_value : baseTarget;
        actualVal = exact ? exact.actual_value : 0;
      } else {
        const sortedPrior = [...entries].sort((a, b) => b.month - a.month);
        targetVal = baseTarget;
        actualVal =
          exact?.actual_value ??
          sortedPrior[0]?.actual_value ??
          toNumber(kpi.actual_value, 0);
      }

      return evaluateKpiForMonth({
        trackingFrequency: freq,
        month: parsed.data.month,
        targetValue: targetVal,
        actualValue: actualVal,
        thresholds,
      }).status;
    });

    const overallStatus = deriveOverallReviewStatus(statuses);

    const { data: saved, error: upsertError } = await supabase
      .from("hc_monthly_reviews")
      .upsert(
        {
          planning_year_id: parsed.data.planningYearId,
          month: parsed.data.month,
          summary: parsed.data.summary,
          deviations_notes: parsed.data.deviationsNotes,
          overall_status: overallStatus,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        },
        { onConflict: "planning_year_id,month" }
      )
      .select("id")
      .single();

    if (upsertError || !saved) {
      return {
        success: false,
        error: mapPostgresError(
          upsertError,
          "Gagal menyimpan ringkasan review bulanan."
        ),
      };
    }

    await supabase.from("hc_audit_logs").insert({
      planning_year_id: parsed.data.planningYearId,
      entity_type: "monthly_review",
      entity_id: saved.id,
      action: "save_monthly_review",
      note: parsed.data.summary,
      metadata: {
        month: parsed.data.month,
        overall_status: overallStatus,
      },
      actor_profile_id: user.id,
    });

    revalidateHcReviewPaths();
    return {
      success: true,
      message: "Ringkasan review bulanan berhasil disimpan.",
      data: { id: saved.id, overallStatus },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan review bulanan.",
    };
  }
}

/**
 * Creates a Recovery Action (from At Risk) or Escalation to HC Head (from Critical).
 */
export async function createCorrectiveActionAction(
  input: CreateCorrectiveActionInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcValidator();
    const parsed = createCorrectiveActionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Data corrective action tidak valid. Periksa kembali isian Anda.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();

    // Ensure assigned owner is an active HC member or superadmin
    const [hcMemberRes, ownerProfileRes] = await Promise.all([
      supabase
        .from("hc_members")
        .select("id")
        .eq("profile_id", parsed.data.ownerProfileId)
        .eq("is_active", true)
        .maybeSingle(),
      supabase
        .from("profiles")
        .select("id, role")
        .eq("id", parsed.data.ownerProfileId)
        .maybeSingle(),
    ]);

    if (!hcMemberRes.data && ownerProfileRes.data?.role !== "superadmin") {
      return {
        success: false,
        error: "Action Owner harus merupakan anggota aktif tim HC.",
      };
    }

    const isEscalation =
      parsed.data.actionType === "escalation" ||
      parsed.data.triggerStatus === "critical";

    const initialStatus: HcCorrectiveActionStatus = isEscalation
      ? "escalated"
      : "open";

    const { data: created, error: insertError } = await supabase
      .from("hc_corrective_actions")
      .insert({
        planning_year_id: parsed.data.planningYearId,
        monthly_review_id: parsed.data.monthlyReviewId ?? null,
        program_id: parsed.data.programId ?? null,
        kpi_id: parsed.data.kpiId ?? null,
        action_type: isEscalation ? "escalation" : "recovery",
        trigger_status: parsed.data.triggerStatus,
        issue_description: parsed.data.issueDescription,
        action_plan: parsed.data.actionPlan,
        owner_profile_id: parsed.data.ownerProfileId,
        deadline: parsed.data.deadline,
        status: initialStatus,
        escalated_to_hc_head: isEscalation,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (insertError || !created) {
      return {
        success: false,
        error: mapPostgresError(
          insertError,
          "Gagal membuat corrective action."
        ),
      };
    }

    await supabase.from("hc_audit_logs").insert({
      planning_year_id: parsed.data.planningYearId,
      entity_type: "corrective_action",
      entity_id: created.id,
      action: isEscalation ? "escalate_action" : "create_recovery_action",
      note: parsed.data.issueDescription,
      metadata: {
        action_type: isEscalation ? "escalation" : "recovery",
        trigger_status: parsed.data.triggerStatus,
        owner_profile_id: parsed.data.ownerProfileId,
        deadline: parsed.data.deadline,
        program_id: parsed.data.programId ?? null,
        kpi_id: parsed.data.kpiId ?? null,
      },
      actor_profile_id: user.id,
    });

    revalidateHcReviewPaths();
    return {
      success: true,
      message: isEscalation
        ? "Eskalasi ke HC Head berhasil dibuat dan masuk daftar monitoring."
        : "Recovery Action berhasil dibuat dan ditugaskan ke Action Owner.",
      data: { id: created.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat corrective action.",
    };
  }
}

/**
 * Action Owner or Validator updates the progress status of an open corrective action.
 */
export async function updateCorrectiveActionProgressAction(
  input: UpdateCorrectiveActionProgressInput
): Promise<ActionResult<{ id: string; status: HcCorrectiveActionStatus }>> {
  try {
    const user = await requireHcMember();
    const parsed = updateCorrectiveActionProgressSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Data update progres corrective action tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from("hc_corrective_actions")
      .select("id, planning_year_id, owner_profile_id, status")
      .eq("id", parsed.data.actionId)
      .maybeSingle();

    if (fetchError || !existing) {
      return {
        success: false,
        error: "Corrective action tidak ditemukan.",
      };
    }

    const isValidator = isHcValidatorAccess(user.role, user.hcRole);
    const isOwner = existing.owner_profile_id === user.id;
    if (!isValidator && !isOwner) {
      return {
        success: false,
        error:
          "Hanya Action Owner atau Supervisor / HC Head yang dapat memperbarui progres aksi ini.",
      };
    }

    if (existing.status === "closed") {
      return {
        success: false,
        error: "Corrective action yang sudah ditutup tidak dapat diubah lagi.",
      };
    }

    const { error: updateError } = await supabase
      .from("hc_corrective_actions")
      .update({
        status: parsed.data.status,
        resolution_note: parsed.data.resolutionNote,
      })
      .eq("id", existing.id);

    if (updateError) {
      return {
        success: false,
        error: mapPostgresError(
          updateError,
          "Gagal memperbarui progres corrective action."
        ),
      };
    }

    revalidateHcReviewPaths();
    return {
      success: true,
      message: "Progres corrective action berhasil diperbarui.",
      data: { id: existing.id, status: parsed.data.status },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memperbarui progres corrective action.",
    };
  }
}

/**
 * Closes a corrective action (`Issue Resolved = Yes`) with mandatory closing notes.
 * Escalated actions require HC Head / Superadmin to close.
 */
export async function closeCorrectiveActionAction(
  input: CloseCorrectiveActionInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcValidator();
    const parsed = closeCorrectiveActionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Catatan penutupan wajib diisi minimal 3 karakter.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from("hc_corrective_actions")
      .select("id, planning_year_id, status, action_type, escalated_to_hc_head")
      .eq("id", parsed.data.actionId)
      .maybeSingle();

    if (fetchError || !existing) {
      return {
        success: false,
        error: "Corrective action tidak ditemukan.",
      };
    }

    if (existing.status === "closed") {
      return {
        success: false,
        error: "Corrective action ini sudah ditutup sebelumnya.",
      };
    }

    if (
      (existing.escalated_to_hc_head || existing.action_type === "escalation") &&
      !isHcHeadAccess(user.role, user.hcRole)
    ) {
      return {
        success: false,
        error:
          "Hanya HC Head atau Superadmin yang dapat menutup aksi yang sudah dieskalasi ke HC Head.",
      };
    }

    const { error: updateError } = await supabase
      .from("hc_corrective_actions")
      .update({
        status: "closed",
        resolution_note: parsed.data.resolutionNote,
        closed_by: user.id,
        closed_at: new Date().toISOString(),
      })
      .eq("id", existing.id);

    if (updateError) {
      return {
        success: false,
        error: mapPostgresError(
          updateError,
          "Gagal menutup corrective action."
        ),
      };
    }

    await supabase.from("hc_audit_logs").insert({
      planning_year_id: existing.planning_year_id,
      entity_type: "corrective_action",
      entity_id: existing.id,
      action: "close_action",
      note: parsed.data.resolutionNote,
      metadata: {
        previous_status: existing.status,
      },
      actor_profile_id: user.id,
    });

    revalidateHcReviewPaths();
    return {
      success: true,
      message: "Corrective action berhasil ditutup (Issue Resolved).",
      data: { id: existing.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menutup corrective action.",
    };
  }
}

/**
 * Escalates an unresolved or overdue corrective action to HC Head (`Issue Resolved = No`).
 */
export async function escalateCorrectiveActionAction(
  input: EscalateCorrectiveActionInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcValidator();
    const parsed = escalateCorrectiveActionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Catatan alasan eskalasi wajib diisi minimal 3 karakter.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from("hc_corrective_actions")
      .select("id, planning_year_id, status")
      .eq("id", parsed.data.actionId)
      .maybeSingle();

    if (fetchError || !existing) {
      return {
        success: false,
        error: "Corrective action tidak ditemukan.",
      };
    }

    if (existing.status === "closed") {
      return {
        success: false,
        error: "Corrective action yang sudah ditutup tidak dapat dieskalasi.",
      };
    }

    const { error: updateError } = await supabase
      .from("hc_corrective_actions")
      .update({
        action_type: "escalation",
        status: "escalated",
        escalated_to_hc_head: true,
        resolution_note: parsed.data.escalationNote,
      })
      .eq("id", existing.id);

    if (updateError) {
      return {
        success: false,
        error: mapPostgresError(
          updateError,
          "Gagal mengeskalasi corrective action ke HC Head."
        ),
      };
    }

    await supabase.from("hc_audit_logs").insert({
      planning_year_id: existing.planning_year_id,
      entity_type: "corrective_action",
      entity_id: existing.id,
      action: "escalate_action",
      note: parsed.data.escalationNote,
      metadata: {
        previous_status: existing.status,
      },
      actor_profile_id: user.id,
    });

    revalidateHcReviewPaths();
    return {
      success: true,
      message: "Corrective action berhasil dieskalasi ke HC Head.",
      data: { id: existing.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mengeskalasi corrective action.",
    };
  }
}

/**
 * HC Head / Superadmin saves or updates the Quarterly Strategic Review (Q1–Q4).
 */
export async function upsertQuarterlyReviewAction(
  input: UpsertQuarterlyReviewInput
): Promise<ActionResult<{ id: string; quarter: number }>> {
  try {
    const user = await requireHcHead();
    const parsed = upsertQuarterlyReviewSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Data review kuartalan tidak valid. Periksa kembali isian Anda.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: saved, error: upsertError } = await supabase
      .from("hc_quarterly_reviews")
      .upsert(
        {
          planning_year_id: parsed.data.planningYearId,
          quarter: parsed.data.quarter,
          strategic_summary: parsed.data.strategicSummary,
          priority_updates: parsed.data.priorityUpdates,
          next_cycle_notes: parsed.data.nextCycleNotes,
          reviewed_by: user.id,
          reviewed_at: new Date().toISOString(),
        },
        { onConflict: "planning_year_id,quarter" }
      )
      .select("id")
      .single();

    if (upsertError || !saved) {
      return {
        success: false,
        error: mapPostgresError(
          upsertError,
          "Gagal menyimpan Quarterly Strategic Review."
        ),
      };
    }

    await supabase.from("hc_audit_logs").insert({
      planning_year_id: parsed.data.planningYearId,
      entity_type: "quarterly_review",
      entity_id: saved.id,
      action: "save_quarterly_review",
      note: parsed.data.strategicSummary,
      metadata: {
        quarter: parsed.data.quarter,
      },
      actor_profile_id: user.id,
    });

    revalidateHcReviewPaths();
    return {
      success: true,
      message: `Quarterly Strategic Review Q${parsed.data.quarter} berhasil disimpan.`,
      data: { id: saved.id, quarter: parsed.data.quarter },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan review kuartalan.",
    };
  }
}