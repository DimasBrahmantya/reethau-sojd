import "server-only";

import {
  loadHcBaseContext,
  type HcMemberOption,
} from "@/lib/queries/hc-planning";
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

interface RawActivityWithExecution extends HcActivityRow {
  hc_activity_updates?: HcActivityUpdateRow[];
  hc_activity_evidences?: HcActivityEvidenceRow[];
}

interface RawProgramWithExecution extends HcProgramRow {
  hc_program_kpis?: HcProgramKpiRow[];
  hc_activities?: RawActivityWithExecution[];
}

async function loadYearExecutionRaw(
  selectedYearId: string | null | undefined,
  includeKpis: boolean
) {
  const { planningYears, activeYear, hcMembers, profileNameMap } =
    await loadHcBaseContext(selectedYearId);

  if (!activeYear) {
    return {
      planningYears,
      activeYear: null,
      hcMembers,
      rawWorkstreams: [] as HcWorkstreamRow[],
      rawPrograms: [] as RawProgramWithExecution[],
      profileNameMap,
    };
  }

  const supabase = await createClient();
  const programSelect = includeKpis
    ? "*, hc_program_kpis(*), hc_activities(*, hc_activity_updates(*), hc_activity_evidences(*))"
    : "*, hc_activities(*, hc_activity_updates(*), hc_activity_evidences(*))";

  const [workstreamsRes, programsRes] = await Promise.all([
    supabase
      .from("hc_workstreams")
      .select("id, code, name, sort_order, created_at")
      .eq("planning_year_id", activeYear.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("hc_programs")
      .select(programSelect)
      .eq("planning_year_id", activeYear.id)
      .order("created_at", { ascending: true }),
  ]);

  return {
    planningYears,
    activeYear,
    hcMembers,
    rawWorkstreams: (workstreamsRes.data ?? []) as HcWorkstreamRow[],
    rawPrograms: (programsRes.data ??
      []) as unknown as RawProgramWithExecution[],
    profileNameMap,
  };
}

/**
 * Loads all activities, progress update histories, and evidence metadata for `/hc/activities` in 2 DB roundtrips.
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
    profileNameMap,
  } = await loadYearExecutionRaw(selectedYearId, false);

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

  const activities: HcActivityExecutionItem[] = [];

  for (const prog of rawPrograms) {
    const ws = workstreamMap.get(prog.workstream_id);
    for (const rawAct of prog.hc_activities ?? []) {
      const { hc_activity_updates, hc_activity_evidences, ...act } = rawAct;

      const evidencesByUpdate = new Map<string, HcEvidenceItem[]>();
      const actEvidences: HcEvidenceItem[] = (hc_activity_evidences ?? [])
        .map((ev) => ({
          ...ev,
          file_size: toNumber(ev.file_size),
          uploaderName: profileNameMap.get(ev.uploaded_by) ?? "Anggota HC",
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      for (const ev of actEvidences) {
        if (ev.activity_update_id) {
          const list = evidencesByUpdate.get(ev.activity_update_id) ?? [];
          list.push(ev);
          evidencesByUpdate.set(ev.activity_update_id, list);
        }
      }

      const actUpdates: HcActivityUpdateItem[] = (hc_activity_updates ?? [])
        .map((upd) => ({
          ...upd,
          reported_progress_pct: toNumber(upd.reported_progress_pct),
          reported_budget_actual: toNumber(upd.reported_budget_actual),
          submittedByName: profileNameMap.get(upd.submitted_by) ?? "Anggota HC",
          validatedByName: upd.validated_by
            ? (profileNameMap.get(upd.validated_by) ?? "Validator HC")
            : null,
          evidences: evidencesByUpdate.get(upd.id) ?? [],
        }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));

      activities.push({
        ...act,
        weight: toNumber(act.weight, 1),
        budget_plan: toNumber(act.budget_plan),
        budget_actual: toNumber(act.budget_actual),
        progress_pct: toNumber(act.progress_pct),
        programTitle: prog.title ?? "Program HC",
        programCode: prog.code ?? null,
        programApprovalStatus: (prog.approval_status ??
          "draft") as HcProgramApprovalStatus,
        programProgressPct: toNumber(prog.progress_pct),
        workstreamId: prog.workstream_id,
        workstreamName: ws?.name ?? "Workstream",
        workstreamCode: ws?.code ?? null,
        picName: act.pic_profile_id
          ? (profileNameMap.get(act.pic_profile_id) ?? null)
          : null,
        supervisorName: act.supervisor_profile_id
          ? (profileNameMap.get(act.supervisor_profile_id) ?? null)
          : null,
        updates: actUpdates,
        evidences: actEvidences,
      });
    }
  }

  activities.sort((a, b) => {
    const dd = a.due_date.localeCompare(b.due_date);
    if (dd !== 0) return dd;
    return a.created_at.localeCompare(b.created_at);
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
 * Loads the pending validation queue and validation history for `/hc/validations` in 2 DB roundtrips.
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
    profileNameMap,
  } = await loadYearExecutionRaw(selectedYearId, true);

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

  const pendingUpdates: HcValidationQueueItem[] = [];
  const processedUpdates: HcValidationQueueItem[] = [];

  for (const prog of rawPrograms) {
    const ws = workstreamMap.get(prog.workstream_id);
    const programKpis: HcProgramKpiRow[] = (prog.hc_program_kpis ?? [])
      .map((rawKpi) => ({
        ...rawKpi,
        target_value: toNumber(rawKpi.target_value),
        actual_value: toNumber(rawKpi.actual_value),
        achievement_pct: toNumber(rawKpi.achievement_pct),
      }))
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    const programSummary = {
      id: prog.id,
      code: prog.code,
      title: prog.title,
      progress_pct: toNumber(prog.progress_pct),
      budget_plan_total: toNumber(prog.budget_plan_total),
      budget_actual_total: toNumber(prog.budget_actual_total),
      workstreamId: prog.workstream_id,
      workstreamName: ws?.name ?? "Workstream",
      workstreamCode: ws?.code ?? null,
    };

    for (const rawAct of prog.hc_activities ?? []) {
      const evidencesByUpdate = new Map<string, HcEvidenceItem[]>();
      for (const ev of rawAct.hc_activity_evidences ?? []) {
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

      const activitySummary = {
        id: rawAct.id,
        title: rawAct.title,
        description: rawAct.description,
        start_date: rawAct.start_date,
        due_date: rawAct.due_date,
        weight: toNumber(rawAct.weight, 1),
        budget_plan: toNumber(rawAct.budget_plan),
        budget_actual: toNumber(rawAct.budget_actual),
        progress_pct: toNumber(rawAct.progress_pct),
        status: rawAct.status,
        pic_profile_id: rawAct.pic_profile_id,
        picName: rawAct.pic_profile_id
          ? (profileNameMap.get(rawAct.pic_profile_id) ?? null)
          : null,
      };

      for (const rawUpd of rawAct.hc_activity_updates ?? []) {
        const item: HcValidationQueueItem = {
          update: {
            ...rawUpd,
            reported_progress_pct: toNumber(rawUpd.reported_progress_pct),
            reported_budget_actual: toNumber(rawUpd.reported_budget_actual),
          },
          submittedByName:
            profileNameMap.get(rawUpd.submitted_by) ?? "Anggota HC",
          validatedByName: rawUpd.validated_by
            ? (profileNameMap.get(rawUpd.validated_by) ?? "Validator HC")
            : null,
          evidences: (evidencesByUpdate.get(rawUpd.id) ?? []).sort((a, b) =>
            b.created_at.localeCompare(a.created_at)
          ),
          activity: activitySummary,
          program: programSummary,
          programKpis,
        };

        if (rawUpd.validation_status === "pending") {
          pendingUpdates.push(item);
        } else {
          processedUpdates.push(item);
        }
      }
    }
  }

  // Pending queue: oldest submission first (FIFO) so nothing gets starved
  pendingUpdates.sort(
    (a, b) =>
      new Date(a.update.created_at).getTime() -
      new Date(b.update.created_at).getTime()
  );

  // Processed history: newest first
  processedUpdates.sort(
    (a, b) =>
      new Date(b.update.created_at).getTime() -
      new Date(a.update.created_at).getTime()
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
