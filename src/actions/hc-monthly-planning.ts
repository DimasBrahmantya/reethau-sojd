"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireHcHead, requireHcValidator } from "@/lib/auth/guard";
import {
  canReopenMonthlyPlan,
  canReviewMonthlyPlan,
  canSubmitMonthlyPlan,
  isMonthlyPlanEditable,
} from "@/lib/hc/monthly-planning-rules";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  assignExistingActivityToMonthlyPlanSchema,
  createMonthlyActivitySchema,
  removeMonthlyPlanProgramSchema,
  reopenMonthlyPlanSchema,
  reviewMonthlyPlanSchema,
  submitMonthlyPlanSchema,
  unlinkMonthlyActivitySchema,
  upsertMonthlyPlanProgramSchema,
  upsertMonthlyPlanSchema,
  type AssignExistingActivityToMonthlyPlanInput,
  type CreateMonthlyActivityInput,
  type RemoveMonthlyPlanProgramInput,
  type ReopenMonthlyPlanInput,
  type ReviewMonthlyPlanInput,
  type SubmitMonthlyPlanInput,
  type UnlinkMonthlyActivityInput,
  type UpsertMonthlyPlanInput,
  type UpsertMonthlyPlanProgramInput,
} from "@/lib/validators/hc-monthly-planning";
import type { ActionResult } from "@/types/action";
import type { HcMonthlyPlanStatus } from "@/types/database";

function revalidateMonthlyPlanningPaths() {
  revalidatePath("/hc");
  revalidatePath("/hc/monthly-planning");
  revalidatePath("/hc/planning");
  revalidatePath("/hc/activities");
}

async function isValidHcAssignee(profileId: string): Promise<boolean> {
  const supabase = await createClient();
  const [memberRes, profileRes] = await Promise.all([
    supabase
      .from("hc_members")
      .select("profile_id")
      .eq("profile_id", profileId)
      .eq("is_active", true)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("role")
      .eq("id", profileId)
      .maybeSingle(),
  ]);

  return Boolean(memberRes.data) || profileRes.data?.role === "superadmin";
}

async function recordMonthlyPlanAudit(params: {
  planningYearId: string;
  monthlyPlanId: string;
  action: string;
  note?: string | null;
  metadata?: Record<string, unknown>;
  actorProfileId: string;
}) {
  const supabase = await createClient();
  await supabase.from("hc_audit_logs").insert({
    planning_year_id: params.planningYearId,
    entity_type: "monthly_plan",
    entity_id: params.monthlyPlanId,
    action: params.action,
    note: params.note ?? null,
    metadata: params.metadata ?? {},
    actor_profile_id: params.actorProfileId,
  });
}

/**
 * Creates or updates a Monthly Work Plan (Start of Month, Review Previous Month,
 * Identify Monthly Priorities, Confirm KPI & Budget Requirements).
 */
export async function upsertMonthlyPlanAction(
  input: UpsertMonthlyPlanInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcValidator();
    const parsed = upsertMonthlyPlanSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Data Monthly Work Plan tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("hc_monthly_plans")
      .select("id, status")
      .eq("planning_year_id", parsed.data.planningYearId)
      .eq("month", parsed.data.month)
      .maybeSingle();

    if (
      existing &&
      !isMonthlyPlanEditable(existing.status as HcMonthlyPlanStatus, true)
    ) {
      return {
        success: false,
        error:
          "Monthly Work Plan yang sedang direview atau sudah dipublikasikan tidak dapat diubah.",
      };
    }

    if (existing) {
      const { error } = await supabase
        .from("hc_monthly_plans")
        .update({
          title: parsed.data.title,
          previous_month_notes: parsed.data.previousMonthNotes,
          monthly_priorities: parsed.data.monthlyPriorities,
          kpi_budget_confirmed: parsed.data.kpiBudgetConfirmed,
          kpi_budget_notes: parsed.data.kpiBudgetNotes,
          updated_by: user.id,
        })
        .eq("id", existing.id);

      if (error) {
        return {
          success: false,
          error: mapPostgresError(
            error,
            "Gagal memperbarui Monthly Work Plan."
          ),
        };
      }

      revalidateMonthlyPlanningPaths();
      return {
        success: true,
        message: "Draft Monthly Work Plan berhasil diperbarui.",
        data: { id: existing.id },
      };
    }

    const { data: created, error } = await supabase
      .from("hc_monthly_plans")
      .insert({
        planning_year_id: parsed.data.planningYearId,
        month: parsed.data.month,
        title: parsed.data.title,
        previous_month_notes: parsed.data.previousMonthNotes,
        monthly_priorities: parsed.data.monthlyPriorities,
        kpi_budget_confirmed: parsed.data.kpiBudgetConfirmed,
        kpi_budget_notes: parsed.data.kpiBudgetNotes,
        status: "draft",
        created_by: user.id,
        updated_by: user.id,
      })
      .select("id")
      .single();

    if (error || !created) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal membuat Monthly Work Plan."),
      };
    }

    await recordMonthlyPlanAudit({
      planningYearId: parsed.data.planningYearId,
      monthlyPlanId: created.id,
      action: "create_monthly_plan",
      metadata: { month: parsed.data.month, title: parsed.data.title },
      actorProfileId: user.id,
    });

    revalidateMonthlyPlanningPaths();
    return {
      success: true,
      message: "Monthly Work Plan berhasil dibuat.",
      data: { id: created.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan Monthly Work Plan.",
    };
  }
}

/**
 * Selects an Approved Annual Program into the Monthly Plan with monthly milestones,
 * budget allocation, and KPI focus notes.
 */
export async function upsertMonthlyPlanProgramAction(
  input: UpsertMonthlyPlanProgramInput
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireHcValidator();
    const parsed = upsertMonthlyPlanProgramSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Data program & milestone bulanan tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const [planRes, programRes] = await Promise.all([
      supabase
        .from("hc_monthly_plans")
        .select("id, planning_year_id, status")
        .eq("id", parsed.data.monthlyPlanId)
        .maybeSingle(),
      supabase
        .from("hc_programs")
        .select("id, planning_year_id, approval_status")
        .eq("id", parsed.data.programId)
        .maybeSingle(),
    ]);

    if (!planRes.data) {
      return { success: false, error: "Monthly Work Plan tidak ditemukan." };
    }
    if (
      !isMonthlyPlanEditable(planRes.data.status as HcMonthlyPlanStatus, true)
    ) {
      return {
        success: false,
        error: "Monthly Work Plan tidak dapat diubah pada status saat ini.",
      };
    }
    if (
      !programRes.data ||
      programRes.data.planning_year_id !== planRes.data.planning_year_id
    ) {
      return { success: false, error: "Program tahunan tidak ditemukan." };
    }
    if (programRes.data.approval_status !== "approved_locked") {
      return {
        success: false,
        error:
          "Hanya Annual Program yang sudah berstatus Disetujui & Terkunci yang dapat dipilih ke Monthly Plan.",
      };
    }

    const { data, error } = await supabase
      .from("hc_monthly_plan_programs")
      .upsert(
        {
          monthly_plan_id: parsed.data.monthlyPlanId,
          program_id: parsed.data.programId,
          milestones: parsed.data.milestones,
          budget_allocation: parsed.data.budgetAllocation,
          kpi_focus_notes: parsed.data.kpiFocusNotes,
        },
        { onConflict: "monthly_plan_id,program_id" }
      )
      .select("id")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(
          error,
          "Gagal menyimpan program & milestone bulanan."
        ),
      };
    }

    revalidateMonthlyPlanningPaths();
    return {
      success: true,
      message: "Program & milestone bulanan berhasil disimpan.",
      data: { id: data.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan program bulanan.",
    };
  }
}

export async function removeMonthlyPlanProgramAction(
  input: RemoveMonthlyPlanProgramInput
): Promise<ActionResult> {
  try {
    await requireHcValidator();
    const parsed = removeMonthlyPlanProgramSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Parameter tidak valid." };
    }

    const supabase = await createClient();
    const { data: plan } = await supabase
      .from("hc_monthly_plans")
      .select("id, status")
      .eq("id", parsed.data.monthlyPlanId)
      .maybeSingle();

    if (!plan || !isMonthlyPlanEditable(plan.status as HcMonthlyPlanStatus, true)) {
      return {
        success: false,
        error: "Monthly Work Plan tidak dapat diubah pada status saat ini.",
      };
    }

    // Unlink any activities under this program that were linked to this monthly plan
    await supabase
      .from("hc_activities")
      .update({ monthly_plan_id: null })
      .eq("monthly_plan_id", parsed.data.monthlyPlanId)
      .eq("program_id", parsed.data.programId);

    const { error } = await supabase
      .from("hc_monthly_plan_programs")
      .delete()
      .eq("monthly_plan_id", parsed.data.monthlyPlanId)
      .eq("program_id", parsed.data.programId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus program dari Monthly Plan."),
      };
    }

    revalidateMonthlyPlanningPaths();
    return {
      success: true,
      message: "Program dikeluarkan dari Monthly Work Plan.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menghapus program bulanan.",
    };
  }
}

/**
 * Defines a new Monthly Activity linked to a Monthly Plan and Approved Annual Program,
 * assigning internal HC PIC, due date, weight, and budget plan.
 */
export async function createMonthlyActivityAction(
  input: CreateMonthlyActivityInput
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireHcValidator();
    const parsed = createMonthlyActivitySchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ?? "Data aktivitas bulanan tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const validPic = await isValidHcAssignee(parsed.data.picProfileId);
    if (!validPic) {
      return {
        success: false,
        error: "PIC aktivitas harus merupakan anggota aktif tim internal HC.",
      };
    }

    const supabase = await createClient();
    const { data: plan } = await supabase
      .from("hc_monthly_plans")
      .select("id, status")
      .eq("id", parsed.data.monthlyPlanId)
      .maybeSingle();

    if (!plan || !isMonthlyPlanEditable(plan.status as HcMonthlyPlanStatus, true)) {
      return {
        success: false,
        error: "Monthly Work Plan tidak dapat diubah pada status saat ini.",
      };
    }

    const { data: created, error } = await supabase
      .from("hc_activities")
      .insert({
        program_id: parsed.data.programId,
        monthly_plan_id: parsed.data.monthlyPlanId,
        title: parsed.data.title,
        description: parsed.data.description,
        pic_profile_id: parsed.data.picProfileId,
        start_date: parsed.data.startDate,
        due_date: parsed.data.dueDate,
        weight: parsed.data.weight,
        budget_plan: parsed.data.budgetPlan,
        status: "not_started",
      })
      .select("id")
      .single();

    if (error || !created) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menambahkan aktivitas bulanan."),
      };
    }

    revalidateMonthlyPlanningPaths();
    return {
      success: true,
      message: "Aktivitas bulanan berhasil ditambahkan.",
      data: { id: created.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menambahkan aktivitas bulanan.",
    };
  }
}

/**
 * Links an existing Annual Program activity into the Monthly Plan and updates
 * its assigned PIC, due date, and budget plan.
 */
export async function assignExistingActivityToMonthlyPlanAction(
  input: AssignExistingActivityToMonthlyPlanInput
): Promise<ActionResult> {
  try {
    await requireHcValidator();
    const parsed = assignExistingActivityToMonthlyPlanSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ?? "Data penugasan aktivitas tidak valid.",
      };
    }

    const validPic = await isValidHcAssignee(parsed.data.picProfileId);
    if (!validPic) {
      return {
        success: false,
        error: "PIC aktivitas harus merupakan anggota aktif tim internal HC.",
      };
    }

    const supabase = await createClient();
    const { data: plan } = await supabase
      .from("hc_monthly_plans")
      .select("id, status")
      .eq("id", parsed.data.monthlyPlanId)
      .maybeSingle();

    if (!plan || !isMonthlyPlanEditable(plan.status as HcMonthlyPlanStatus, true)) {
      return {
        success: false,
        error: "Monthly Work Plan tidak dapat diubah pada status saat ini.",
      };
    }

    const { error } = await supabase
      .from("hc_activities")
      .update({
        monthly_plan_id: parsed.data.monthlyPlanId,
        pic_profile_id: parsed.data.picProfileId,
        due_date: parsed.data.dueDate,
        budget_plan: parsed.data.budgetPlan,
      })
      .eq("id", parsed.data.activityId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(
          error,
          "Gagal menautkan aktivitas ke Monthly Work Plan."
        ),
      };
    }

    revalidateMonthlyPlanningPaths();
    return {
      success: true,
      message: "Aktivitas berhasil ditautkan dan dikonfirmasi pada Monthly Plan.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menautkan aktivitas.",
    };
  }
}

export async function unlinkMonthlyActivityAction(
  input: UnlinkMonthlyActivityInput
): Promise<ActionResult> {
  try {
    await requireHcValidator();
    const parsed = unlinkMonthlyActivitySchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "Parameter tidak valid." };
    }

    const supabase = await createClient();
    const { data: plan } = await supabase
      .from("hc_monthly_plans")
      .select("id, status")
      .eq("id", parsed.data.monthlyPlanId)
      .maybeSingle();

    if (!plan || !isMonthlyPlanEditable(plan.status as HcMonthlyPlanStatus, true)) {
      return {
        success: false,
        error: "Monthly Work Plan tidak dapat diubah pada status saat ini.",
      };
    }

    const { error } = await supabase
      .from("hc_activities")
      .update({ monthly_plan_id: null })
      .eq("id", parsed.data.activityId)
      .eq("monthly_plan_id", parsed.data.monthlyPlanId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal melepas aktivitas dari Monthly Plan."),
      };
    }

    revalidateMonthlyPlanningPaths();
    return {
      success: true,
      message: "Aktivitas dilepas dari Monthly Work Plan.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat melepas aktivitas.",
    };
  }
}

/**
 * Submits the Monthly Work Plan for HC Head review.
 */
export async function submitMonthlyPlanAction(
  input: SubmitMonthlyPlanInput
): Promise<ActionResult> {
  try {
    const user = await requireHcValidator();
    const parsed = submitMonthlyPlanSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID Monthly Work Plan tidak valid." };
    }

    const supabase = await createClient();
    const [planRes, programsCountRes, activitiesCountRes] = await Promise.all([
      supabase
        .from("hc_monthly_plans")
        .select("id, planning_year_id, month, status, kpi_budget_confirmed")
        .eq("id", parsed.data.monthlyPlanId)
        .maybeSingle(),
      supabase
        .from("hc_monthly_plan_programs")
        .select("id", { count: "exact", head: true })
        .eq("monthly_plan_id", parsed.data.monthlyPlanId),
      supabase
        .from("hc_activities")
        .select("id", { count: "exact", head: true })
        .eq("monthly_plan_id", parsed.data.monthlyPlanId),
    ]);

    if (!planRes.data) {
      return { success: false, error: "Monthly Work Plan tidak ditemukan." };
    }

    const check = canSubmitMonthlyPlan({
      status: planRes.data.status as HcMonthlyPlanStatus,
      isValidator: true,
      selectedProgramCount: programsCountRes.count ?? 0,
      activityCount: activitiesCountRes.count ?? 0,
      kpiBudgetConfirmed: Boolean(planRes.data.kpi_budget_confirmed),
    });

    if (!check.allowed) {
      return { success: false, error: check.reason ?? "Belum dapat diajukan." };
    }

    const { error } = await supabase
      .from("hc_monthly_plans")
      .update({
        status: "submitted",
        updated_by: user.id,
      })
      .eq("id", planRes.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal mengajukan Monthly Work Plan."),
      };
    }

    await recordMonthlyPlanAudit({
      planningYearId: planRes.data.planning_year_id,
      monthlyPlanId: planRes.data.id,
      action: "submit_monthly_plan",
      metadata: {
        month: planRes.data.month,
        selected_programs: programsCountRes.count ?? 0,
        monthly_activities: activitiesCountRes.count ?? 0,
      },
      actorProfileId: user.id,
    });

    revalidateMonthlyPlanningPaths();
    return {
      success: true,
      message: "Monthly Work Plan berhasil diajukan untuk review HC Head.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mengajukan Monthly Work Plan.",
    };
  }
}

/**
 * HC Head reviews a submitted Monthly Work Plan:
 * - `published`: Approve & Publish Monthly Work Plan (ready for Execution)
 * - `revision_required`: Return for revision with mandatory review note
 */
export async function reviewMonthlyPlanAction(
  input: ReviewMonthlyPlanInput
): Promise<ActionResult> {
  try {
    const user = await requireHcHead();
    const parsed = reviewMonthlyPlanSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ?? "Data review Monthly Plan tidak valid.",
      };
    }

    const supabase = await createClient();
    const { data: plan } = await supabase
      .from("hc_monthly_plans")
      .select("id, planning_year_id, month, status")
      .eq("id", parsed.data.monthlyPlanId)
      .maybeSingle();

    if (!plan) {
      return { success: false, error: "Monthly Work Plan tidak ditemukan." };
    }

    if (!canReviewMonthlyPlan(plan.status as HcMonthlyPlanStatus, true)) {
      return {
        success: false,
        error: "Hanya Monthly Work Plan berstatus Menunggu Review yang dapat direview.",
      };
    }

    const nowIso = new Date().toISOString();
    const updatePayload =
      parsed.data.decision === "published"
        ? {
            status: "published" as const,
            review_note: parsed.data.reviewNote,
            reviewed_by: user.id,
            reviewed_at: nowIso,
            published_by: user.id,
            published_at: nowIso,
            updated_by: user.id,
          }
        : {
            status: "revision_required" as const,
            review_note: parsed.data.reviewNote,
            reviewed_by: user.id,
            reviewed_at: nowIso,
            updated_by: user.id,
          };

    const { error } = await supabase
      .from("hc_monthly_plans")
      .update(updatePayload)
      .eq("id", plan.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memproses review Monthly Work Plan."),
      };
    }

    await recordMonthlyPlanAudit({
      planningYearId: plan.planning_year_id,
      monthlyPlanId: plan.id,
      action:
        parsed.data.decision === "published"
          ? "publish_monthly_plan"
          : "request_revision_monthly_plan",
      note: parsed.data.reviewNote,
      metadata: { month: plan.month, decision: parsed.data.decision },
      actorProfileId: user.id,
    });

    revalidateMonthlyPlanningPaths();
    return {
      success: true,
      message:
        parsed.data.decision === "published"
          ? "Monthly Work Plan disetujui & dipublikasikan. Tim HC siap masuk tahap Eksekusi."
          : "Monthly Work Plan dikembalikan untuk revisi.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mereview Monthly Work Plan.",
    };
  }
}

/**
 * HC Head reopens a published Monthly Work Plan back to `revision_required` with audit note.
 */
export async function reopenMonthlyPlanAction(
  input: ReopenMonthlyPlanInput
): Promise<ActionResult> {
  try {
    const user = await requireHcHead();
    const parsed = reopenMonthlyPlanSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ?? "Alasan pembukaan kembali wajib diisi.",
      };
    }

    const supabase = await createClient();
    const { data: plan } = await supabase
      .from("hc_monthly_plans")
      .select("id, planning_year_id, month, status")
      .eq("id", parsed.data.monthlyPlanId)
      .maybeSingle();

    if (!plan || !canReopenMonthlyPlan(plan.status as HcMonthlyPlanStatus, true)) {
      return {
        success: false,
        error: "Hanya Monthly Work Plan yang sudah dipublikasikan yang dapat dibuka kembali.",
      };
    }

    const { error } = await supabase
      .from("hc_monthly_plans")
      .update({
        status: "revision_required",
        review_note: parsed.data.reason,
        updated_by: user.id,
      })
      .eq("id", plan.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal membuka kembali Monthly Work Plan."),
      };
    }

    await recordMonthlyPlanAudit({
      planningYearId: plan.planning_year_id,
      monthlyPlanId: plan.id,
      action: "reopen_monthly_plan",
      note: parsed.data.reason,
      metadata: { month: plan.month },
      actorProfileId: user.id,
    });

    revalidateMonthlyPlanningPaths();
    return {
      success: true,
      message: "Monthly Work Plan dibuka kembali untuk revisi.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat membuka kembali Monthly Work Plan.",
    };
  }
}
