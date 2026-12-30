import "server-only";

import { listActiveHcMembers, type HcMemberOption } from "@/lib/queries/hc-planning";
import { createClient } from "@/lib/supabase/server";
import type {
  HcActivityEvidenceRow,
  HcActivityRow,
  HcActivityUpdateRow,
  HcPlanningYearRow,
  HcProgramApprovalStatus,
  HcProgramKpiRow,
  HcProgramRow,
  HcWorkstreamRow,
} from "@/types/database";

export interface HcEvidenceItem extends HcActivityEvidenceRow {
  uploaderName: string;
}

export interface HcActivityUpdateItem extends HcActivityUpdateRow {
  submittedByName: string;
  validatedByName: string | null;
  evidences: HcEvidenceItem[];
}

export interface HcActivityExecutionItem extends HcActivityRow {
  programTitle: string;
  programCode: string | null;
  programApprovalStatus: HcProgramApprovalStatus;
  programProgressPct: number;
  workstreamId: string;
  workstreamName: string;
  workstreamCode: string | null;
  picName: string | null;
  supervisorName: string | null;
  updates: HcActivityUpdateItem[];
  evidences: HcEvidenceItem[];
}

export interface HcActivitiesWorkspaceData {
  planningYears: HcPlanningYearRow[];
  activeYear: HcPlanningYearRow | null;
  workstreams: Array<{ id: string; code: string | null; name: string }>;
  programs: Array<{
    id: string;
    workstreamId: string;
    code: string | null;
    title: string;
    approvalStatus: HcProgramApprovalStatus;
  }>;
  hcMembers: HcMemberOption[];
  activities: HcActivityExecutionItem[];
}

export interface HcValidationQueueItem {
  update: HcActivityUpdateRow;
  submittedByName: string;
  validatedByName: string | null;
  evidences: HcEvidenceItem[];
  activity: {
    id: string;
    title: string;
    description: string | null;
    start_date: string;
    due_date: string;
    weight: number;
    budget_plan: number;
    budget_actual: number;
    progress_pct: number;
    status: HcActivityRow["status"];
    pic_profile_id: string | null;
    picName: string | null;
  };
  program: {
    id: string;
    code: string | null;
    title: string;
    progress_pct: number;
    budget_plan_total: number;
    budget_actual_total: number;
    workstreamId: string;
    workstreamName: string;
    workstreamCode: string | null;
  };
  programKpis: HcProgramKpiRow[];
}

export interface HcValidationsWorkspaceData {
  planningYears: HcPlanningYearRow[];
  activeYear: HcPlanningYearRow | null;
  workstreams: Array<{ id: string; code: string | null; name: string }>;
  programs: Array<{
    id: string;
    workstreamId: string;
    code: string | null;
    title: string;
  }>;
  hcMembers: HcMemberOption[];
  pendingUpdates: HcValidationQueueItem[];
  processedUpdates: HcValidationQueueItem[];
}

function toNumber(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function normalizePlanningYear(row: HcPlanningYearRow): HcPlanningYearRow {
  return {
    ...row,
    year: toNumber(row.year),
    on_track_min_pct: toNumber(row.on_track_min_pct, 100),
    at_risk_min_pct: toNumber(row.at_risk_min_pct, 70),
  };
}

async function loadYearExecutionRaw(selectedYearId?: string | null) {
  const supabase = await createClient();

  const [yearsRes, hcMembers] = await Promise.all([
    supabase
      .from("hc_planning_years")
      .select("*")
      .order("year", { ascending: false }),
    listActiveHcMembers(),
  ]);

  const planningYears = ((yearsRes.data ?? []) as HcPlanningYearRow[]).map(
    normalizePlanningYear
  );

  const activeYear =
    (selectedYearId
      ? planningYears.find((y) => y.id === selectedYearId)
      : null) ??
    planningYears[0] ??
    null;

  if (!activeYear) {
    return {
      planningYears,
      activeYear: null,
      hcMembers,
      rawWorkstreams: [] as HcWorkstreamRow[],
      rawPrograms: [] as HcProgramRow[],
      rawActivities: [] as HcActivityRow[],
      rawUpdates: [] as HcActivityUpdateRow[],
      rawEvidences: [] as HcActivityEvidenceRow[],
      profileNameMap: new Map<string, string>(),
    };
  }

  const [workstreamsRes, programsRes] = await Promise.all([
    supabase
      .from("hc_workstreams")
      .select("*")
      .eq("planning_year_id", activeYear.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("hc_programs")
      .select("*")
      .eq("planning_year_id", activeYear.id)
      .order("created_at", { ascending: true }),
  ]);

  const rawWorkstreams = (workstreamsRes.data ?? []) as HcWorkstreamRow[];
  const rawPrograms = (programsRes.data ?? []) as HcProgramRow[];
  const programIds = rawPrograms.map((p) => p.id);

  const activitiesRes =
    programIds.length > 0
      ? await supabase
          .from("hc_activities")
          .select("*")
          .in("program_id", programIds)
          .order("due_date", { ascending: true })
          .order("created_at", { ascending: true })
      : { data: [] };

  const rawActivities = (activitiesRes.data ?? []) as HcActivityRow[];
  const activityIds = rawActivities.map((a) => a.id);

  const [updatesRes, evidencesRes] =
    activityIds.length > 0
      ? await Promise.all([
          supabase
            .from("hc_activity_updates")
            .select("*")
            .in("activity_id", activityIds)
            .order("created_at", { ascending: false }),
          supabase
            .from("hc_activity_evidences")
            .select("*")
            .in("activity_id", activityIds)
            .order("created_at", { ascending: false }),
        ])
      : [{ data: [] }, { data: [] }];

  const rawUpdates = (updatesRes.data ?? []) as HcActivityUpdateRow[];
  const rawEvidences = (evidencesRes.data ?? []) as HcActivityEvidenceRow[];

  const profileIdSet = new Set<string>();
  for (const m of hcMembers) profileIdSet.add(m.profileId);
  for (const a of rawActivities) {
    if (a.pic_profile_id) profileIdSet.add(a.pic_profile_id);
    if (a.supervisor_profile_id) profileIdSet.add(a.supervisor_profile_id);
    if (a.validated_by) profileIdSet.add(a.validated_by);
  }
  for (const u of rawUpdates) {
    if (u.submitted_by) profileIdSet.add(u.submitted_by);
    if (u.validated_by) profileIdSet.add(u.validated_by);
  }
  for (const e of rawEvidences) {
    if (e.uploaded_by) profileIdSet.add(e.uploaded_by);
  }

  const profileIds = Array.from(profileIdSet);
  const profilesRes =
    profileIds.length > 0
      ? await supabase
          .from("profiles")
          .select("id, full_name")
          .in("id", profileIds)
      : { data: [] };

  const profileNameMap = new Map<string, string>();
  for (const p of profilesRes.data ?? []) {
    profileNameMap.set(p.id, p.full_name);
  }

  return {
    planningYears,
    activeYear,
    hcMembers,
    rawWorkstreams,
    rawPrograms,
    rawActivities,
    rawUpdates,
    rawEvidences,
    profileNameMap,
  };
}

/**
 * Loads all activities, progress update histories, and evidence metadata for `/hc/activities`.
 */
export async function getHcActivitiesWorkspaceData(
  selectedYearId?: string | null
): Promise<HcActivitiesWorkspaceData> {
  const {
    planningYears,
    activeYear,
    hcMembers,
    rawWorkstreams,
    rawPrograms,
    rawActivities,
    rawUpdates,
    rawEvidences,
    profileNameMap,
  } = await loadYearExecutionRaw(selectedYearId);

  if (!activeYear) {
    return {
      planningYears,
      activeYear: null,
      workstreams: [],
      programs: [],
      hcMembers,
      activities: [],
    };
  }

  const workstreamMap = new Map<string, HcWorkstreamRow>();
  for (const ws of rawWorkstreams) workstreamMap.set(ws.id, ws);

  const programMap = new Map<string, HcProgramRow>();
  for (const p of rawPrograms) programMap.set(p.id, p);

  const evidencesByUpdate = new Map<string, HcEvidenceItem[]>();
  const evidencesByActivity = new Map<string, HcEvidenceItem[]>();

  for (const ev of rawEvidences) {
    const item: HcEvidenceItem = {
      ...ev,
      file_size: toNumber(ev.file_size),
      uploaderName: profileNameMap.get(ev.uploaded_by) ?? "Anggota HC",
    };
    const actList = evidencesByActivity.get(ev.activity_id) ?? [];
    actList.push(item);
    evidencesByActivity.set(ev.activity_id, actList);

    if (ev.activity_update_id) {
      const updList = evidencesByUpdate.get(ev.activity_update_id) ?? [];
      updList.push(item);
      evidencesByUpdate.set(ev.activity_update_id, updList);
    }
  }

  const updatesByActivity = new Map<string, HcActivityUpdateItem[]>();
  for (const upd of rawUpdates) {
    const item: HcActivityUpdateItem = {
      ...upd,
      reported_progress_pct: toNumber(upd.reported_progress_pct),
      reported_budget_actual: toNumber(upd.reported_budget_actual),
      submittedByName: profileNameMap.get(upd.submitted_by) ?? "Anggota HC",
      validatedByName: upd.validated_by
        ? (profileNameMap.get(upd.validated_by) ?? "Validator HC")
        : null,
      evidences: evidencesByUpdate.get(upd.id) ?? [],
    };
    const list = updatesByActivity.get(upd.activity_id) ?? [];
    list.push(item);
    updatesByActivity.set(upd.activity_id, list);
  }

  const activities: HcActivityExecutionItem[] = rawActivities.map((act) => {
    const prog = programMap.get(act.program_id);
    const ws = prog ? workstreamMap.get(prog.workstream_id) : null;
    return {
      ...act,
      weight: toNumber(act.weight, 1),
      budget_plan: toNumber(act.budget_plan),
      budget_actual: toNumber(act.budget_actual),
      progress_pct: toNumber(act.progress_pct),
      programTitle: prog?.title ?? "Program HC",
      programCode: prog?.code ?? null,
      programApprovalStatus: (prog?.approval_status ??
        "draft") as HcProgramApprovalStatus,
      programProgressPct: toNumber(prog?.progress_pct),
      workstreamId: prog?.workstream_id ?? "",
      workstreamName: ws?.name ?? "Workstream",
      workstreamCode: ws?.code ?? null,
      picName: act.pic_profile_id
        ? (profileNameMap.get(act.pic_profile_id) ?? null)
        : null,
      supervisorName: act.supervisor_profile_id
        ? (profileNameMap.get(act.supervisor_profile_id) ?? null)
        : null,
      updates: updatesByActivity.get(act.id) ?? [],
      evidences: evidencesByActivity.get(act.id) ?? [],
    };
  });

  return {
    planningYears,
    activeYear,
    workstreams: rawWorkstreams.map((ws) => ({
      id: ws.id,
      code: ws.code,
      name: ws.name,
    })),
    programs: rawPrograms.map((p) => ({
      id: p.id,
      workstreamId: p.workstream_id,
      code: p.code,
      title: p.title,
      approvalStatus: p.approval_status as HcProgramApprovalStatus,
    })),
    hcMembers,
    activities,
  };
}

/**
 * Loads the pending validation queue and validation history for `/hc/validations`.
 */
export async function getHcValidationsWorkspaceData(
  selectedYearId?: string | null
): Promise<HcValidationsWorkspaceData> {
  const {
    planningYears,
    activeYear,
    hcMembers,
    rawWorkstreams,
    rawPrograms,
    rawActivities,
    rawUpdates,
    rawEvidences,
    profileNameMap,
  } = await loadYearExecutionRaw(selectedYearId);

  if (!activeYear) {
    return {
      planningYears,
      activeYear: null,
      workstreams: [],
      programs: [],
      hcMembers,
      pendingUpdates: [],
      processedUpdates: [],
    };
  }

  const workstreamMap = new Map<string, HcWorkstreamRow>();
  for (const ws of rawWorkstreams) workstreamMap.set(ws.id, ws);

  const programMap = new Map<string, HcProgramRow>();
  for (const p of rawPrograms) programMap.set(p.id, p);

  const activityMap = new Map<string, HcActivityRow>();
  for (const a of rawActivities) activityMap.set(a.id, a);

  const programIds = rawPrograms.map((p) => p.id);
  const supabase = await createClient();
  const kpisRes =
    programIds.length > 0
      ? await supabase
          .from("hc_program_kpis")
          .select("*")
          .in("program_id", programIds)
          .order("created_at", { ascending: true })
      : { data: [] };

  const kpisByProgram = new Map<string, HcProgramKpiRow[]>();
  for (const rawKpi of (kpisRes.data ?? []) as HcProgramKpiRow[]) {
    const list = kpisByProgram.get(rawKpi.program_id) ?? [];
    list.push({
      ...rawKpi,
      target_value: toNumber(rawKpi.target_value),
      actual_value: toNumber(rawKpi.actual_value),
      achievement_pct: toNumber(rawKpi.achievement_pct),
    });
    kpisByProgram.set(rawKpi.program_id, list);
  }

  const evidencesByUpdate = new Map<string, HcEvidenceItem[]>();
  for (const ev of rawEvidences) {
    if (!ev.activity_update_id) continue;
    const item: HcEvidenceItem = {
      ...ev,
      file_size: toNumber(ev.file_size),
      uploaderName: profileNameMap.get(ev.uploaded_by) ?? "Anggota HC",
    };
    const list = evidencesByUpdate.get(ev.activity_update_id) ?? [];
    list.push(item);
    evidencesByUpdate.set(ev.activity_update_id, list);
  }

  const pendingUpdates: HcValidationQueueItem[] = [];
  const processedUpdates: HcValidationQueueItem[] = [];

  for (const rawUpd of rawUpdates) {
    const act = activityMap.get(rawUpd.activity_id);
    if (!act) continue;
    const prog = programMap.get(act.program_id);
    if (!prog) continue;
    const ws = workstreamMap.get(prog.workstream_id);

    const item: HcValidationQueueItem = {
      update: {
        ...rawUpd,
        reported_progress_pct: toNumber(rawUpd.reported_progress_pct),
        reported_budget_actual: toNumber(rawUpd.reported_budget_actual),
      },
      submittedByName: profileNameMap.get(rawUpd.submitted_by) ?? "Anggota HC",
      validatedByName: rawUpd.validated_by
        ? (profileNameMap.get(rawUpd.validated_by) ?? "Validator HC")
        : null,
      evidences: evidencesByUpdate.get(rawUpd.id) ?? [],
      activity: {
        id: act.id,
        title: act.title,
        description: act.description,
        start_date: act.start_date,
        due_date: act.due_date,
        weight: toNumber(act.weight, 1),
        budget_plan: toNumber(act.budget_plan),
        budget_actual: toNumber(act.budget_actual),
        progress_pct: toNumber(act.progress_pct),
        status: act.status,
        pic_profile_id: act.pic_profile_id,
        picName: act.pic_profile_id
          ? (profileNameMap.get(act.pic_profile_id) ?? null)
          : null,
      },
      program: {
        id: prog.id,
        code: prog.code,
        title: prog.title,
        progress_pct: toNumber(prog.progress_pct),
        budget_plan_total: toNumber(prog.budget_plan_total),
        budget_actual_total: toNumber(prog.budget_actual_total),
        workstreamId: prog.workstream_id,
        workstreamName: ws?.name ?? "Workstream",
        workstreamCode: ws?.code ?? null,
      },
      programKpis: kpisByProgram.get(prog.id) ?? [],
    };

    if (rawUpd.validation_status === "pending") {
      pendingUpdates.push(item);
    } else {
      processedUpdates.push(item);
    }
  }

  // Pending queue: oldest submission first (FIFO) so nothing gets starved
  pendingUpdates.sort(
    (a, b) =>
      new Date(a.update.created_at).getTime() -
      new Date(b.update.created_at).getTime()
  );

  return {
    planningYears,
    activeYear,
    workstreams: rawWorkstreams.map((ws) => ({
      id: ws.id,
      code: ws.code,
      name: ws.name,
    })),
    programs: rawPrograms.map((p) => ({
      id: p.id,
      workstreamId: p.workstream_id,
      code: p.code,
      title: p.title,
    })),
    hcMembers,
    pendingUpdates,
    processedUpdates,
  };
}