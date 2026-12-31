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

export interface MeetingListData {
  rows: GovernanceRow[];
  lookups: GovernanceLookups;
}

export async function getMeetingListData(): Promise<MeetingListData> {
  await requireHcMember();
  const lookups = await getGovernanceLookups();
  const depts = nameMap(lookups.departments);
  const people = nameMap(lookups.profiles);

  const { data, error } = await createAdminClient()
    .from("hc_meetings")
    .select("*")
    .order("meeting_date", { ascending: false });
  if (error) throw new Error("Gagal memuat data rapat.");

  const rows: GovernanceRow[] = (data ?? []).map((m) => ({
    id: m.id,
    title: m.title,
    meeting_type: m.meeting_type,
    month_period: m.month_period,
    meeting_date: m.meeting_date,
    start_time: m.start_time,
    end_time: m.end_time,
    location: m.location,
    department_id: m.department_id,
    department_name: m.department_id ? (depts.get(m.department_id) ?? "-") : "Lintas Departemen",
    organizer_profile_id: m.organizer_profile_id,
    organizer_name: m.organizer_profile_id ? (people.get(m.organizer_profile_id) ?? "-") : null,
    leader_profile_id: m.leader_profile_id,
    leader_name: m.leader_profile_id ? (people.get(m.leader_profile_id) ?? "-") : null,
    notetaker_profile_id: m.notetaker_profile_id,
    notetaker_name: m.notetaker_profile_id ? (people.get(m.notetaker_profile_id) ?? "-") : null,
    participant_ids: Array.isArray(m.participant_ids)
      ? (m.participant_ids as string[])
      : [],
    objective: m.objective,
    summary: m.summary,
    agenda: m.agenda,
    minutes: m.minutes,
    decisions: m.decisions,
    minutes_status: m.minutes_status,
    next_review_date: m.next_review_date,
    escalation_issues: m.escalation_issues,
    escalation_recipient: m.escalation_recipient,
    leader_notes: m.leader_notes,
  }));

  return { rows, lookups };
}

export interface MeetingDetailData {
  meeting: GovernanceRow;
  mediaFiles: GovernanceAttachment[];
  exceptionReviews: GovernanceRow[];
  linkedActions: GovernanceRow[];
  exceptionOptions: GovernanceOption[];
  lookups: GovernanceLookups;
}

export async function getMeetingDetailData(
  id: string
): Promise<MeetingDetailData> {
  await requireHcMember();
  const admin = createAdminClient();
  const lookups = await getGovernanceLookups();
  const depts = nameMap(lookups.departments);
  const people = nameMap(lookups.profiles);

  const [meetingRes, reviewsRes, actionsRes, exceptionsRes] = await Promise.all([
    admin.from("hc_meetings").select("*").eq("id", id).maybeSingle(),
    admin
      .from("hc_meeting_exception_reviews")
      .select("*, hc_kpi_exceptions(id, facts, impact_urgency, month_period, department_id, hc_kpis(code, name))")
      .eq("meeting_id", id)
      .order("created_at"),
    admin
      .from("hc_action_items")
      .select("*")
      .eq("source_meeting_id", id)
      .order("due_date"),
    admin
      .from("hc_kpi_exceptions")
      .select("id, month_period, facts, hc_kpis(code, name)")
      .order("month_period", { ascending: false })
      .limit(200),
  ]);

  if (!meetingRes.data) notFound();
  const m = meetingRes.data;

  const exceptionOptions: GovernanceOption[] = (exceptionsRes.data ?? []).map((ex) => {
    const rawKpi = ex.hc_kpis as unknown;
    const kpi = (Array.isArray(rawKpi) ? rawKpi[0] : rawKpi) as {
      code: string;
      name: string;
    } | null;
    const label = `${ex.month_period} · ${kpi ? `${kpi.code} - ${kpi.name}` : "KPI"}: ${String(ex.facts).slice(0, 60)}`;
    return { value: ex.id, label };
  });

  const exceptionReviews: GovernanceRow[] = (reviewsRes.data ?? []).map((r) => {
    const rawExc = r.hc_kpi_exceptions as unknown;
    const exc = (Array.isArray(rawExc) ? rawExc[0] : rawExc) as {
      id: string;
      facts: string;
      impact_urgency: string | null;
      month_period: string;
      department_id: string;
      hc_kpis: { code: string; name: string } | { code: string; name: string }[] | null;
    } | null;
    const kpiObj = exc?.hc_kpis
      ? Array.isArray(exc.hc_kpis)
        ? exc.hc_kpis[0]
        : exc.hc_kpis
      : null;
    return {
      id: r.id,
      meeting_id: r.meeting_id,
      exception_id: r.exception_id,
      kpi_label: kpiObj ? `${kpiObj.code} - ${kpiObj.name}` : "-",
      department_name: exc ? (depts.get(exc.department_id) ?? "-") : "-",
      facts: exc?.facts ?? "-",
      discussion_notes: r.discussion_notes,
      options: r.options,
      decision: r.decision,
      decided_by_profile_id: r.decided_by_profile_id,
      decided_by_name: r.decided_by_profile_id
        ? (people.get(r.decided_by_profile_id) ?? "-")
        : null,
      primary_pic_profile_id: r.primary_pic_profile_id,
      primary_pic_name: r.primary_pic_profile_id
        ? (people.get(r.primary_pic_profile_id) ?? "-")
        : null,
      due_date: r.due_date,
      linked_action_id: r.linked_action_id,
    };
  });

  const linkedActions: GovernanceRow[] = (actionsRes.data ?? []).map((a) => ({
    id: a.id,
    tracker_id: a.tracker_id ?? "-",
    title: a.title,
    department_name: depts.get(a.department_id) ?? "-",
    assignee_name: people.get(a.assignee_profile_id) ?? "-",
    due_date: a.due_date,
    progress_pct: a.progress_pct,
    status: a.status,
  }));

  const participantIds: string[] = Array.isArray(m.participant_ids)
    ? (m.participant_ids as string[])
    : [];
  const participantNames = participantIds
    .map((pid) => people.get(pid))
    .filter(Boolean)
    .join(", ");
  const mediaFiles: GovernanceAttachment[] = Array.isArray(m.media_files)
    ? (m.media_files as GovernanceAttachment[])
    : [];

  return {
    lookups,
    mediaFiles,
    exceptionOptions,
    exceptionReviews,
    linkedActions,
    meeting: {
      id: m.id,
      title: m.title,
      meeting_type: m.meeting_type,
      month_period: m.month_period,
      meeting_date: m.meeting_date,
      start_time: m.start_time,
      end_time: m.end_time,
      location: m.location,
      department_id: m.department_id,
      department_name: m.department_id ? (depts.get(m.department_id) ?? "-") : "Lintas Departemen",
      organizer_profile_id: m.organizer_profile_id,
      organizer_name: m.organizer_profile_id ? (people.get(m.organizer_profile_id) ?? "-") : null,
      leader_profile_id: m.leader_profile_id,
      leader_name: m.leader_profile_id ? (people.get(m.leader_profile_id) ?? "-") : null,
      notetaker_profile_id: m.notetaker_profile_id,
      notetaker_name: m.notetaker_profile_id ? (people.get(m.notetaker_profile_id) ?? "-") : null,
      participant_ids: participantIds,
      participant_names: participantNames || "-",
      objective: m.objective,
      summary: m.summary,
      agenda: m.agenda,
      minutes: m.minutes,
      decisions: m.decisions,
      minutes_status: m.minutes_status,
      next_review_date: m.next_review_date,
      escalation_issues: m.escalation_issues,
      escalation_recipient: m.escalation_recipient,
      leader_notes: m.leader_notes,
    },
  };
}
