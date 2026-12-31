import "server-only";

import { requireHcMember } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getGovernanceLookups,
  nameMap,
  type GovernanceLookups,
} from "@/lib/hc/governance/lookups";
import type {
  GovernanceAttachment,
  GovernanceOption,
  GovernanceRow,
} from "@/components/hc/governance/types";

export interface DepartmentWorkPlanHeader {
  id: string;
  department_id: string;
  month_period: string;
  department_head_id: string | null;
  department_head_name: string | null;
  meeting_date: string | null;
  priorities: string | null;
  support_needed: string | null;
  head_notes: string | null;
  status: "draft" | "finalized";
  finalized_by_name: string | null;
  finalized_at: string | null;
}

export interface WorkPlanData {
  rows: GovernanceRow[];
  headers: DepartmentWorkPlanHeader[];
  lookups: GovernanceLookups;
  months: GovernanceOption[];
}

export async function getWorkPlanData(): Promise<WorkPlanData> {
  await requireHcMember();
  const admin = createAdminClient();
  const [lookups, plansRes, headersRes] = await Promise.all([
    getGovernanceLookups(),
    admin
      .from("hc_work_plans")
      .select("*")
      .order("month_period", { ascending: false })
      .order("sort_order")
      .order("due_date"),
    admin
      .from("hc_department_work_plans")
      .select("*")
      .order("month_period", { ascending: false }),
  ]);
  if (plansRes.error) throw new Error("Gagal memuat rencana kerja.");
  const depts = nameMap(lookups.departments);
  const people = nameMap(lookups.profiles);
  const kpis = nameMap(lookups.kpis);

  const rows: GovernanceRow[] = (plansRes.data ?? []).map((w) => ({
    id: w.id,
    department_id: w.department_id,
    department_name: depts.get(w.department_id) ?? "-",
    month_period: w.month_period,
    title: w.title,
    description: w.description,
    owner_profile_id: w.owner_profile_id,
    owner_name: w.owner_profile_id ? (people.get(w.owner_profile_id) ?? "-") : null,
    kpi_id: w.kpi_id,
    kpi_label: w.kpi_id ? (kpis.get(w.kpi_id) ?? null) : null,
    awp_ref: w.awp_ref,
    start_date: w.start_date,
    due_date: w.due_date,
    priority: w.priority,
    status: w.status,
    progress_pct: w.progress_pct,
    expected_result: w.expected_result,
    success_metric: w.success_metric,
    risk_support: w.risk_support,
    is_previous_review: Boolean(w.is_previous_review),
    review_actual: w.review_actual,
    review_obstacles: w.review_obstacles,
    review_follow_up: w.review_follow_up,
  }));

  const headers: DepartmentWorkPlanHeader[] = (headersRes.data ?? []).map((h) => ({
    id: h.id,
    department_id: h.department_id,
    month_period: h.month_period,
    department_head_id: h.department_head_id,
    department_head_name: h.department_head_id
      ? (people.get(h.department_head_id) ?? "-")
      : null,
    meeting_date: h.meeting_date,
    priorities: h.priorities,
    support_needed: h.support_needed,
    head_notes: h.head_notes,
    status: h.status === "finalized" ? "finalized" : "draft",
    finalized_by_name: h.finalized_by ? (people.get(h.finalized_by) ?? "-") : null,
    finalized_at: h.finalized_at,
  }));

  const months = [...new Set(rows.map((r) => String(r.month_period)))].map((m) => ({
    value: m,
    label: m,
  }));
  return { rows, headers, lookups, months };
}

export interface ActionItemData {
  rows: GovernanceRow[];
  evidenceByActionId: Record<string, GovernanceAttachment[]>;
  lookups: GovernanceLookups;
  workPlans: GovernanceOption[];
}

export async function getActionItemData(): Promise<ActionItemData> {
  await requireHcMember();
  const lookups = await getGovernanceLookups();
  const depts = nameMap(lookups.departments);
  const people = nameMap(lookups.profiles);
  const admin = createAdminClient();

  const [itemsRes, plansRes] = await Promise.all([
    admin.from("hc_action_items").select("*").order("due_date"),
    admin
      .from("hc_work_plans")
      .select("id, title, month_period")
      .order("month_period", { ascending: false }),
  ]);
  if (itemsRes.error) throw new Error("Gagal memuat action item.");

  const workPlans = (plansRes.data ?? []).map((p) => ({
    value: p.id,
    label: `${p.month_period} - ${p.title}`,
  }));
  const planNames = nameMap(workPlans);
  const kpis = nameMap(lookups.kpis);
  const today = new Date().toISOString().slice(0, 10);
  const evidenceByActionId: Record<string, GovernanceAttachment[]> = {};

  const rows: GovernanceRow[] = (itemsRes.data ?? []).map((a) => {
    const files: GovernanceAttachment[] = Array.isArray(a.evidence_files)
      ? (a.evidence_files as GovernanceAttachment[])
      : [];
    evidenceByActionId[a.id] = files;
    return {
      id: a.id,
      tracker_id: a.tracker_id ?? null,
      document_number: a.document_number ?? null,
      title: a.title,
      description: a.description,
      department_id: a.department_id,
      department_name: depts.get(a.department_id) ?? "-",
      assignee_profile_id: a.assignee_profile_id,
      assignee_name: people.get(a.assignee_profile_id) ?? "-",
      due_date: a.due_date,
      overdue:
        a.due_date < today && a.status !== "completed" && a.status !== "verified"
          ? "Terlambat"
          : null,
      priority: a.priority,
      status: a.status,
      progress_pct: a.progress_pct,
      evidence_count: files.length,
      kpi_id: a.kpi_id,
      kpi_label: a.kpi_id ? (kpis.get(a.kpi_id) ?? null) : null,
      work_plan_id: a.work_plan_id,
      work_plan_label: a.work_plan_id ? (planNames.get(a.work_plan_id) ?? null) : null,
      expected_outcome: a.expected_outcome,
      escalated_to: a.escalated_to,
      escalation_notes: a.escalation_notes,
      verification_notes: a.verification_notes,
      verified_by_name: a.verified_by ? (people.get(a.verified_by) ?? "-") : null,
      verified_at: a.verified_at,
    };
  });

  return { rows, evidenceByActionId, lookups, workPlans };
}
