"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthError, requireHcHead } from "@/lib/auth/guard";
import {
  deleteGovernanceRecord,
  GovernanceError,
  saveGovernanceRecord,
  zDate,
  zMonth,
  zOptText,
  zOptUuid,
  zText,
  zUuid,
} from "@/lib/hc/governance/crud";
import { createAdminClient } from "@/lib/supabase/admin";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import type { ActionResult } from "@/types/action";

const priority = z.enum(["high", "medium", "low"], { error: "Prioritas tidak valid." });
const pct = z
  .number()
  .int("Progres harus bilangan bulat.")
  .min(0)
  .max(100)
  .nullable()
  .optional()
  .transform((v) => v ?? 0);

function revalidateWorkPaths() {
  revalidatePath("/hc/work-plans");
  revalidatePath("/hc/action-items");
  revalidatePath("/hc");
}

// ----------------------------------------------------------------------------
// Work plans
// ----------------------------------------------------------------------------

const workPlanSchema = z.object({
  department_id: zUuid("Departemen"),
  month_period: zMonth("Periode"),
  title: zText("Judul rencana", 200),
  description: zOptText(),
  owner_profile_id: zOptUuid(),
  kpi_id: zOptUuid(),
  awp_ref: zOptText(80),
  start_date: zDate("Tanggal mulai"),
  due_date: zDate("Tenggat"),
  priority,
  status: z.enum(["not_started", "in_progress", "completed", "delayed", "cancelled"], {
    error: "Status tidak valid.",
  }),
  progress_pct: pct,
  expected_result: zOptText(),
  success_metric: zOptText(),
  risk_support: zOptText(),
  review_actual: zOptText(),
  review_obstacles: zOptText(),
  review_follow_up: zOptText(),
});

export async function saveWorkPlanAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  return saveGovernanceRecord({
    table: "hc_work_plans",
    schema: workPlanSchema,
    input,
    id,
    entityLabel: "Rencana kerja",
    revalidate: revalidateWorkPaths,
    insertOnly: (actor) => ({ created_by: actor.id }),
    prepare: (data) => {
      if (data.due_date < data.start_date) {
        throw new GovernanceError("Tenggat tidak boleh sebelum tanggal mulai.");
      }
      // A plan at 100% is complete; a completed plan is always 100%.
      if (data.status === "completed") return { progress_pct: 100 };
      if (data.progress_pct === 100 && data.status !== "cancelled") {
        return { status: "completed" };
      }
      return {};
    },
  });
}

export async function deleteWorkPlanAction(id: string): Promise<ActionResult> {
  return deleteGovernanceRecord({
    table: "hc_work_plans",
    id,
    entityLabel: "Rencana kerja",
    revalidate: revalidateWorkPaths,
  });
}

// ----------------------------------------------------------------------------
// Action items
// ----------------------------------------------------------------------------

const actionItemSchema = z.object({
  title: zText("Judul tindakan", 200),
  description: zOptText(),
  department_id: zUuid("Departemen"),
  assignee_profile_id: zUuid("Penanggung jawab"),
  due_date: zDate("Tenggat"),
  priority,
  status: z.enum(["open", "in_progress", "completed", "blocked"], {
    error: "Status tidak valid.",
  }),
  progress_pct: pct,
  kpi_id: zOptUuid(),
  work_plan_id: zOptUuid(),
  expected_outcome: zOptText(),
  escalated_to: zOptText(120),
  escalation_notes: zOptText(),
});

export async function saveActionItemAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  return saveGovernanceRecord({
    table: "hc_action_items",
    schema: actionItemSchema,
    input,
    id,
    entityLabel: "Action item",
    revalidate: revalidateWorkPaths,
    insertOnly: (actor) => ({ created_by: actor.id }),
    prepare: async (data, { id: itemId }) => {
      if (itemId) {
        const { data: existing } = await createAdminClient()
          .from("hc_action_items")
          .select("status")
          .eq("id", itemId)
          .maybeSingle();
        if (existing?.status === "verified") {
          throw new GovernanceError(
            "Action item yang sudah terverifikasi terkunci. Tolak verifikasi terlebih dahulu jika perlu diubah."
          );
        }
      }
      const done = data.status === "completed";
      const extra: Record<string, unknown> = {
        completed_at: done ? new Date().toISOString() : null,
        escalated_at: data.escalated_to ? new Date().toISOString() : null,
      };
      if (done) extra.progress_pct = 100;
      return extra;
    },
  });
}

export async function verifyActionItemAction(
  id: string,
  decision: "verify" | "reject",
  notes: string | null
): Promise<ActionResult> {
  try {
    const actor = await requireHcHead();
    if (!z.string().uuid().safeParse(id).success) {
      return { success: false, error: "ID action item tidak valid." };
    }
    const trimmed = notes?.trim() || null;
    if (decision === "reject" && !trimmed) {
      return {
        success: false,
        error: "Catatan wajib diisi saat menolak verifikasi.",
      };
    }

    const admin = createAdminClient();
    const { data: item } = await admin
      .from("hc_action_items")
      .select("id, status, progress_pct")
      .eq("id", id)
      .maybeSingle();
    if (!item) return { success: false, error: "Action item tidak ditemukan." };

    if (decision === "verify" && item.status !== "completed") {
      return {
        success: false,
        error: "Hanya action item berstatus Selesai yang dapat diverifikasi.",
      };
    }
    if (decision === "reject" && item.status !== "completed" && item.status !== "verified") {
      return {
        success: false,
        error: "Hanya action item Selesai atau Terverifikasi yang dapat ditolak verifikasinya.",
      };
    }

    const now = new Date().toISOString();
    const patch =
      decision === "verify"
        ? {
            status: "verified",
            progress_pct: 100,
            verified_at: now,
            verified_by: actor.id,
            verification_notes: trimmed,
          }
        : {
            status: "in_progress",
            completed_at: null,
            verified_at: null,
            verified_by: null,
            verification_notes: trimmed,
          };

    const { error } = await admin
      .from("hc_action_items")
      .update(patch)
      .eq("id", id);
    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memproses verifikasi action item."),
      };
    }

    revalidateWorkPaths();
    return {
      success: true,
      message:
        decision === "verify"
          ? "Action item berhasil diverifikasi."
          : "Verifikasi ditolak; status dikembalikan ke Berjalan.",
    };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return {
      success: false,
      error: "Terjadi kesalahan saat memproses verifikasi.",
    };
  }
}

export async function deleteActionItemAction(id: string): Promise<ActionResult> {
  const { data: existing } = await createAdminClient()
    .from("hc_action_items")
    .select("status")
    .eq("id", id)
    .maybeSingle();
  if (existing?.status === "verified") {
    return {
      success: false,
      error: "Action item yang sudah terverifikasi tidak dapat dihapus.",
    };
  }
  return deleteGovernanceRecord({
    table: "hc_action_items",
    id,
    entityLabel: "Action item",
    revalidate: revalidateWorkPaths,
  });
}
