import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { ChangeRequestStatus, ChangeRequestType } from "@/types/database";

export interface ChangeRequestItem {
  id: string;
  requestType: ChangeRequestType;
  title: string;
  departmentId: string | null;
  departmentName: string | null;
  positionId: string | null;
  positionName: string | null;
  description: string;
  reason: string | null;
  status: ChangeRequestStatus;
  submittedBy: string;
  submittedByName: string;
  submittedAt: string;
  reviewedBy: string | null;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalPageData {
  requests: ChangeRequestItem[];
  departments: Array<{ id: string; name: string }>;
  positions: Array<{ id: string; name: string; departmentId: string }>;
}

export async function getApprovalPageData(): Promise<ApprovalPageData> {
  const supabase = await createClient();

  const [requestsRes, departmentsRes, positionsRes, profilesRes] =
    await Promise.all([
      supabase
        .from("change_requests")
        .select(
          "id, request_type, title, department_id, position_id, description, reason, status, submitted_by, submitted_at, reviewed_by, reviewed_at, review_note, created_at, updated_at"
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("departments")
        .select("id, name")
        .order("name", { ascending: true }),
      supabase
        .from("positions")
        .select("id, name, department_id")
        .order("name", { ascending: true }),
      supabase.from("profiles").select("id, full_name"),
    ]);

  const departments = (departmentsRes.data ?? []).map((d) => ({
    id: d.id,
    name: d.name,
  }));

  const positions = (positionsRes.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    departmentId: p.department_id,
  }));

  const deptById = new Map(departments.map((d) => [d.id, d.name]));
  const posById = new Map(positions.map((p) => [p.id, p.name]));
  const profileById = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p.full_name])
  );

  const requests: ChangeRequestItem[] = (requestsRes.data ?? []).map((row) => ({
    id: row.id,
    requestType: row.request_type as ChangeRequestType,
    title: row.title,
    departmentId: row.department_id,
    departmentName: row.department_id
      ? (deptById.get(row.department_id) ?? null)
      : null,
    positionId: row.position_id,
    positionName: row.position_id ? (posById.get(row.position_id) ?? null) : null,
    description: row.description,
    reason: row.reason,
    status: row.status as ChangeRequestStatus,
    submittedBy: row.submitted_by,
    submittedByName: profileById.get(row.submitted_by) ?? "Pengguna",
    submittedAt: row.submitted_at,
    reviewedBy: row.reviewed_by,
    reviewedByName: row.reviewed_by
      ? (profileById.get(row.reviewed_by) ?? "Approver")
      : null,
    reviewedAt: row.reviewed_at,
    reviewNote: row.review_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return {
    requests,
    departments,
    positions,
  };
}
