import "server-only";

import { requireHcMember } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getGovernanceLookups,
  nameMap,
  type GovernanceLookups,
} from "@/lib/hc/governance/lookups";
import type {
  GovernanceOption,
  GovernanceRow,
} from "@/components/hc/governance/types";

export interface KpiWorkspaceData {
  rows: GovernanceRow[];
  lookups: GovernanceLookups;
  units: GovernanceOption[];
}

export async function getKpiWorkspaceData(): Promise<KpiWorkspaceData> {
  await requireHcMember();
  const admin = createAdminClient();
  const [lookups, kpiRes, unitRes] = await Promise.all([
    getGovernanceLookups(),
    admin.from("hc_kpis").select("*").order("code"),
    admin
      .from("hc_kpi_units")
      .select("name, symbol")
      .eq("is_active", true)
      .order("name"),
  ]);
  if (kpiRes.error) throw new Error("Gagal memuat data KPI.");
  const depts = nameMap(lookups.departments);
  const people = nameMap(lookups.profiles);
  const data = kpiRes.data ?? [];

  const unitMap = new Map<string, GovernanceOption>();
  for (const u of unitRes.data ?? []) {
    const val = (u.symbol?.trim() || u.name.trim());
    const label = u.symbol?.trim() ? `${u.name} (${u.symbol.trim()})` : u.name;
    if (!unitMap.has(val)) unitMap.set(val, { value: val, label });
  }
  for (const k of data) {
    if (k.unit && !unitMap.has(k.unit)) {
      unitMap.set(k.unit, { value: k.unit, label: k.unit });
    }
  }
  const units = [...unitMap.values()];

  const rows: GovernanceRow[] = data.map((k) => ({
    id: k.id,
    code: k.code,
    name: k.name,
    department_id: k.department_id,
    department_name: depts.get(k.department_id) ?? "-",
    owner_profile_id: k.owner_profile_id,
    owner_name: k.owner_profile_id ? (people.get(k.owner_profile_id) ?? "-") : null,
    unit: k.unit,
    period: k.period,
    direction: k.direction,
    target_value: k.target_value == null ? null : Number(k.target_value),
    actual_value: k.actual_value == null ? null : Number(k.actual_value),
    achievement_pct: k.achievement_pct == null ? null : Number(k.achievement_pct),
    status: k.status,
    weight_pct: k.weight_pct == null ? null : Number(k.weight_pct),
    on_track_threshold: Number(k.on_track_threshold),
    at_risk_threshold: Number(k.at_risk_threshold),
    data_frequency: k.data_frequency,
    formula_notes: k.formula_notes,
    critical_rule: k.critical_rule,
    notes: k.notes,
  }));

  return { rows, lookups, units };
}

export interface KpiMonitoringData {
  rows: GovernanceRow[];
  exceptions: GovernanceRow[];
  documents: GovernanceOption[];
  lookups: GovernanceLookups;
  monthPeriod: string;
}

export async function getKpiMonitoringData(
  monthPeriod: string
): Promise<KpiMonitoringData> {
  await requireHcMember();
  const lookups = await getGovernanceLookups();
  const depts = nameMap(lookups.departments);
  const people = nameMap(lookups.profiles);
  const admin = createAdminClient();

  const [kpiRes, entryRes, excRes, docRes] = await Promise.all([
    admin.from("hc_kpis").select("id, code, name, department_id, unit"),
    admin.from("hc_kpi_monitoring").select("*").eq("month_period", monthPeriod),
    admin
      .from("hc_kpi_exceptions")
      .select("*")
      .eq("month_period", monthPeriod)
      .order("created_at", { ascending: false }),
    admin.from("hc_documents").select("id, doc_code, title").order("doc_code"),
  ]);
  if (kpiRes.error || entryRes.error) {
    throw new Error("Gagal memuat monitoring KPI.");
  }

  const kpis = new Map((kpiRes.data ?? []).map((k) => [k.id, k]));
  const documents: GovernanceOption[] = (docRes.data ?? []).map((d) => ({
    value: d.id,
    label: `${d.doc_code} - ${d.title}`,
  }));
  const docMap = nameMap(documents);

  const rows: GovernanceRow[] = (entryRes.data ?? [])
    .map((e) => {
      const k = kpis.get(e.kpi_id);
      return {
        id: e.id,
        kpi_id: e.kpi_id,
        kpi_label: k ? `${k.code} - ${k.name}` : "-",
        department_name: k ? (depts.get(k.department_id) ?? "-") : "-",
        unit: k?.unit ?? null,
        month_period: e.month_period,
        target_value: Number(e.target_value),
        actual_value: e.actual_value == null ? null : Number(e.actual_value),
        gap_value: e.gap_value == null ? null : Number(e.gap_value),
        achievement_pct: e.achievement_pct == null ? null : Number(e.achievement_pct),
        data_status: e.data_status,
        status: e.status,
        trend: e.trend,
        review_date: e.review_date,
        root_cause: e.root_cause,
        risk: e.risk,
        impact: e.impact,
        next_action: e.next_action,
        notes: e.notes,
      };
    })
    .sort((a, b) => String(a.kpi_label).localeCompare(String(b.kpi_label)));

  const exceptions: GovernanceRow[] = (excRes.data ?? []).map((ex) => {
    const k = kpis.get(ex.kpi_id);
    const relDepts = Array.isArray(ex.related_department_ids)
      ? (ex.related_department_ids as string[])
      : [];
    const reqParts = Array.isArray(ex.required_participant_ids)
      ? (ex.required_participant_ids as string[])
      : [];
    return {
      id: ex.id,
      kpi_id: ex.kpi_id,
      kpi_label: k ? `${k.code} - ${k.name}` : "-",
      department_id: ex.department_id,
      department_name: depts.get(ex.department_id) ?? "-",
      related_department_ids: relDepts,
      required_participant_ids: reqParts,
      month_period: ex.month_period,
      facts: ex.facts,
      impact_urgency: ex.impact_urgency,
      status_snapshot: ex.status_snapshot,
      attempted_solution: ex.attempted_solution,
      proposed_support: ex.proposed_support,
      decision_requested: ex.decision_requested,
      proposer_name: ex.proposer_profile_id
        ? (people.get(ex.proposer_profile_id) ?? "-")
        : "-",
      priority: ex.priority,
      status: ex.status,
      evidence_url: ex.evidence_url,
      document_id: ex.document_id,
      document_label: ex.document_id ? (docMap.get(ex.document_id) ?? null) : null,
    };
  });

  return { rows, exceptions, documents, lookups, monthPeriod };
}
