"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireApprover, requireSession } from "@/lib/auth/guard";
import { createClient } from "@/lib/supabase/server";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import {
  cancelChangeRequestSchema,
  createChangeRequestSchema,
  reviewChangeRequestSchema,
  type CancelChangeRequestInput,
  type CreateChangeRequestInput,
  type ReviewChangeRequestInput,
} from "@/lib/validators/change-requests";
import type { ActionResult } from "@/types/action";

export async function createChangeRequestAction(
  input: CreateChangeRequestInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireSession();

    const parsed = createChangeRequestSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data pengajuan belum lengkap atau tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("change_requests")
      .insert({
        request_type: parsed.data.requestType,
        title: parsed.data.title,
        department_id: parsed.data.departmentId ?? null,
        position_id: parsed.data.positionId ?? null,
        description: parsed.data.description,
        reason: parsed.data.reason?.trim() ? parsed.data.reason.trim() : null,
        status: "pending",
        submitted_by: user.id,
      })
      .select("id")
      .single();

    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal mengirim pengajuan perubahan."),
      };
    }

    revalidatePath("/approvals");
    revalidatePath("/");
    return {
      success: true,
      message: "Pengajuan perubahan berhasil dikirim dan menunggu persetujuan Leader.",
      data: { id: data.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mengirim pengajuan.",
    };
  }
}

export async function reviewChangeRequestAction(
  input: ReviewChangeRequestInput
): Promise<ActionResult> {
  try {
    const approver = await requireApprover();

    const parsed = reviewChangeRequestSchema.safeParse(input);
    if (!parsed.success) {
      const firstError =
        Object.values(parsed.error.flatten().fieldErrors).flat()[0] ??
        "Data peninjauan tidak valid.";
      return {
        success: false,
        error: firstError,
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from("change_requests")
      .select("id, status")
      .eq("id", parsed.data.id)
      .single();

    if (fetchError || !existing) {
      return { success: false, error: "Pengajuan tidak ditemukan." };
    }

    if (existing.status !== "pending") {
      return {
        success: false,
        error: "Pengajuan ini sudah diproses sebelumnya.",
      };
    }

    const { error: updateError } = await supabase
      .from("change_requests")
      .update({
        status: parsed.data.decision,
        reviewed_by: approver.id,
        reviewed_at: new Date().toISOString(),
        review_note: parsed.data.reviewNote?.trim()
          ? parsed.data.reviewNote.trim()
          : null,
      })
      .eq("id", parsed.data.id);

    if (updateError) {
      return {
        success: false,
        error: mapPostgresError(updateError, "Gagal menyimpan keputusan approval."),
      };
    }

    revalidatePath("/approvals");
    revalidatePath("/");
    return {
      success: true,
      message:
        parsed.data.decision === "approved"
          ? "Pengajuan berhasil disetujui."
          : "Pengajuan telah ditolak dengan catatan.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memproses approval.",
    };
  }
}

export async function cancelChangeRequestAction(
  input: CancelChangeRequestInput
): Promise<ActionResult> {
  try {
    const user = await requireSession();

    const parsed = cancelChangeRequestSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID pengajuan tidak valid." };
    }

    const supabase = await createClient();
    const { data: existing, error: fetchError } = await supabase
      .from("change_requests")
      .select("id, status, submitted_by")
      .eq("id", parsed.data.id)
      .single();

    if (fetchError || !existing) {
      return { success: false, error: "Pengajuan tidak ditemukan." };
    }

    if (existing.submitted_by !== user.id) {
      return {
        success: false,
        error: "Anda hanya dapat membatalkan pengajuan milik Anda sendiri.",
      };
    }

    if (existing.status !== "pending") {
      return {
        success: false,
        error: "Hanya pengajuan yang masih menunggu approval yang dapat dibatalkan.",
      };
    }

    const { error: updateError } = await supabase
      .from("change_requests")
      .update({ status: "cancelled" })
      .eq("id", parsed.data.id);

    if (updateError) {
      return {
        success: false,
        error: mapPostgresError(updateError, "Gagal membatalkan pengajuan."),
      };
    }

    revalidatePath("/approvals");
    revalidatePath("/");
    return {
      success: true,
      message: "Pengajuan berhasil dibatalkan.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat membatalkan pengajuan.",
    };
  }
}
