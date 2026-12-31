"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthError, requireHcHead, requireHcValidator } from "@/lib/auth/guard";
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

function revalidateCulturePaths(sessionId?: string) {
  revalidatePath("/hc/culture");
  if (sessionId) revalidatePath(`/hc/culture/${sessionId}`);
}

const monthOpt = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Periode harus berformat YYYY-MM.")
  .nullable()
  .optional()
  .transform((v) => v ?? null);

const sessionSchema = z.object({
  title: zText("Judul sesi", 200),
  session_date: zDate("Tanggal sesi"),
  department_id: zOptUuid(),
  organizer_profile_id: zOptUuid(),
  category: zOptText(80),
  location: zOptText(200),
  month_period: monthOpt,
  status: z.enum(["draft", "finalized"], { error: "Status tidak valid." }),
  culture_value: zOptText(120),
  theme_value: zOptText(120),
  behavior_focus: zOptText(),
  objective: zOptText(),
  participant_group: zOptText(200),
  attendance: z
    .number()
    .int("Kehadiran harus bilangan bulat.")
    .min(0)
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  summary: zOptText(),
  good_points: zOptText(),
  improvement_areas: zOptText(),
  next_session_topic: zOptText(200),
});

export async function saveCultureSessionAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  return saveGovernanceRecord({
    table: "hc_culture_sessions",
    schema: sessionSchema,
    input,
    id,
    entityLabel: "Sesi budaya",
    revalidate: () => revalidateCulturePaths(id ?? undefined),
    insertOnly: (actor) => ({ created_by: actor.id }),
  });
}

export async function deleteCultureSessionAction(id: string): Promise<ActionResult> {
  return deleteGovernanceRecord({
    table: "hc_culture_sessions",
    id,
    entityLabel: "Sesi budaya",
    revalidate: () => revalidateCulturePaths(),
  });
}

const sessionSectionSchema = sessionSchema.partial().extend({
  status: z.enum(["draft", "finalized"]).optional(),
});

/** Saves Section A (Informasi Sesi) or Section D (Evaluasi Singkat Sesi) + Draft/Finalized transitions. */
export async function saveCultureSessionSectionAction(
  sessionId: string,
  input: Record<string, unknown>,
  sectionLabel: "Informasi Sesi" | "Evaluasi Singkat Sesi"
): Promise<ActionResult> {
  try {
    if (!z.string().uuid().safeParse(sessionId).success) {
      return { success: false, error: "ID sesi budaya tidak valid." };
    }
    const parsed = sessionSectionSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data sesi budaya tidak valid.",
      };
    }

    const admin = createAdminClient();
    const { data: existing } = await admin
      .from("hc_culture_sessions")
      .select("id, status")
      .eq("id", sessionId)
      .maybeSingle();
    if (!existing) return { success: false, error: "Sesi budaya tidak ditemukan." };

    const nextStatus = parsed.data.status ?? existing.status;
    const isTransition = nextStatus === "finalized" || existing.status === "finalized";
    const actor = isTransition
      ? await requireHcHead()
      : await requireHcValidator();

    const { error } = await admin
      .from("hc_culture_sessions")
      .update({ ...parsed.data, status: nextStatus })
      .eq("id", sessionId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, `Gagal menyimpan ${sectionLabel}.`),
      };
    }

    if (isTransition) {
      await logGovernanceAudit({
        entityType: "culture_session",
        entityId: sessionId,
        action: nextStatus === "finalized" ? "finalized" : "reopened",
        summary:
          nextStatus === "finalized"
            ? `Memfinalisasi Culture Session (${sectionLabel}).`
            : `Membuka kembali Culture Session ke Draft (${sectionLabel}).`,
        actorId: actor.id,
      });
    }

    revalidateCulturePaths(sessionId);
    revalidatePath("/hc");
    const message =
      nextStatus === "finalized"
        ? `${sectionLabel} berhasil difinalisasi.`
        : existing.status === "finalized"
          ? `${sectionLabel} dibuka kembali ke Draft.`
          : `${sectionLabel} disimpan sebagai Draft.`;
    return { success: true, message };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return { success: false, error: `Terjadi kesalahan saat menyimpan ${sectionLabel}.` };
  }
}

const caseSchema = z.object({
  session_id: zUuid("Sesi"),
  situation: zText("Situasi", 4000),
  expected_behavior: zOptText(),
  observed_behavior: zOptText(),
  impact: zOptText(),
  key_learning: zOptText(),
  reflection_questions: zOptText(),
  agreement: zOptText(),
  facilitator_notes: zOptText(),
});

export async function saveCultureCaseAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  const sessionId = String(input.session_id ?? "");
  return saveGovernanceRecord({
    table: "hc_culture_cases",
    schema: caseSchema,
    input,
    id,
    entityLabel: "Studi kasus",
    revalidate: () => revalidateCulturePaths(sessionId),
  });
}

export async function deleteCultureCaseAction(
  id: string,
  sessionId: string
): Promise<ActionResult> {
  return deleteGovernanceRecord({
    table: "hc_culture_cases",
    id,
    entityLabel: "Studi kasus",
    revalidate: () => revalidateCulturePaths(sessionId),
  });
}

const commitmentSchema = z.object({
  session_id: zUuid("Sesi"),
  action_text: zText("Komitmen", 2000),
  culture_value: zOptText(120),
  pic_profile_id: zOptUuid(),
  department_id: zOptUuid(),
  target_application: zOptText(),
  evidence_indicator: zOptText(),
  review_date: zOptDate(),
  status: z.enum(["open", "in_progress", "completed", "verified"], {
    error: "Status tidak valid.",
  }),
  notes: zOptText(),
  linked_action_id: zOptUuid(),
});

export async function saveCultureCommitmentAction(
  input: Record<string, unknown>,
  id: string | null
): Promise<ActionResult> {
  const sessionId = String(input.session_id ?? "");
  return saveGovernanceRecord({
    table: "hc_culture_commitments",
    schema: commitmentSchema,
    input,
    id,
    entityLabel: "Komitmen",
    revalidate: () => revalidateCulturePaths(sessionId),
  });
}

export async function deleteCultureCommitmentAction(
  id: string,
  sessionId: string
): Promise<ActionResult> {
  return deleteGovernanceRecord({
    table: "hc_culture_commitments",
    id,
    entityLabel: "Komitmen",
    revalidate: () => revalidateCulturePaths(sessionId),
  });
}

/** 1-click creation of an Action Item directly from a Culture Commitment. */
export async function createActionFromCultureCommitmentAction(
  commitmentId: string,
  sessionId: string
): Promise<ActionResult> {
  try {
    const actor = await requireHcValidator();
    if (!z.string().uuid().safeParse(commitmentId).success) {
      return { success: false, error: "ID komitmen tidak valid." };
    }

    const admin = createAdminClient();
    const { data: commitment } = await admin
      .from("hc_culture_commitments")
      .select("*")
      .eq("id", commitmentId)
      .maybeSingle();

    if (!commitment) {
      return { success: false, error: "Komitmen tidak ditemukan." };
    }
    if (commitment.linked_action_id) {
      return {
        success: false,
        error: "Komitmen ini sudah ditautkan ke Action Item.",
      };
    }

    let deptId: string | null = commitment.department_id;
    if (!deptId) {
      const { data: sess } = await admin
        .from("hc_culture_sessions")
        .select("department_id")
        .eq("id", sessionId)
        .maybeSingle();
      deptId = sess?.department_id ?? null;
    }
    if (!deptId) {
      const { data: firstDept } = await admin
        .from("departments")
        .select("id")
        .order("name")
        .limit(1)
        .maybeSingle();
      deptId = firstDept?.id ?? null;
    }
    if (!deptId) {
      return { success: false, error: "Departemen wajib tersedia untuk membuat Action Item." };
    }

    const trackerId = `ACT-${new Date().getFullYear()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const dueDate =
      commitment.review_date ??
      new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10);

    const { data: created, error: insertError } = await admin
      .from("hc_action_items")
      .insert({
        tracker_id: trackerId,
        title: String(commitment.action_text).slice(0, 200),
        description: commitment.notes ?? commitment.target_application,
        expected_outcome: commitment.evidence_indicator ?? commitment.target_application,
        department_id: deptId,
        assignee_profile_id: commitment.pic_profile_id ?? actor.id,
        due_date: dueDate,
        priority: "medium",
        status: "open",
        progress_pct: 0,
        created_by: actor.id,
      })
      .select("id")
      .single();

    if (insertError || !created) {
      return {
        success: false,
        error: mapPostgresError(insertError, "Gagal membuat Action Item dari komitmen."),
      };
    }

    await admin
      .from("hc_culture_commitments")
      .update({ linked_action_id: created.id })
      .eq("id", commitmentId);

    await logGovernanceAudit({
      entityType: "action_item",
      entityId: created.id,
      action: "created_from_culture_commitment",
      summary: `Membuat Action Item (${trackerId}) dari komitmen Culture Session.`,
      actorId: actor.id,
    });

    revalidateCulturePaths(sessionId);
    revalidatePath("/hc/action-items");
    revalidatePath("/hc");
    return {
      success: true,
      message: `Action item (${trackerId}) berhasil dibuat dan ditautkan.`,
    };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat Action Item.",
    };
  }
}
