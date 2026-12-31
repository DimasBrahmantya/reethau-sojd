"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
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
