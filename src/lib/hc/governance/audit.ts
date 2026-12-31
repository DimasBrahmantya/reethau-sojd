import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export async function logGovernanceAudit(input: {
  entityType: "document" | "action_item" | "work_plan" | "culture_session" | "meeting" | "settings";
  entityId?: string | null;
  action: string;
  summary: string;
  actorId: string;
}): Promise<void> {
  try {
    await createAdminClient().from("hc_governance_audit_logs").insert({
      entity_type: input.entityType,
      entity_id: input.entityId ?? null,
      action: input.action,
      summary: input.summary,
      actor_id: input.actorId,
    });
  } catch {
    // Audit logging should never break the primary user transaction.
  }
}
