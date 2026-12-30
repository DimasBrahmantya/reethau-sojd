"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireHcHead, requireHcValidator } from "@/lib/auth/guard";
import {
  canDeleteProgram,
  canEditPlanningYearStructure,
  canEditProgramPlan,
  canLockPlanningYear,
  canReopenProgram,
  canReviewProgram,
  canSubmitProgram,
  canUnlockPlanningYear,
  isPlanningYearLocked,
  isProgramPlanLocked,
} from "@/lib/hc/planning-rules";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  createActivitySchema,
  createObjectiveSchema,
  createPlanningYearSchema,
  createProgramKpiSchema,
  createProgramSchema,
  createWorkstreamSchema,
  deleteActivitySchema,
  deleteObjectiveSchema,
  deletePlanningYearSchema,
  deleteProgramKpiSchema,
  deleteProgramSchema,
  deleteWorkstreamSchema,
  lockPlanningYearSchema,
  reopenProgramSchema,
  reviewProgramSchema,
  submitProgramSchema,
  unlockPlanningYearSchema,
  updateActivitySchema,
  updateKpiThresholdsSchema,
  updateObjectiveSchema,
  updatePlanningYearSchema,
  updateProgramKpiSchema,
  updateProgramSchema,
  updateWorkstreamSchema,
  type CreateActivityInput,
  type CreateObjectiveInput,
  type CreatePlanningYearInput,
  type CreateProgramInput,
  type CreateProgramKpiInput,
  type CreateWorkstreamInput,
  type DeleteActivityInput,
  type DeleteObjectiveInput,
  type DeletePlanningYearInput,
  type DeleteProgramInput,
  type DeleteProgramKpiInput,
  type DeleteWorkstreamInput,
  type LockPlanningYearInput,
  type ReopenProgramInput,
  type ReviewProgramInput,
  type SubmitProgramInput,
  type UnlockPlanningYearInput,
  type UpdateActivityInput,
  type UpdateKpiThresholdsInput,
  type UpdateObjectiveInput,
  type UpdatePlanningYearInput,
  type UpdateProgramInput,
  type UpdateProgramKpiInput,
  type UpdateWorkstreamInput,
} from "@/lib/validators/hc-planning";
import type { ActionResult } from "@/types/action";
import type {
  HcPlanningYearStatus,
  HcProgramApprovalStatus,
} from "@/types/database";

function revalidateHcPlanningPaths() {
  revalidatePath("/hc");
  revalidatePath("/hc/planning");
  revalidatePath("/hc/settings");
}

async function recordAuditLog(params: {
  planningYearId: string | null;
  entityType: string;
  entityId: string;
  action: string;
  note?: string | null;
  metadata?: Record<string, unknown>;
  actorProfileId: string;
}) {
  const supabase = await createClient();
  await supabase.from("hc_audit_logs").insert({
    planning_year_id: params.planningYearId,
    entity_type: params.entityType,
    entity_id: params.entityId,
    action: params.action,
    note: params.note ?? null,
    metadata: params.metadata ?? {},
    actor_profile_id: params.actorProfileId,
  });
}

async function getPlanningYearStatus(
  planningYearId: string
): Promise<HcPlanningYearStatus | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("hc_planning_years")
    .select("status")
    .eq("id", planningYearId)
    .maybeSingle();

  return (data?.status as HcPlanningYearStatus | undefined) ?? null;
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

async function getProgramLockContext(programId: string): Promise<{
  id: string;
  planningYearId: string;
  approvalStatus: HcProgramApprovalStatus;
  yearStatus: HcPlanningYearStatus;
  title: string;
} | null> {
  const supabase = await createClient();
  const { data: program } = await supabase
    .from("hc_programs")
    .select("id, planning_year_id, approval_status, title")
    .eq("id", programId)
    .maybeSingle();

  if (!program) return null;

  const yearStatus = await getPlanningYearStatus(program.planning_year_id);
  if (!yearStatus) return null;

  return {
    id: program.id,
    planningYearId: program.planning_year_id,
    approvalStatus: program.approval_status as HcProgramApprovalStatus,
    yearStatus,
    title: program.title,
  };
}

// ============================================================================
// 1. PLANNING YEAR ACTIONS
// ============================================================================

export async function createPlanningYearAction(
  input: CreatePlanningYearInput
): Promise<ActionResult<{ id: string; year: number }>> {
  try {
    const user = await requireHcHead();
    const parsed = createPlanningYearSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data tahun perencanaan tidak valid. Periksa kembali isian Anda.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("hc_planning_years")
      .insert({
        year: parsed.data.year,
        title: parsed.data.title,
        strategy_summary: parsed.data.strategySummary,
        status: "draft",
        created_by: user.id,
        updated_by: user.id,
      })
      .select("id, year")
      .single();

    if (error || !data) {
      return {
        success: false,
        error:
          error?.code === "23505"
            ? `Tahun perencanaan ${parsed.data.year} sudah terdaftar.`
            : mapPostgresError(error, "Gagal membuat tahun perencanaan baru."),
      };
    }

    await recordAuditLog({
      planningYearId: data.id,
      entityType: "planning_year",
      entityId: data.id,
      action: "create_planning_year",
      metadata: { year: data.year, title: parsed.data.title },
      actorProfileId: user.id,
    });

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: `Tahun perencanaan ${data.year} berhasil dibuat.`,
      data,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat tahun perencanaan.",
    };
  }
}

export async function updatePlanningYearAction(
  input: UpdatePlanningYearInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcHead();
    const parsed = updatePlanningYearSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data pembaruan tahun perencanaan tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const yearStatus = await getPlanningYearStatus(parsed.data.id);
    if (!yearStatus) {
      return { success: false, error: "Tahun perencanaan tidak ditemukan." };
    }
    if (!canEditPlanningYearStructure(yearStatus, true)) {
      return {
        success: false,
        error:
          "Tahun perencanaan sudah dikunci/ditutup sehingga strategi tidak dapat diubah. Buka kunci terlebih dahulu jika diperlukan.",
      };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("hc_planning_years")
      .update({
        title: parsed.data.title,
        strategy_summary: parsed.data.strategySummary,
        updated_by: user.id,
      })
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui tahun perencanaan."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Judul & ringkasan strategi HC berhasil diperbarui.",
      data: { id: parsed.data.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memperbarui tahun perencanaan.",
    };
  }
}

export async function deletePlanningYearAction(
  input: DeletePlanningYearInput
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = deletePlanningYearSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID tahun perencanaan tidak valid." };
    }

    const yearStatus = await getPlanningYearStatus(parsed.data.id);
    if (!yearStatus) {
      return { success: false, error: "Tahun perencanaan tidak ditemukan." };
    }
    if (yearStatus !== "draft") {
      return {
        success: false,
        error: "Hanya tahun perencanaan berstatus Draft yang dapat dihapus.",
      };
    }

    const supabase = await createClient();
    const { count: programCount } = await supabase
      .from("hc_programs")
      .select("id", { count: "exact", head: true })
      .eq("planning_year_id", parsed.data.id);

    if ((programCount ?? 0) > 0) {
      return {
        success: false,
        error: `Tahun perencanaan ini masih memiliki ${programCount} program. Hapus program terlebih dahulu sebelum menghapus tahun perencanaan.`,
      };
    }

    const { error } = await supabase
      .from("hc_planning_years")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus tahun perencanaan."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Tahun perencanaan berhasil dihapus.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menghapus tahun perencanaan.",
    };
  }
}

export async function lockPlanningYearAction(
  input: LockPlanningYearInput
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = lockPlanningYearSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID tahun perencanaan tidak valid." };
    }

    const supabase = await createClient();
    const [yearRes, programsRes] = await Promise.all([
      supabase
        .from("hc_planning_years")
        .select("id, year, status")
        .eq("id", parsed.data.planningYearId)
        .maybeSingle(),
      supabase
        .from("hc_programs")
        .select("approval_status")
        .eq("planning_year_id", parsed.data.planningYearId),
    ]);

    if (!yearRes.data) {
      return { success: false, error: "Tahun perencanaan tidak ditemukan." };
    }

    const statuses = (programsRes.data ?? []).map(
      (p) => p.approval_status as HcProgramApprovalStatus
    );
    const check = canLockPlanningYear(
      yearRes.data.status as HcPlanningYearStatus,
      statuses,
      true
    );
    if (!check.allowed) {
      return {
        success: false,
        error: check.reason ?? "Tahun perencanaan belum memenuhi syarat untuk dikunci.",
      };
    }

    const { error } = await supabase.rpc("lock_hc_planning_year", {
      p_planning_year_id: parsed.data.planningYearId,
    });

    if (error) {
      return {
        success: false,
        error: error.message || mapPostgresError(error, "Gagal mengunci Annual Work Plan."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: `Annual Work Plan ${yearRes.data.year} resmi dikunci sebagai baseline tahunan.`,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mengunci Annual Work Plan.",
    };
  }
}

export async function unlockPlanningYearAction(
  input: UnlockPlanningYearInput
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = unlockPlanningYearSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Alasan pembukaan kunci wajib diisi (minimal 5 karakter).",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const yearStatus = await getPlanningYearStatus(parsed.data.planningYearId);
    if (!yearStatus) {
      return { success: false, error: "Tahun perencanaan tidak ditemukan." };
    }
    if (!canUnlockPlanningYear(yearStatus, true)) {
      return {
        success: false,
        error: "Hanya tahun perencanaan berstatus Terkunci yang dapat dibuka kuncinya.",
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc("unlock_hc_planning_year", {
      p_planning_year_id: parsed.data.planningYearId,
      p_reason: parsed.data.reason,
    });

    if (error) {
      return {
        success: false,
        error:
          error.message ||
          mapPostgresError(error, "Gagal membuka kunci Annual Work Plan."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message:
        "Kunci Annual Work Plan berhasil dibuka (status kembali ke Dalam Review) dan tercatat di audit log.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat membuka kunci Annual Work Plan.",
    };
  }
}

export async function updateKpiThresholdsAction(
  input: UpdateKpiThresholdsInput
): Promise<ActionResult> {
  try {
    const user = await requireHcHead();
    const parsed = updateKpiThresholdsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Konfigurasi threshold KPI tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: year } = await supabase
      .from("hc_planning_years")
      .select("id, year, status, on_track_min_pct, at_risk_min_pct")
      .eq("id", parsed.data.planningYearId)
      .maybeSingle();

    if (!year) {
      return { success: false, error: "Tahun perencanaan tidak ditemukan." };
    }

    if (isPlanningYearLocked(year.status as HcPlanningYearStatus)) {
      return {
        success: false,
        error:
          "Tahun perencanaan sudah dikunci/ditutup sehingga threshold KPI tidak dapat diubah. Buka kunci tahun perencanaan terlebih dahulu jika diperlukan.",
      };
    }

    const { error } = await supabase
      .from("hc_planning_years")
      .update({
        on_track_min_pct: parsed.data.onTrackMinPct,
        at_risk_min_pct: parsed.data.atRiskMinPct,
        updated_by: user.id,
      })
      .eq("id", parsed.data.planningYearId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menyimpan pengaturan threshold KPI."),
      };
    }

    await recordAuditLog({
      planningYearId: year.id,
      entityType: "planning_year",
      entityId: year.id,
      action: "update_kpi_thresholds",
      note: `On Track >= ${parsed.data.onTrackMinPct}%, At Risk >= ${parsed.data.atRiskMinPct}%`,
      metadata: {
        previous_on_track_min_pct: Number(year.on_track_min_pct),
        previous_at_risk_min_pct: Number(year.at_risk_min_pct),
        on_track_min_pct: parsed.data.onTrackMinPct,
        at_risk_min_pct: parsed.data.atRiskMinPct,
      },
      actorProfileId: user.id,
    });

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: `Threshold status KPI untuk tahun ${year.year} berhasil diperbarui.`,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan threshold KPI.",
    };
  }
}

// ============================================================================
// 2. OBJECTIVES ACTIONS
// ============================================================================

export async function createObjectiveAction(
  input: CreateObjectiveInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcHead();
    const parsed = createObjectiveSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data objective tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const yearStatus = await getPlanningYearStatus(parsed.data.planningYearId);
    if (!yearStatus) {
      return { success: false, error: "Tahun perencanaan tidak ditemukan." };
    }
    if (!canEditPlanningYearStructure(yearStatus, true)) {
      return {
        success: false,
        error: "Tahun perencanaan sudah dikunci/ditutup sehingga objective tidak dapat ditambahkan.",
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("hc_objectives")
      .insert({
        planning_year_id: parsed.data.planningYearId,
        code: parsed.data.code,
        title: parsed.data.title,
        description: parsed.data.description,
        priority: parsed.data.priority,
        sort_order: parsed.data.sortOrder,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menambahkan HC Objective."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "HC Objective berhasil ditambahkan.",
      data,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menyimpan objective." };
  }
}

export async function updateObjectiveAction(
  input: UpdateObjectiveInput
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireHcHead();
    const parsed = updateObjectiveSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan objective tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("hc_objectives")
      .select("id, planning_year_id")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (!existing) {
      return { success: false, error: "Objective tidak ditemukan." };
    }

    const yearStatus = await getPlanningYearStatus(existing.planning_year_id);
    if (!yearStatus || !canEditPlanningYearStructure(yearStatus, true)) {
      return {
        success: false,
        error: "Tahun perencanaan sudah dikunci/ditutup sehingga objective tidak dapat diubah.",
      };
    }

    const { error } = await supabase
      .from("hc_objectives")
      .update({
        code: parsed.data.code,
        title: parsed.data.title,
        description: parsed.data.description,
        priority: parsed.data.priority,
        sort_order: parsed.data.sortOrder,
      })
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui HC Objective."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "HC Objective berhasil diperbarui.",
      data: { id: parsed.data.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat memperbarui objective." };
  }
}

export async function deleteObjectiveAction(
  input: DeleteObjectiveInput
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = deleteObjectiveSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID objective tidak valid." };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("hc_objectives")
      .select("id, planning_year_id")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (!existing) {
      return { success: false, error: "Objective tidak ditemukan." };
    }

    const yearStatus = await getPlanningYearStatus(existing.planning_year_id);
    if (!yearStatus || !canEditPlanningYearStructure(yearStatus, true)) {
      return {
        success: false,
        error: "Tahun perencanaan sudah dikunci/ditutup sehingga objective tidak dapat dihapus.",
      };
    }

    const { error } = await supabase
      .from("hc_objectives")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus HC Objective."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "HC Objective berhasil dihapus.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menghapus objective." };
  }
}

// ============================================================================
// 3. WORKSTREAMS ACTIONS
// ============================================================================

export async function createWorkstreamAction(
  input: CreateWorkstreamInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcHead();
    const parsed = createWorkstreamSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data workstream tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const yearStatus = await getPlanningYearStatus(parsed.data.planningYearId);
    if (!yearStatus) {
      return { success: false, error: "Tahun perencanaan tidak ditemukan." };
    }
    if (!canEditPlanningYearStructure(yearStatus, true)) {
      return {
        success: false,
        error: "Tahun perencanaan sudah dikunci/ditutup sehingga workstream tidak dapat ditambahkan.",
      };
    }

    const supabase = await createClient();
    if (parsed.data.objectiveId) {
      const { data: obj } = await supabase
        .from("hc_objectives")
        .select("id, planning_year_id")
        .eq("id", parsed.data.objectiveId)
        .maybeSingle();
      if (!obj || obj.planning_year_id !== parsed.data.planningYearId) {
        return {
          success: false,
          error: "Objective yang dipilih tidak sesuai dengan tahun perencanaan aktif.",
        };
      }
    }

    const { data, error } = await supabase
      .from("hc_workstreams")
      .insert({
        planning_year_id: parsed.data.planningYearId,
        objective_id: parsed.data.objectiveId,
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description,
        sort_order: parsed.data.sortOrder,
        created_by: user.id,
      })
      .select("id")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menambahkan workstream."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Workstream berhasil ditambahkan.",
      data,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menyimpan workstream." };
  }
}

export async function updateWorkstreamAction(
  input: UpdateWorkstreamInput
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireHcHead();
    const parsed = updateWorkstreamSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan workstream tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("hc_workstreams")
      .select("id, planning_year_id")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (!existing) {
      return { success: false, error: "Workstream tidak ditemukan." };
    }

    const yearStatus = await getPlanningYearStatus(existing.planning_year_id);
    if (!yearStatus || !canEditPlanningYearStructure(yearStatus, true)) {
      return {
        success: false,
        error: "Tahun perencanaan sudah dikunci/ditutup sehingga workstream tidak dapat diubah.",
      };
    }

    if (parsed.data.objectiveId) {
      const { data: obj } = await supabase
        .from("hc_objectives")
        .select("id, planning_year_id")
        .eq("id", parsed.data.objectiveId)
        .maybeSingle();
      if (!obj || obj.planning_year_id !== existing.planning_year_id) {
        return {
          success: false,
          error: "Objective yang dipilih tidak sesuai dengan tahun perencanaan aktif.",
        };
      }
    }

    const { error } = await supabase
      .from("hc_workstreams")
      .update({
        objective_id: parsed.data.objectiveId,
        code: parsed.data.code,
        name: parsed.data.name,
        description: parsed.data.description,
        sort_order: parsed.data.sortOrder,
      })
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui workstream."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Workstream berhasil diperbarui.",
      data: { id: parsed.data.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat memperbarui workstream." };
  }
}

export async function deleteWorkstreamAction(
  input: DeleteWorkstreamInput
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = deleteWorkstreamSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID workstream tidak valid." };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("hc_workstreams")
      .select("id, planning_year_id")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (!existing) {
      return { success: false, error: "Workstream tidak ditemukan." };
    }

    const yearStatus = await getPlanningYearStatus(existing.planning_year_id);
    if (!yearStatus || !canEditPlanningYearStructure(yearStatus, true)) {
      return {
        success: false,
        error: "Tahun perencanaan sudah dikunci/ditutup sehingga workstream tidak dapat dihapus.",
      };
    }

    const { count: progCount } = await supabase
      .from("hc_programs")
      .select("id", { count: "exact", head: true })
      .eq("workstream_id", parsed.data.id);

    if ((progCount ?? 0) > 0) {
      return {
        success: false,
        error: `Workstream tidak dapat dihapus karena masih memiliki ${progCount} program. Pindahkan atau hapus program terkait terlebih dahulu.`,
      };
    }

    const { error } = await supabase
      .from("hc_workstreams")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus workstream."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Workstream berhasil dihapus.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menghapus workstream." };
  }
}

// ============================================================================
// 4. PROGRAMS & APPROVAL WORKFLOW ACTIONS
// ============================================================================

export async function createProgramAction(
  input: CreateProgramInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcValidator();
    const parsed = createProgramSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data proposal program tidak valid. Periksa kembali kolom yang diisi.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const yearStatus = await getPlanningYearStatus(parsed.data.planningYearId);
    if (!yearStatus) {
      return { success: false, error: "Tahun perencanaan tidak ditemukan." };
    }
    if (isPlanningYearLocked(yearStatus)) {
      return {
        success: false,
        error: "Tahun perencanaan sudah dikunci/ditutup sehingga program baru tidak dapat ditambahkan.",
      };
    }

    const supabase = await createClient();
    const { data: ws } = await supabase
      .from("hc_workstreams")
      .select("id, planning_year_id")
      .eq("id", parsed.data.workstreamId)
      .maybeSingle();

    if (!ws || ws.planning_year_id !== parsed.data.planningYearId) {
      return {
        success: false,
        error: "Workstream yang dipilih tidak valid untuk tahun perencanaan ini.",
      };
    }

    const { data, error } = await supabase
      .from("hc_programs")
      .insert({
        planning_year_id: parsed.data.planningYearId,
        workstream_id: parsed.data.workstreamId,
        code: parsed.data.code,
        title: parsed.data.title,
        description: parsed.data.description,
        deliverables: parsed.data.deliverables,
        start_date: parsed.data.startDate,
        end_date: parsed.data.endDate,
        approval_status: "draft",
        created_by: user.id,
        updated_by: user.id,
      })
      .select("id")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menambahkan proposal program."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Proposal program berhasil ditambahkan sebagai Draft.",
      data,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menyimpan program." };
  }
}

export async function updateProgramAction(
  input: UpdateProgramInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcValidator();
    const parsed = updateProgramSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan program tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const ctx = await getProgramLockContext(parsed.data.id);
    if (!ctx) {
      return { success: false, error: "Program tidak ditemukan." };
    }
    if (!canEditProgramPlan(ctx.yearStatus, ctx.approvalStatus, true)) {
      return {
        success: false,
        error:
          "Program atau tahun perencanaan sudah dikunci sehingga rencana program tidak dapat diubah.",
      };
    }

    const supabase = await createClient();
    const { data: ws } = await supabase
      .from("hc_workstreams")
      .select("id, planning_year_id")
      .eq("id", parsed.data.workstreamId)
      .maybeSingle();

    if (!ws || ws.planning_year_id !== ctx.planningYearId) {
      return {
        success: false,
        error: "Workstream yang dipilih tidak valid untuk tahun perencanaan ini.",
      };
    }

    const { error } = await supabase
      .from("hc_programs")
      .update({
        workstream_id: parsed.data.workstreamId,
        code: parsed.data.code,
        title: parsed.data.title,
        description: parsed.data.description,
        deliverables: parsed.data.deliverables,
        start_date: parsed.data.startDate,
        end_date: parsed.data.endDate,
        updated_by: user.id,
      })
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui program."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Data program berhasil diperbarui.",
      data: { id: parsed.data.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat memperbarui program." };
  }
}

export async function deleteProgramAction(
  input: DeleteProgramInput
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = deleteProgramSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID program tidak valid." };
    }

    const ctx = await getProgramLockContext(parsed.data.id);
    if (!ctx) {
      return { success: false, error: "Program tidak ditemukan." };
    }
    if (!canDeleteProgram(ctx.yearStatus, ctx.approvalStatus, true)) {
      return {
        success: false,
        error:
          "Program yang sudah disetujui/dikunci tidak dapat dihapus.",
      };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("hc_programs")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus program."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Program berhasil dihapus.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menghapus program." };
  }
}

export async function submitProgramAction(
  input: SubmitProgramInput
): Promise<ActionResult> {
  try {
    const user = await requireHcValidator();
    const parsed = submitProgramSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID program tidak valid." };
    }

    const ctx = await getProgramLockContext(parsed.data.programId);
    if (!ctx) {
      return { success: false, error: "Program tidak ditemukan." };
    }
    if (!canSubmitProgram(ctx.yearStatus, ctx.approvalStatus, true)) {
      return {
        success: false,
        error:
          "Hanya program berstatus Draft atau Perlu Revisi pada tahun perencanaan terbuka yang dapat diajukan.",
      };
    }

    const isResubmit = ctx.approvalStatus === "revision_required";
    const supabase = await createClient();
    const { error } = await supabase
      .from("hc_programs")
      .update({
        approval_status: "submitted",
        updated_by: user.id,
      })
      .eq("id", parsed.data.programId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal mengajukan proposal program."),
      };
    }

    await recordAuditLog({
      planningYearId: ctx.planningYearId,
      entityType: "program",
      entityId: ctx.id,
      action: isResubmit ? "resubmit_program" : "submit_program",
      metadata: { title: ctx.title, previous_status: ctx.approvalStatus },
      actorProfileId: user.id,
    });

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: isResubmit
        ? "Revisi program berhasil diajukan ulang untuk review HC Head."
        : "Proposal program berhasil diajukan untuk review HC Head.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mengajukan proposal program.",
    };
  }
}

export async function reviewProgramAction(
  input: ReviewProgramInput
): Promise<ActionResult> {
  try {
    const user = await requireHcHead();
    const parsed = reviewProgramSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.flatten().fieldErrors.reviewNote?.[0] ??
          "Data review program tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const ctx = await getProgramLockContext(parsed.data.programId);
    if (!ctx) {
      return { success: false, error: "Program tidak ditemukan." };
    }
    if (!canReviewProgram(ctx.yearStatus, ctx.approvalStatus, true)) {
      return {
        success: false,
        error:
          "Hanya program berstatus Menunggu Review pada tahun perencanaan terbuka yang dapat direview.",
      };
    }

    const nextStatus: HcProgramApprovalStatus =
      parsed.data.decision === "approve"
        ? "approved_locked"
        : "revision_required";

    const supabase = await createClient();
    const { error } = await supabase
      .from("hc_programs")
      .update({
        approval_status: nextStatus,
        review_note: parsed.data.reviewNote,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        updated_by: user.id,
      })
      .eq("id", parsed.data.programId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menyimpan keputusan review program."),
      };
    }

    // Move planning year from draft -> in_review when HC Head starts reviewing programs
    if (ctx.yearStatus === "draft") {
      await supabase
        .from("hc_planning_years")
        .update({ status: "in_review", updated_by: user.id })
        .eq("id", ctx.planningYearId);
    }

    await recordAuditLog({
      planningYearId: ctx.planningYearId,
      entityType: "program",
      entityId: ctx.id,
      action:
        parsed.data.decision === "approve"
          ? "approve_program"
          : "request_program_revision",
      note: parsed.data.reviewNote,
      metadata: { title: ctx.title, decision: parsed.data.decision },
      actorProfileId: user.id,
    });

    revalidateHcPlanningPaths();
    return {
      success: true,
      message:
        parsed.data.decision === "approve"
          ? `Program "${ctx.title}" disetujui & dikunci (approved_locked).`
          : `Program "${ctx.title}" dikembalikan untuk revisi.`,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memproses review program.",
    };
  }
}

export async function reopenProgramAction(
  input: ReopenProgramInput
): Promise<ActionResult> {
  try {
    const user = await requireHcHead();
    const parsed = reopenProgramSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Alasan pembukaan revisi minimal 5 karakter.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const ctx = await getProgramLockContext(parsed.data.programId);
    if (!ctx) {
      return { success: false, error: "Program tidak ditemukan." };
    }
    if (!canReopenProgram(ctx.yearStatus, ctx.approvalStatus, true)) {
      return {
        success: false,
        error:
          "Program hanya dapat dibuka kembali jika tahun perencanaan tidak terkunci dan program berstatus Disetujui & Terkunci.",
      };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("hc_programs")
      .update({
        approval_status: "revision_required",
        review_note: parsed.data.reason,
        reviewed_by: user.id,
        reviewed_at: new Date().toISOString(),
        updated_by: user.id,
      })
      .eq("id", parsed.data.programId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal membuka kembali program untuk revisi."),
      };
    }

    await recordAuditLog({
      planningYearId: ctx.planningYearId,
      entityType: "program",
      entityId: ctx.id,
      action: "reopen_program",
      note: parsed.data.reason,
      metadata: { title: ctx.title },
      actorProfileId: user.id,
    });

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: `Program "${ctx.title}" dibuka kembali ke status Perlu Revisi.`,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat membuka kembali program.",
    };
  }
}

// ============================================================================
// 5. PROGRAM KPI ACTIONS (Monthly & Annual + Monthly Targets Jan-Des)
// ============================================================================

export async function createProgramKpiAction(
  input: CreateProgramKpiInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcValidator();
    const parsed = createProgramKpiSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data KPI program tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const ctx = await getProgramLockContext(parsed.data.programId);
    if (!ctx) {
      return { success: false, error: "Program tidak ditemukan." };
    }
    if (isProgramPlanLocked(ctx.yearStatus, ctx.approvalStatus)) {
      return {
        success: false,
        error: "Program atau tahun perencanaan sudah dikunci sehingga KPI tidak dapat ditambahkan.",
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("hc_program_kpis")
      .insert({
        program_id: parsed.data.programId,
        name: parsed.data.name,
        tracking_frequency: parsed.data.trackingFrequency,
        unit: parsed.data.unit,
        target_value: parsed.data.targetValue,
      })
      .select("id")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menambahkan KPI program."),
      };
    }

    if (parsed.data.trackingFrequency === "monthly") {
      const targetMap = new Map<number, number>();
      for (const entry of parsed.data.monthlyTargets) {
        targetMap.set(entry.month, entry.targetValue);
      }

      const rows = Array.from({ length: 12 }, (_, idx) => {
        const month = idx + 1;
        return {
          kpi_id: data.id,
          month,
          target_value: targetMap.get(month) ?? 0,
          updated_by: user.id,
        };
      });

      const { error: monthlyErr } = await supabase
        .from("hc_kpi_monthly_entries")
        .upsert(rows, { onConflict: "kpi_id,month" });

      if (monthlyErr) {
        return {
          success: false,
          error: mapPostgresError(
            monthlyErr,
            "KPI tersimpan, tetapi gagal menyimpan target bulanan Jan–Des."
          ),
        };
      }
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "KPI program berhasil ditambahkan.",
      data,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menyimpan KPI." };
  }
}

export async function updateProgramKpiAction(
  input: UpdateProgramKpiInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireHcValidator();
    const parsed = updateProgramKpiSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan KPI tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: existingKpi } = await supabase
      .from("hc_program_kpis")
      .select("id, program_id")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (!existingKpi) {
      return { success: false, error: "KPI tidak ditemukan." };
    }

    const ctx = await getProgramLockContext(existingKpi.program_id);
    if (!ctx || isProgramPlanLocked(ctx.yearStatus, ctx.approvalStatus)) {
      return {
        success: false,
        error: "Program atau tahun perencanaan sudah dikunci sehingga KPI tidak dapat diubah.",
      };
    }

    const { error } = await supabase
      .from("hc_program_kpis")
      .update({
        name: parsed.data.name,
        tracking_frequency: parsed.data.trackingFrequency,
        unit: parsed.data.unit,
        target_value: parsed.data.targetValue,
      })
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui KPI program."),
      };
    }

    if (parsed.data.trackingFrequency === "monthly") {
      const targetMap = new Map<number, number>();
      for (const entry of parsed.data.monthlyTargets) {
        targetMap.set(entry.month, entry.targetValue);
      }

      const rows = Array.from({ length: 12 }, (_, idx) => {
        const month = idx + 1;
        return {
          kpi_id: parsed.data.id,
          month,
          target_value: targetMap.get(month) ?? 0,
          updated_by: user.id,
        };
      });

      const { error: monthlyErr } = await supabase
        .from("hc_kpi_monthly_entries")
        .upsert(rows, { onConflict: "kpi_id,month" });

      if (monthlyErr) {
        return {
          success: false,
          error: mapPostgresError(
            monthlyErr,
            "KPI diperbarui, tetapi gagal menyimpan target bulanan Jan–Des."
          ),
        };
      }
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "KPI program berhasil diperbarui.",
      data: { id: parsed.data.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat memperbarui KPI." };
  }
}

export async function deleteProgramKpiAction(
  input: DeleteProgramKpiInput
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = deleteProgramKpiSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID KPI tidak valid." };
    }

    const supabase = await createClient();
    const { data: existingKpi } = await supabase
      .from("hc_program_kpis")
      .select("id, program_id")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (!existingKpi) {
      return { success: false, error: "KPI tidak ditemukan." };
    }

    const ctx = await getProgramLockContext(existingKpi.program_id);
    if (!ctx || isProgramPlanLocked(ctx.yearStatus, ctx.approvalStatus)) {
      return {
        success: false,
        error: "Program atau tahun perencanaan sudah dikunci sehingga KPI tidak dapat dihapus.",
      };
    }

    const { error } = await supabase
      .from("hc_program_kpis")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus KPI program."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "KPI program berhasil dihapus.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menghapus KPI." };
  }
}

// ============================================================================
// 6. ACTIVITIES & BUDGET PLAN ACTIONS (Auto-rollup via DB trigger)
// ============================================================================

export async function createActivityAction(
  input: CreateActivityInput
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireHcValidator();
    const parsed = createActivitySchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data aktivitas program tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const ctx = await getProgramLockContext(parsed.data.programId);
    if (!ctx) {
      return { success: false, error: "Program tidak ditemukan." };
    }
    if (isProgramPlanLocked(ctx.yearStatus, ctx.approvalStatus)) {
      return {
        success: false,
        error:
          "Program atau tahun perencanaan sudah dikunci sehingga aktivitas tidak dapat ditambahkan.",
      };
    }

    if (parsed.data.picProfileId) {
      const validPic = await isValidHcAssignee(parsed.data.picProfileId);
      if (!validPic) {
        return {
          success: false,
          error: "PIC yang dipilih bukan anggota aktif tim HC.",
          fieldErrors: { picProfileId: ["Pilih PIC dari daftar anggota HC aktif."] },
        };
      }
    }

    if (parsed.data.supervisorProfileId) {
      const validSup = await isValidHcAssignee(parsed.data.supervisorProfileId);
      if (!validSup) {
        return {
          success: false,
          error: "Supervisor yang dipilih bukan anggota aktif tim HC.",
          fieldErrors: {
            supervisorProfileId: ["Pilih Supervisor dari daftar anggota HC aktif."],
          },
        };
      }
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("hc_activities")
      .insert({
        program_id: parsed.data.programId,
        title: parsed.data.title,
        description: parsed.data.description,
        pic_profile_id: parsed.data.picProfileId,
        supervisor_profile_id: parsed.data.supervisorProfileId,
        start_date: parsed.data.startDate,
        due_date: parsed.data.dueDate,
        weight: parsed.data.weight,
        budget_plan: parsed.data.budgetPlan,
      })
      .select("id")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menambahkan aktivitas."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Aktivitas berhasil ditambahkan dan total anggaran program diperbarui otomatis.",
      data,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menyimpan aktivitas.",
    };
  }
}

export async function updateActivityAction(
  input: UpdateActivityInput
): Promise<ActionResult<{ id: string }>> {
  try {
    await requireHcValidator();
    const parsed = updateActivitySchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan aktivitas tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("hc_activities")
      .select("id, program_id")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (!existing) {
      return { success: false, error: "Aktivitas tidak ditemukan." };
    }

    const ctx = await getProgramLockContext(existing.program_id);
    if (!ctx || isProgramPlanLocked(ctx.yearStatus, ctx.approvalStatus)) {
      return {
        success: false,
        error:
          "Program atau tahun perencanaan sudah dikunci sehingga aktivitas tidak dapat diubah.",
      };
    }

    if (parsed.data.picProfileId) {
      const validPic = await isValidHcAssignee(parsed.data.picProfileId);
      if (!validPic) {
        return {
          success: false,
          error: "PIC yang dipilih bukan anggota aktif tim HC.",
          fieldErrors: { picProfileId: ["Pilih PIC dari daftar anggota HC aktif."] },
        };
      }
    }

    if (parsed.data.supervisorProfileId) {
      const validSup = await isValidHcAssignee(parsed.data.supervisorProfileId);
      if (!validSup) {
        return {
          success: false,
          error: "Supervisor yang dipilih bukan anggota aktif tim HC.",
          fieldErrors: {
            supervisorProfileId: ["Pilih Supervisor dari daftar anggota HC aktif."],
          },
        };
      }
    }

    const { error } = await supabase
      .from("hc_activities")
      .update({
        title: parsed.data.title,
        description: parsed.data.description,
        pic_profile_id: parsed.data.picProfileId,
        supervisor_profile_id: parsed.data.supervisorProfileId,
        start_date: parsed.data.startDate,
        due_date: parsed.data.dueDate,
        weight: parsed.data.weight,
        budget_plan: parsed.data.budgetPlan,
      })
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui aktivitas."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Aktivitas berhasil diperbarui dan total anggaran program disesuaikan.",
      data: { id: parsed.data.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memperbarui aktivitas.",
    };
  }
}

export async function deleteActivityAction(
  input: DeleteActivityInput
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = deleteActivitySchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID aktivitas tidak valid." };
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("hc_activities")
      .select("id, program_id")
      .eq("id", parsed.data.id)
      .maybeSingle();

    if (!existing) {
      return { success: false, error: "Aktivitas tidak ditemukan." };
    }

    const ctx = await getProgramLockContext(existing.program_id);
    if (!ctx || isProgramPlanLocked(ctx.yearStatus, ctx.approvalStatus)) {
      return {
        success: false,
        error:
          "Program atau tahun perencanaan sudah dikunci sehingga aktivitas tidak dapat dihapus.",
      };
    }

    const { error } = await supabase
      .from("hc_activities")
      .delete()
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus aktivitas."),
      };
    }

    revalidateHcPlanningPaths();
    return {
      success: true,
      message: "Aktivitas berhasil dihapus dan total anggaran program diperbarui.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menghapus aktivitas.",
    };
  }
}
