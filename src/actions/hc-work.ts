"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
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
  status: z.enum(["open", "in_progress", "completed", "blocked", "verified"], {
    error: "Status tidak valid.",
  }),
  progress_pct: pct,
  kpi_id: zOptUuid(),
  work_plan_id: zOptUuid(),
  expected_outcome: zOptText(),
  escalated_to: zOptText(120),
  escalation_notes: zOptText(),
  verification_notes: zOptText(),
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
    prepare: (data, { actor }) => {
      const done = data.status === "completed" || data.status === "verified";
      const extra: Record<string, unknown> = {
        completed_at: done ? new Date().toISOString() : null,
        verified_at: null,
        verified_by: null,
        escalated_at: data.escalated_to ? new Date().toISOString() : null,
      };
      if (done) extra.progress_pct = 100;
      if (data.status === "verified") {
        extra.verified_at = new Date().toISOString();
        extra.verified_by = actor.id;
      }
      return extra;
    },
  });
}

export async function deleteActionItemAction(id: string): Promise<ActionResult> {
  return deleteGovernanceRecord({
    table: "hc_action_items",
    id,
    entityLabel: "Action item",
    revalidate: revalidateWorkPaths,
  });
}
