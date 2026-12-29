"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  createJobDescriptionDraftSchema,
  jobDescriptionIdSchema,
  updateJobDescriptionDraftSchema,
  type CreateJobDescriptionDraftInput,
  type JobDescriptionIdInput,
  type UpdateJobDescriptionDraftInput,
} from "@/lib/validators/job-descriptions";
import type { ActionResult } from "@/types/action";

function revalidateJdPaths() {
  revalidatePath("/");
  revalidatePath("/positions");
  revalidatePath("/org-chart");
  revalidatePath("/job-descriptions");
}

export async function createJobDescriptionDraftAction(
  input: CreateJobDescriptionDraftInput
): Promise<ActionResult<{ id: string; versionNumber: number }>> {
  try {
    const admin = await requireAdmin();
    const parsed = createJobDescriptionDraftSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data draft Job Description belum lengkap atau tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();

    // Compute next version number for this position
    const { data: latestVersions, error: verError } = await supabase
      .from("job_descriptions")
      .select("version_number")
      .eq("position_id", parsed.data.positionId)
      .order("version_number", { ascending: false })
      .limit(1);

    if (verError) {
      return {
        success: false,
        error: "Gagal menghitung nomor versi Job Description.",
      };
    }

    const nextVersion =
      latestVersions && latestVersions.length > 0
        ? latestVersions[0].version_number + 1
        : 1;

    // Auto-generate document_code when left empty: PREFIX-JD-DEPTCODE-SEQ
    let resolvedDocCode = parsed.data.documentCode;
    if (!resolvedDocCode) {
      const [settingsRes, posRes] = await Promise.all([
        supabase
          .from("company_settings")
          .select("document_code_prefix")
          .eq("id", 1)
          .maybeSingle(),
        supabase
          .from("positions")
          .select("code, department_id, departments(code, name)")
          .eq("id", parsed.data.positionId)
          .maybeSingle(),
      ]);
      const prefix =
        (settingsRes.data?.document_code_prefix as string | null)?.trim() || "RCE";
      const deptObj = Array.isArray(posRes.data?.departments)
        ? posRes.data?.departments[0]
        : posRes.data?.departments;
      const rawDeptCode =
        (deptObj as { code?: string | null; name?: string } | null)?.code?.trim() ||
        (deptObj as { name?: string } | null)?.name
          ?.replace(/[^A-Za-z0-9]/g, "")
          .slice(0, 3)
          .toUpperCase() ||
        "GEN";
      const posCode = (posRes.data?.code as string | null)?.trim();
      if (posCode) {
        resolvedDocCode = `${prefix}-JD-${posCode}`;
      } else {
        const { count } = await supabase
          .from("positions")
          .select("id", { count: "exact", head: true })
          .eq("department_id", posRes.data?.department_id ?? "");
        const seq = String(Math.max(1, count ?? 1)).padStart(3, "0");
        resolvedDocCode = `${prefix}-JD-${rawDeptCode}-${seq}`;
      }
    }

    // Auto-calculate next_review_date (+1 year from effective_date) if not explicitly provided
    let resolvedNextReview = parsed.data.nextReviewDate;
    if (!resolvedNextReview && parsed.data.effectiveDate) {
      const [y, m, d] = parsed.data.effectiveDate.split("-").map(Number);
      const day = m === 2 && d === 29 ? 28 : d;
      resolvedNextReview = `${y + 1}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }

    const { data, error } = await supabase
      .from("job_descriptions")
      .insert({
        position_id: parsed.data.positionId,
        version_number: nextVersion,
        status: "draft",
        job_purpose: parsed.data.jobPurpose,
        responsibilities: parsed.data.responsibilities,
        authorities: parsed.data.authorities,
        job_dimensions: parsed.data.jobDimensions,
        key_challenges: parsed.data.keyChallenges,
        qualifications: parsed.data.qualifications,
        competencies: parsed.data.competencies,
        work_relationships: parsed.data.workRelationships,
        performance_indicators: parsed.data.performanceIndicators,
        working_conditions: parsed.data.workingConditions,
        mercer_ipe_profile: parsed.data.mercerIpeProfile,
        document_code: resolvedDocCode,
        effective_date: parsed.data.effectiveDate,
        next_review_date: resolvedNextReview,
        change_summary: parsed.data.changeSummary,
        created_by: admin.id,
        updated_by: admin.id,
      })
      .select("id, version_number")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal membuat draft Job Description."),
      };
    }

    revalidateJdPaths();
    return {
      success: true,
      message: `Draft Job Description v${data.version_number} berhasil dibuat.`,
      data: { id: data.id, versionNumber: data.version_number },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat draft Job Description.",
    };
  }
}

export async function updateJobDescriptionDraftAction(
  input: UpdateJobDescriptionDraftInput
): Promise<ActionResult<{ id: string; versionNumber: number }>> {
  try {
    const admin = await requireAdmin();
    const parsed = updateJobDescriptionDraftSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan draft Job Description tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();

    // Ensure target is still a draft
    const { data: current, error: fetchErr } = await supabase
      .from("job_descriptions")
      .select("id, status, version_number")
      .eq("id", parsed.data.id)
      .single();

    if (fetchErr || !current) {
      return { success: false, error: "Job Description tidak ditemukan." };
    }

    if (current.status !== "draft") {
      return {
        success: false,
        error:
          "JD yang sudah aktif atau diarsipkan tidak dapat diubah langsung. Buat draft baru untuk melakukan revisi.",
      };
    }

    let resolvedNextReview = parsed.data.nextReviewDate;
    if (!resolvedNextReview && parsed.data.effectiveDate) {
      const [y, m, d] = parsed.data.effectiveDate.split("-").map(Number);
      const day = m === 2 && d === 29 ? 28 : d;
      resolvedNextReview = `${y + 1}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    }

    const { data, error } = await supabase
      .from("job_descriptions")
      .update({
        job_purpose: parsed.data.jobPurpose,
        responsibilities: parsed.data.responsibilities,
        authorities: parsed.data.authorities,
        job_dimensions: parsed.data.jobDimensions,
        key_challenges: parsed.data.keyChallenges,
        qualifications: parsed.data.qualifications,
        competencies: parsed.data.competencies,
        work_relationships: parsed.data.workRelationships,
        performance_indicators: parsed.data.performanceIndicators,
        working_conditions: parsed.data.workingConditions,
        mercer_ipe_profile: parsed.data.mercerIpeProfile,
        document_code: parsed.data.documentCode,
        effective_date: parsed.data.effectiveDate,
        next_review_date: resolvedNextReview,
        change_summary: parsed.data.changeSummary,
        updated_by: admin.id,
      })
      .eq("id", parsed.data.id)
      .eq("status", "draft")
      .select("id, version_number")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(
          error,
          "Gagal memperbarui draft Job Description."
        ),
      };
    }

    revalidateJdPaths();
    return {
      success: true,
      message: `Draft Job Description v${data.version_number} berhasil diperbarui.`,
      data: { id: data.id, versionNumber: data.version_number },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memperbarui draft Job Description.",
    };
  }
}

export async function publishJobDescriptionAction(
  input: JobDescriptionIdInput
): Promise<ActionResult<{ id: string; versionNumber: number }>> {
  try {
    await requireAdmin();
    const parsed = jobDescriptionIdSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID Job Description tidak valid." };
    }

    const supabase = await createClient();

    // Atomic single-transaction publish via PostgreSQL RPC
    const { data, error } = await supabase.rpc("publish_job_description", {
      p_jd_id: parsed.data.id,
    });

    if (error || !data) {
      return {
        success: false,
        error:
          error?.message ||
          mapPostgresError(error, "Gagal memublikasikan Job Description."),
      };
    }

    const published = data as { id: string; version_number: number };

    revalidateJdPaths();
    return {
      success: true,
      message: `Job Description v${published.version_number} berhasil dipublikasikan sebagai versi aktif.`,
      data: { id: published.id, versionNumber: published.version_number },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memublikasikan Job Description.",
    };
  }
}

export async function deleteJobDescriptionDraftAction(
  input: JobDescriptionIdInput
): Promise<ActionResult> {
  try {
    await requireAdmin();
    const parsed = jobDescriptionIdSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID Job Description tidak valid." };
    }

    const supabase = await createClient();

    const { data: current, error: fetchErr } = await supabase
      .from("job_descriptions")
      .select("id, status, version_number")
      .eq("id", parsed.data.id)
      .single();

    if (fetchErr || !current) {
      return { success: false, error: "Job Description tidak ditemukan." };
    }

    if (current.status !== "draft") {
      return {
        success: false,
        error:
          "Hanya Job Description berstatus draft yang dapat dihapus. Versi aktif dan arsip dipertahankan sebagai riwayat.",
      };
    }

    const { error } = await supabase
      .from("job_descriptions")
      .delete()
      .eq("id", parsed.data.id)
      .eq("status", "draft");

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menghapus draft Job Description."),
      };
    }

    revalidateJdPaths();
    return {
      success: true,
      message: `Draft Job Description v${current.version_number} berhasil dihapus.`,
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menghapus draft Job Description.",
    };
  }
}
