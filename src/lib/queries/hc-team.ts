import "server-only";

import { requireHcHead } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import type { HcRole, UserRole } from "@/types/database";

export interface HcTeamMemberItem {
  profileId: string;
  fullName: string;
  email: string;
  hcRole: HcRole;
  soJdRole: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface HcAvailableUserOption {
  profileId: string;
  fullName: string;
  email: string;
  soJdRole: UserRole;
}

export interface HcTeamWorkspaceData {
  members: HcTeamMemberItem[];
  availableUsers: HcAvailableUserOption[];
  activeHeadCount: number;
}

const HC_ROLE_WEIGHT: Record<HcRole, number> = {
  hc_head: 1,
  hc_supervisor: 2,
  hc_pic: 3,
};

export async function getHcTeamWorkspaceData(): Promise<HcTeamWorkspaceData> {
  await requireHcHead();

  const adminClient = createAdminClient();
  const [profilesRes, authRes, hcMembersRes] = await Promise.all([
    adminClient
      .from("profiles")
      .select("id, full_name, role, created_at")
      .order("full_name", { ascending: true }),
    adminClient.auth.admin.listUsers({ page: 1, perPage: 500 }),
    adminClient
      .from("hc_members")
      .select("profile_id, hc_role, is_active, created_at")
      .eq("is_active", true),
  ]);

  if (profilesRes.error) {
    throw new Error("Gagal memuat daftar profil pengguna.");
  }
  if (authRes.error) {
    throw new Error("Gagal memuat daftar akun autentikasi.");
  }

  const emailMap = new Map(
    authRes.data.users.map((u) => [u.id, u.email ?? "-"])
  );

  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [
      p.id,
      {
        fullName: p.full_name,
        role: p.role as UserRole,
        createdAt: p.created_at,
      },
    ])
  );

  const memberIds = new Set<string>();
  const members: HcTeamMemberItem[] = [];

  for (const row of hcMembersRes.data ?? []) {
    if (
      row.hc_role !== "hc_head" &&
      row.hc_role !== "hc_supervisor" &&
      row.hc_role !== "hc_pic"
    ) {
      continue;
    }
    const profile = profileMap.get(row.profile_id);
    if (!profile) continue;
    memberIds.add(row.profile_id);
    members.push({
      profileId: row.profile_id,
      fullName: profile.fullName,
      email: emailMap.get(row.profile_id) ?? "-",
      hcRole: row.hc_role,
      soJdRole: profile.role,
      isActive: Boolean(row.is_active),
      createdAt: row.created_at,
    });
  }

  members.sort((a, b) => {
    const diff = HC_ROLE_WEIGHT[a.hcRole] - HC_ROLE_WEIGHT[b.hcRole];
    if (diff !== 0) return diff;
    return a.fullName.localeCompare(b.fullName, "id-ID");
  });

  const availableUsers: HcAvailableUserOption[] = (profilesRes.data ?? [])
    .filter((p) => p.role !== "superadmin" && !memberIds.has(p.id))
    .map((p) => ({
      profileId: p.id,
      fullName: p.full_name,
      email: emailMap.get(p.id) ?? "-",
      soJdRole: p.role as UserRole,
    }));

  const activeHeadCount = members.filter((m) => m.hcRole === "hc_head").length;

  return {
    members,
    availableUsers,
    activeHeadCount,
  };
}
