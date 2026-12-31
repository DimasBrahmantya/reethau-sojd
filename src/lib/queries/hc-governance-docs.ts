import "server-only";

import { notFound } from "next/navigation";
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

// ----------------------------------------------------------------------------
// Documents
// ----------------------------------------------------------------------------

export interface DocumentListData {
  rows: GovernanceRow[];
  lookups: GovernanceLookups;
  categories: GovernanceOption[];
}

async function getCategories(): Promise<GovernanceOption[]> {
  const { data } = await createAdminClient()
    .from("hc_document_categories")
    .select("id, name")
    .eq("is_active", true)
    .order("name");
  return (data ?? []).map((c) => ({ value: c.id, label: c.name }));
}

export async function getDocumentListData(): Promise<DocumentListData> {
  await requireHcMember();
  const [lookups, categories] = await Promise.all([
    getGovernanceLookups(),
    getCategories(),
  ]);
  const depts = nameMap(lookups.departments);
  const people = nameMap(lookups.profiles);
  const cats = nameMap(categories);
  const kpis = nameMap(lookups.kpis);

  const { data, error } = await createAdminClient()
    .from("hc_documents")
    .select("*")
    .order("doc_code");
  if (error) throw new Error("Gagal memuat dokumen.");

  const rows: GovernanceRow[] = (data ?? []).map((d) => ({
    id: d.id,
    doc_code: d.doc_code,
    title: d.title,
    description: d.description,
    category_id: d.category_id,
    category_name: d.category_id ? (cats.get(d.category_id) ?? null) : null,
    department_id: d.department_id,
    department_name: depts.get(d.department_id) ?? "-",
    owner_profile_id: d.owner_profile_id,
    owner_name: people.get(d.owner_profile_id) ?? "-",
    kpi_id: d.kpi_id,
    kpi_label: d.kpi_id ? (kpis.get(d.kpi_id) ?? null) : null,
    current_version: d.current_version,
    status: d.status,
    effective_date: d.effective_date,
    expiry_date: d.expiry_date,
  }));
  return { rows, lookups, categories };
}

export interface DocumentDetailData {
  document: {
    id: string;
    docCode: string;
    title: string;
    description: string | null;
    status: string;
    currentVersion: string | null;
    departmentName: string;
    ownerName: string;
    categoryName: string | null;
    effectiveDate: string | null;
    expiryDate: string | null;
  };
  versions: GovernanceRow[];
  approvals: {
    id: string;
    versionNumber: string;
    approverName: string;
    decision: string;
    comment: string | null;
    decidedAt: string;
  }[];
}

export async function getDocumentDetail(id: string): Promise<DocumentDetailData> {
  await requireHcMember();
  const admin = createAdminClient();
  const lookups = await getGovernanceLookups();
  const depts = nameMap(lookups.departments);
  const people = nameMap(lookups.profiles);

  const { data: doc } = await admin
    .from("hc_documents")
    .select("*, hc_document_categories(name)")
    .eq("id", id)
    .maybeSingle();
  if (!doc) notFound();

  const { data: versions } = await admin
    .from("hc_document_versions")
    .select("*")
    .eq("document_id", id)
    .order("created_at", { ascending: false });

  const versionList = versions ?? [];
  const versionNumbers = new Map(versionList.map((v) => [v.id, v.version_number]));
  const { data: approvals } = versionList.length
    ? await admin
        .from("hc_document_approvals")
        .select("*")
        .in("document_version_id", versionList.map((v) => v.id))
        .order("decided_at", { ascending: false })
    : { data: [] };

  const category = doc.hc_document_categories as { name: string } | null;

  return {
    document: {
      id: doc.id,
      docCode: doc.doc_code,
      title: doc.title,
      description: doc.description,
      status: doc.status,
      currentVersion: doc.current_version,
      departmentName: depts.get(doc.department_id) ?? "-",
      ownerName: people.get(doc.owner_profile_id) ?? "-",
      categoryName: category?.name ?? null,
      effectiveDate: doc.effective_date,
      expiryDate: doc.expiry_date,
    },
    versions: versionList.map((v) => ({
      id: v.id,
      version_number: v.version_number,
      file_name: v.file_name,
      file_url: v.file_url,
      storage_path: v.storage_path ?? null,
      mime_type: v.mime_type ?? null,
      file_size: v.file_size == null ? null : Number(v.file_size),
      change_notes: v.change_notes,
      uploaded_by_name: v.uploaded_by ? (people.get(v.uploaded_by) ?? "-") : null,
      approved_at: v.approved_at,
      created_at: v.created_at,
    })),
    approvals: (approvals ?? []).map((a) => ({
      id: a.id,
      versionNumber: versionNumbers.get(a.document_version_id) ?? "-",
      approverName: people.get(a.approver_profile_id) ?? "-",
      decision: a.decision,
      comment: a.comment,
      decidedAt: a.decided_at,
    })),
  };
}

// ----------------------------------------------------------------------------
// Culture
// ----------------------------------------------------------------------------

export interface CultureListData {
  rows: GovernanceRow[];
  lookups: GovernanceLookups;
}

export async function getCultureListData(): Promise<CultureListData> {
  await requireHcMember();
  const lookups = await getGovernanceLookups();
  const depts = nameMap(lookups.departments);
  const people = nameMap(lookups.profiles);

  const { data, error } = await createAdminClient()
    .from("hc_culture_sessions")
    .select("*")
    .order("session_date", { ascending: false });
  if (error) throw new Error("Gagal memuat sesi budaya.");

  const rows: GovernanceRow[] = (data ?? []).map((s) => ({
    id: s.id,
    title: s.title,
    session_date: s.session_date,
    department_id: s.department_id,
    department_name: s.department_id ? (depts.get(s.department_id) ?? null) : null,
    organizer_profile_id: s.organizer_profile_id,
    organizer_name: s.organizer_profile_id ? (people.get(s.organizer_profile_id) ?? null) : null,
    category: s.category,
    location: s.location,
    month_period: s.month_period,
    status: s.status,
    culture_value: s.culture_value,
    theme_value: s.theme_value,
    behavior_focus: s.behavior_focus,
    objective: s.objective,
    participant_group: s.participant_group,
    attendance: s.attendance,
    summary: s.summary,
    good_points: s.good_points,
    improvement_areas: s.improvement_areas,
    next_session_topic: s.next_session_topic,
  }));
  return { rows, lookups };
}

export interface CultureDetailData {
  session: GovernanceRow;
  mediaFiles: GovernanceAttachment[];
  cases: GovernanceRow[];
  commitments: GovernanceRow[];
  actionItems: GovernanceOption[];
  cultureValues: string[];
  lookups: GovernanceLookups;
}

export async function getCultureDetail(id: string): Promise<CultureDetailData> {
  await requireHcMember();
  const admin = createAdminClient();
  const lookups = await getGovernanceLookups();
  const people = nameMap(lookups.profiles);
  const depts = nameMap(lookups.departments);

  const [sessionRes, casesRes, commitRes, actionsRes, settingRes] = await Promise.all([
    admin.from("hc_culture_sessions").select("*").eq("id", id).maybeSingle(),
    admin.from("hc_culture_cases").select("*").eq("session_id", id).order("sort_order").order("created_at"),
    admin.from("hc_culture_commitments").select("*").eq("session_id", id).order("created_at"),
    admin.from("hc_action_items").select("id, tracker_id, title").order("created_at", { ascending: false }).limit(200),
    admin.from("hc_governance_settings").select("value").eq("key", "culture_values").maybeSingle(),
  ]);
  if (!sessionRes.data) notFound();
  const s = sessionRes.data;

  const rawCultureValues = String(
    settingRes.data?.value ??
      "Integrity, Ownership, Collaboration, Excellence, Customer Focus"
  );
  const cultureValues = rawCultureValues
    .split(",")
    .map((v: string) => v.trim())
    .filter(Boolean);

  const actionItems: GovernanceOption[] = (actionsRes.data ?? []).map((a) => ({
    value: a.id,
    label: a.tracker_id ? `${a.tracker_id} — ${a.title}` : a.title,
  }));
  const actionMap = nameMap(actionItems);
  const mediaFiles: GovernanceAttachment[] = Array.isArray(s.media_files)
    ? (s.media_files as GovernanceAttachment[])
    : [];

  return {
    lookups,
    mediaFiles,
    actionItems,
    cultureValues,
    session: {
      id: s.id,
      title: s.title,
      session_date: s.session_date,
      month_period: s.month_period,
      department_id: s.department_id,
      department_name: s.department_id ? (depts.get(s.department_id) ?? null) : null,
      organizer_profile_id: s.organizer_profile_id,
      organizer_name: s.organizer_profile_id ? (people.get(s.organizer_profile_id) ?? null) : null,
      category: s.category,
      location: s.location,
      status: s.status,
      culture_value: s.culture_value,
      theme_value: s.theme_value,
      behavior_focus: s.behavior_focus,
      objective: s.objective,
      participant_group: s.participant_group,
      attendance: s.attendance,
      summary: s.summary,
      good_points: s.good_points,
      improvement_areas: s.improvement_areas,
      next_session_topic: s.next_session_topic,
    },
    cases: (casesRes.data ?? []).map((c) => ({
      id: c.id,
      situation: c.situation,
      expected_behavior: c.expected_behavior,
      observed_behavior: c.observed_behavior,
      impact: c.impact,
      key_learning: c.key_learning,
      reflection_questions: c.reflection_questions,
      agreement: c.agreement,
      facilitator_notes: c.facilitator_notes,
    })),
    commitments: (commitRes.data ?? []).map((c) => ({
      id: c.id,
      action_text: c.action_text,
      culture_value: c.culture_value,
      pic_profile_id: c.pic_profile_id,
      pic_name: c.pic_profile_id ? (people.get(c.pic_profile_id) ?? null) : null,
      department_id: c.department_id,
      department_name: c.department_id ? (depts.get(c.department_id) ?? null) : null,
      target_application: c.target_application,
      evidence_indicator: c.evidence_indicator,
      review_date: c.review_date,
      status: c.status,
      notes: c.notes,
      linked_action_id: c.linked_action_id,
      linked_action_label: c.linked_action_id
        ? (actionMap.get(c.linked_action_id) ?? null)
        : null,
    })),
  };
}
