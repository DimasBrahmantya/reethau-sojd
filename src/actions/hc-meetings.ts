"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthError, requireHcValidator } from "@/lib/auth/guard";
import { logGovernanceAudit } from "@/lib/hc/governance/audit";
import {
  deleteGovernanceRecord,
  saveGovernanceRecord,
  zDate,
  zOptDate,
  zOptText,
  zOptUuid,
  zText,
  zUuid,
} from "@/lib/hc/governance/crud";
import { createAdminClient } from "@/lib/supabase/admin";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import type { ActionResult } from "@/types/action";

function revalidateMeetingPaths(meetingId?: string) {
  revalidatePath("/hc/meetings");
  if (meetingId) revalidatePath(`/hc/meetings/${meetingId}`);
  revalidatePath("/hc/action-items");
  revalidatePath("/hc/kpi-monitoring");
  revalidatePath("/hc");
}

const monthOpt = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Periode harus berformat YYYY-MM.")
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const meetingSchema = z.object({
  title: zText("Judul rapat", 200),
  meeting_type: z
    .enum(["department", "cross_dept_kpi_review"], {
      error: "Tipe rapat tidak valid.",
    })
    .default("department"),
  month_period: monthOpt,
  meeting_date: zDate("Tanggal rapat"),
  start_time: zOptText(10),
  end_time: zOptText(10),
  location: zOptText(200),
  department_id: zOptUuid(),
  organizer_profile_id: zOptUuid(),
  leader_profile_id: zOptUuid(),
  notetaker_profile_id: zOptUuid(),
  participant_ids: z.array(z.string().uuid()).optional().default([]),
  objective: zOptText(),
  summary: zOptText(),
  agenda: zOptText(),
  minutes: zOptText(),
  decisions: zOptText(),
  minutes_status: z
    .enum(["draft", "completed"], { error: "Status notulen tidak valid." })
    .default("draft"),
  next_review_date: zOptDate(),
  escalation_issues: zOptText(),
  escalation_recipient: zOptText(200),
  leader_notes: zOptText(),
});

export async function saveMeetingAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  return saveGovernanceRecord({
    table: "hc_meetings",
    schema: meetingSchema,
    input,
    id,
    entityLabel: "Rapat",
    revalidate: () => revalidateMeetingPaths(id ?? undefined),
    insertOnly: (actor) => ({ created_by: actor.id }),
    prepare: (data) => ({
      is_cross_department: data.meeting_type === "cross_dept_kpi_review",
    }),
  });
}

export async function deleteMeetingAction(id: string): Promise<ActionResult> {
  return deleteGovernanceRecord({
    table: "hc_meetings",
    id,
    entityLabel: "Rapat",
    revalidate: () => revalidateMeetingPaths(),
  });
}

// ----------------------------------------------------------------------------
// Meeting Exception Review + 1-Click Create Action Item
// ----------------------------------------------------------------------------

const exceptionReviewSchema = z.object({
  meeting_id: zUuid("Rapat"),
  exception_id: zUuid("Exception KPI"),
  discussion_notes: zOptText(),
  options: zOptText(),
  decision: zOptText(),
  decided_by_profile_id: zOptUuid(),
  primary_pic_profile_id: zOptUuid(),
  due_date: zOptDate(),
});

export async function saveMeetingExceptionReviewAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  const meetingId = String(input.meeting_id ?? "");
  return saveGovernanceRecord({
    table: "hc_meeting_exception_reviews",
    schema: exceptionReviewSchema,
    input,
    id,
    entityLabel: "Review Exception",
    revalidate: () => revalidateMeetingPaths(meetingId),
    after: async (row) => {
      // Mark exception as reviewed once discussed in a meeting.
      await createAdminClient()
        .from("hc_kpi_exceptions")
        .update({ status: "reviewed" })
        .eq("id", String(row.exception_id))
        .in("status", ["draft", "proposed"]);
    },
  });
}

export async function deleteMeetingExceptionReviewAction(
  id: string,
  meetingId: string
): Promise<ActionResult> {
  return deleteGovernanceRecord({
    table: "hc_meeting_exception_reviews",
    id,
    entityLabel: "Review Exception",
    revalidate: () => revalidateMeetingPaths(meetingId),
  });
}

/** 1-click creation of an Action Item directly from a Meeting Exception Review decision. */
export async function createActionFromExceptionReviewAction(
  reviewId: string,
  meetingId: string
): Promise<ActionResult> {
  try {
    const actor = await requireHcValidator();
    if (!z.string().uuid().safeParse(reviewId).success) {
      return { success: false, error: "ID review exception tidak valid." };
    }

    const admin = createAdminClient();
    const { data: review } = await admin
      .from("hc_meeting_exception_reviews")
      .select("*, hc_kpi_exceptions(id, kpi_id, department_id, facts, decision_requested, proposer_profile_id, hc_kpis(code, name))")
      .eq("id", reviewId)
      .maybeSingle();

    if (!review) {
      return { success: false, error: "Review exception tidak ditemukan." };
    }
    if (review.linked_action_id) {
      return {
        success: false,
        error: "Action item untuk review exception ini sudah pernah dibuat.",
      };
    }

    const exc = review.hc_kpi_exceptions as {
      id: string;
      kpi_id: string;
      department_id: string;
      facts: string;
      decision_requested: string | null;
      proposer_profile_id: string | null;
      hc_kpis: { code: string; name: string } | null;
    } | null;

    if (!exc) {
      return { success: false, error: "Data exception KPI tidak ditemukan." };
    }

    const assigneeId =
      review.primary_pic_profile_id ?? exc.proposer_profile_id ?? actor.id;
    const dueDate =
      review.due_date ??
      new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10);
    const kpiPrefix = exc.hc_kpis ? `[${exc.hc_kpis.code}] ` : "";
    const titleBase =
      review.decision?.trim() ||
      exc.decision_requested?.trim() ||
      `Tindak lanjut ${exc.hc_kpis?.name ?? "Exception KPI"}`;
    const title = `${kpiPrefix}${titleBase}`.slice(0, 200);
    const trackerId = `ACT-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const { data: created, error: insertError } = await admin
      .from("hc_action_items")
      .insert({
        tracker_id: trackerId,
        title,
        description: review.discussion_notes ?? exc.facts,
        expected_outcome: review.decision ?? exc.decision_requested,
        department_id: exc.department_id,
        assignee_profile_id: assigneeId,
        due_date: dueDate,
        priority: "high",
        status: "open",
        progress_pct: 0,
        kpi_id: exc.kpi_id,
        source_meeting_id: meetingId,
        exception_id: exc.id,
        created_by: actor.id,
      })
      .select("id")
      .single();

    if (insertError || !created) {
      return {
        success: false,
        error: mapPostgresError(insertError, "Gagal membuat action item."),
      };
    }

    await admin
      .from("hc_meeting_exception_reviews")
      .update({ linked_action_id: created.id })
      .eq("id", reviewId);

    await logGovernanceAudit({
      entityType: "meeting",
      entityId: meetingId,
      action: "create_action_from_exception",
      summary: `Membuat Action Item (${trackerId}) dari keputusan Exception Review rapat.`,
      actorId: actor.id,
    });

    revalidateMeetingPaths(meetingId);
    return {
      success: true,
      message: `Action item (${trackerId}) berhasil dibuat dari keputusan rapat.`,
    };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat action item.",
    };
  }
}
