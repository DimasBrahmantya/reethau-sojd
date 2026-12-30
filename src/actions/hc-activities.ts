"use server";

import { revalidatePath } from "next/cache";
import { upsertKpiMonthlyActualAction } from "@/actions/hc-reviews";
import {
  AuthError,
  requireHcMember,
  requireHcValidator,
} from "@/lib/auth/guard";
import { canSubmitActivityProgress } from "@/lib/hc/activity-rules";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  submitActivityProgressSchema,
  validateActivityUpdateSchema,
  type SubmitActivityProgressInput,
  type ValidateActivityUpdateInput,
} from "@/lib/validators/hc-activities";
import type { ActionResult } from "@/types/action";
import type { HcActivityStatus, HcValidationStatus } from "@/types/database";

function revalidateHcExecutionPaths() {
  revalidatePath("/hc");
  revalidatePath("/hc/activities");
  revalidatePath("/hc/validations");
  revalidatePath("/hc/planning");
  revalidatePath("/hc/reviews");
}

/**
 * PIC submits a progress update (percentage, budget actual, and execution note)
 * for an activity assigned to them. Sets activity status to `submitted_for_validation`.
 */
export async function submitActivityProgressAction(
  input: SubmitActivityProgressInput
): Promise<ActionResult<{ id: string; activityId: string }>> {
  try {
    const user = await requireHcMember();
    const parsed = submitActivityProgressSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data update progres tidak valid. Periksa kembali isian Anda.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: activity, error: actError } = await supabase
      .from("hc_activities")
      .select("id, program_id, title, pic_profile_id, status")
      .eq("id", parsed.data.activityId)
      .maybeSingle();

    if (actError || !activity) {
      return {
        success: false,
        error: "Aktivitas tidak ditemukan atau Anda tidak memiliki akses.",
      };
    }

    const permission = canSubmitActivityProgress({
      picProfileId: activity.pic_profile_id,
      status: activity.status as HcActivityStatus,
      currentUserId: user.id,
    });

    if (!permission.allowed) {
      return {
        success: false,
        error:
          permission.reason ??
          "Anda tidak diizinkan mengirim update progres untuk aktivitas ini.",
      };
    }

    // Check there isn't already a pending update in DB (defense against concurrent submits)
    const { data: existingPending } = await supabase
      .from("hc_activity_updates")
      .select("id")
      .eq("activity_id", activity.id)
      .eq("validation_status", "pending")
      .limit(1)
      .maybeSingle();

    if (existingPending) {
      return {
        success: false,
        error:
          "Masih ada kiriman progres sebelumnya yang menunggu validasi Supervisor / HC Head.",
      };
    }

    // Insert using user's authenticated client so RLS `hc_activity_updates_insert_pic` is enforced
    const { data: createdUpdate, error: insertError } = await supabase
      .from("hc_activity_updates")
      .insert({
        activity_id: activity.id,
        submitted_by: user.id,
        reported_progress_pct: parsed.data.reportedProgressPct,
        reported_budget_actual: parsed.data.reportedBudgetActual,
        progress_note: parsed.data.progressNote,
        validation_status: "pending",
      })
      .select("id")
      .single();

    if (insertError || !createdUpdate) {
      return {
        success: false,
        error: mapPostgresError(
          insertError,
          "Gagal mengirim update progres aktivitas."
        ),
      };
    }

    // Transition activity status to `submitted_for_validation`.
    // Uses admin client after strict ownership & RLS-verified insert above,
    // because `hc_pic` intentionally has no direct UPDATE RLS on `hc_activities`
    // (to prevent direct tampering with `progress_pct`, `budget_plan`, or `budget_actual`).
    const admin = createAdminClient();
    const { error: statusError } = await admin
      .from("hc_activities")
      .update({ status: "submitted_for_validation" })
      .eq("id", activity.id);

    if (statusError) {
      // Roll back the inserted update row if status transition fails
      await admin
        .from("hc_activity_updates")
        .delete()
        .eq("id", createdUpdate.id);
      return {
        success: false,
        error: "Gagal memperbarui status aktivitas menjadi menunggu validasi.",
      };
    }

    // Fetch planning_year_id for audit log context
    const { data: program } = await supabase
      .from("hc_programs")
      .select("planning_year_id")
      .eq("id", activity.program_id)
      .maybeSingle();

    await supabase.from("hc_audit_logs").insert({
      planning_year_id: program?.planning_year_id ?? null,
      entity_type: "activity_update",
      entity_id: createdUpdate.id,
      action: "submit_activity_progress",
      note: parsed.data.progressNote,
      metadata: {
        activity_id: activity.id,
        program_id: activity.program_id,
        reported_progress_pct: parsed.data.reportedProgressPct,
        reported_budget_actual: parsed.data.reportedBudgetActual,
      },
      actor_profile_id: user.id,
    });

    revalidateHcExecutionPaths();
    return {
      success: true,
      message: "Progres aktivitas berhasil dikirim untuk validasi.",
      data: { id: createdUpdate.id, activityId: activity.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mengirim update progres aktivitas.",
    };
  }
}

/**
 * HC Head / HC Supervisor validates a pending PIC progress update via atomic RPC
 * `validate_hc_activity_update(p_update_id, p_decision, p_note)`.
 */
export async function validateActivityUpdateAction(
  input: ValidateActivityUpdateInput
): Promise<ActionResult<{ id: string; validationStatus: HcValidationStatus }>> {
  try {
    await requireHcValidator();
    const parsed = validateActivityUpdateSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Data validasi tidak valid. Periksa kembali isian Anda.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("validate_hc_activity_update", {
      p_update_id: parsed.data.updateId,
      p_decision: parsed.data.decision,
      p_note: parsed.data.validationNote,
    });

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(
          error,
          "Gagal memproses validasi progres aktivitas."
        ),
      };
    }

    // Optional inline KPI Realization update when approving (per Flowchart 3:
    // Update Activity Status -> Recalculate Program Progress -> Update KPI Realization -> Update Budget Actual)
    let updatedKpiCount = 0;
    if (
      parsed.data.decision === "approved" &&
      parsed.data.planningYearId &&
      parsed.data.kpiUpdates &&
      parsed.data.kpiUpdates.length > 0
    ) {
      for (const kpiUpd of parsed.data.kpiUpdates) {
        const kpiRes = await upsertKpiMonthlyActualAction({
          planningYearId: parsed.data.planningYearId,
          kpiId: kpiUpd.kpiId,
          month: kpiUpd.month,
          actualValue: kpiUpd.actualValue,
          notes: "Diperbarui langsung saat validasi progres aktivitas.",
        });
        if (kpiRes.success) {
          updatedKpiCount += 1;
        }
      }
    }

    revalidateHcExecutionPaths();
    return {
      success: true,
      message:
        parsed.data.decision === "approved"
          ? updatedKpiCount > 0
            ? `Progres aktivitas disetujui, progres & anggaran program dihitung ulang, dan ${updatedKpiCount} realisasi KPI berhasil diperbarui.`
            : "Progres aktivitas disetujui. Progres dan realisasi anggaran program telah dihitung ulang."
          : "Progres aktivitas dikembalikan ke PIC untuk koreksi.",
      data: {
        id: parsed.data.updateId,
        validationStatus: parsed.data.decision,
      },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memproses validasi aktivitas.",
    };
  }
}