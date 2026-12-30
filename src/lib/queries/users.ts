import "server-only";

import { requireSuperadmin } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/types/database";

export interface ManagedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  createdAt: string;
  lastSignInAt: string | null;
}

export async function listUsersForAdmin(): Promise<ManagedUser[]> {
  await requireSuperadmin();

  const adminClient = createAdminClient();
  const [profilesRes, authRes] = await Promise.all([
    adminClient
      .from("profiles")
      .select("id, full_name, role, created_at")
      .order("created_at", { ascending: true }),
    adminClient.auth.admin.listUsers({ page: 1, perPage: 500 }),
  ]);

  if (profilesRes.error) {
    throw new Error("Gagal memuat daftar profil pengguna.");
  }
  if (authRes.error) {
    throw new Error("Gagal memuat daftar akun autentikasi.");
  }

  const authMap = new Map(
    authRes.data.users.map((u) => [
      u.id,
      {
        email: u.email ?? "-",
        lastSignInAt: u.last_sign_in_at ?? null,
      },
    ])
  );

  return (profilesRes.data ?? []).map((p) => {
    const authInfo = authMap.get(p.id);
    return {
      id: p.id,
      email: authInfo?.email ?? "-",
      fullName: p.full_name,
      role: p.role as UserRole,
      createdAt: p.created_at,
      lastSignInAt: authInfo?.lastSignInAt ?? null,
    };
  });
}
