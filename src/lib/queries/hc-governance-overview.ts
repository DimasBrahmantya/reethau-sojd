import "server-only";

import { requireHcMember } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";

export interface GovernanceAuditItem {
  id: string;
  entityType: string;
  action: string;
  summary: string;
  actorName: string;
  createdAt: string;
}

export interface HcGovernanceOverview {
  documents: { total: number; pendingReview: number; approved: number };
  kpis: { total: number; onTrack: number; atRisk: number; offTrack: number };
  actions: {
    total: number;
    awaitingVerification: number;
    overdue: number;
    verified: number;
  };
  exceptions: { total: number; proposed: number };
  meetings: { total: number; draftMinutes: number };
  culture: { total: number; finalized: number };
  recentAuditLogs: GovernanceAuditItem[];
}

export async function getHcGovernanceOverview(): Promise<HcGovernanceOverview> {
  await requireHcMember();
  const admin = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);

  const [
    docsRes,
    kpisRes,
    actionsRes,
    excRes,
    meetingsRes,
    cultureRes,
    auditRes,
    profilesRes,
  ] = await Promise.all([
    admin.from("hc_documents").select("status"),
    admin.from("hc_kpis").select("status").eq("is_active", true),
    admin.from("hc_action_items").select("status, due_date"),
    admin.from("hc_kpi_exceptions").select("status"),
    admin.from("hc_meetings").select("minutes_status"),
    admin.from("hc_culture_sessions").select("status"),
    admin
      .from("hc_governance_audit_logs")
      .select("id, entity_type, action, summary, actor_id, created_at")
      .order("created_at", { ascending: false })
      .limit(8),
    admin.from("profiles").select("id, full_name"),
  ]);

  const docs = docsRes.data ?? [];
  const kpis = kpisRes.data ?? [];
  const actions = actionsRes.data ?? [];
  const exceptions = excRes.data ?? [];
  const meetings = meetingsRes.data ?? [];
  const culture = cultureRes.data ?? [];
  const people = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name ?? "Pengguna"])
  );

  const recentAuditLogs: GovernanceAuditItem[] = (auditRes.data ?? []).map(
    (log) => ({
      id: log.id,
      entityType: log.entity_type,
      action: log.action,
      summary: log.summary,
      actorName: log.actor_id ? (people.get(log.actor_id) ?? "Pengguna") : "Sistem",
      createdAt: log.created_at,
    })
  );

  return {
    documents: {
      total: docs.length,
      pendingReview: docs.filter((d) => d.status === "in_review").length,
      approved: docs.filter((d) => d.status === "approved").length,
    },
    kpis: {
      total: kpis.length,
      onTrack: kpis.filter((k) => k.status === "on_track").length,
      atRisk: kpis.filter((k) => k.status === "at_risk").length,
      offTrack: kpis.filter((k) => k.status === "off_track").length,
    },
    actions: {
      total: actions.length,
      awaitingVerification: actions.filter((a) => a.status === "completed").length,
      verified: actions.filter((a) => a.status === "verified").length,
      overdue: actions.filter(
        (a) =>
          a.due_date < today &&
          a.status !== "completed" &&
          a.status !== "verified"
      ).length,
    },
    exceptions: {
      total: exceptions.length,
      proposed: exceptions.filter((e) => e.status === "proposed").length,
    },
    meetings: {
      total: meetings.length,
      draftMinutes: meetings.filter((m) => m.minutes_status === "draft").length,
    },
    culture: {
      total: culture.length,
      finalized: culture.filter((c) => c.status === "finalized").length,
    },
    recentAuditLogs,
  };
}
