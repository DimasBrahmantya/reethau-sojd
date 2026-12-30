import "server-only";

import { createClient } from "@/lib/supabase/server";
import { canApproveSoJd, isAdminRole, isSuperadmin } from "@/lib/auth/roles";
import type { AuthenticatedUser } from "@/types/domain";
import type { UserRole } from "@/types/database";

export class AuthError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 401) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

/**
 * Verifies the active Supabase session and loads the user's profile and role.
 * Throws AuthError(401) if unauthenticated or profile is missing.
 */
export async function requireSession(): Promise<AuthenticatedUser> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new AuthError("Sesi tidak valid. Silakan masuk kembali.", 401);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    throw new AuthError("Profil pengguna tidak ditemukan.", 403);
  }

  return {
    id: profile.id,
    email: user.email ?? "",
    fullName: profile.full_name,
    role: profile.role as UserRole,
  };
}

/**
 * Verifies that the authenticated user has an admin-level role ('superadmin' or 'admin_od').
 * Throws AuthError(403) if not authorized.
 */
export async function requireAdmin(): Promise<AuthenticatedUser> {
  const user = await requireSession();
  if (!isAdminRole(user.role)) {
    throw new AuthError(
      "Akses ditolak. Hanya Superadmin atau Admin OD yang diizinkan.",
      403
    );
  }
  return user;
}

/**
 * Verifies that the authenticated user has the 'superadmin' role.
 * Throws AuthError(403) if not superadmin.
 */
export async function requireSuperadmin(): Promise<AuthenticatedUser> {
  const user = await requireSession();
  if (!isSuperadmin(user.role)) {
    throw new AuthError("Akses ditolak. Hanya Superadmin yang diizinkan.", 403);
  }
  return user;
}

/**
 * Verifies that the authenticated user can approve SO/JD change requests
 * ('superadmin', 'admin_od', or 'leader_approval').
 * Throws AuthError(403) if not authorized.
 */
export async function requireApprover(): Promise<AuthenticatedUser> {
  const user = await requireSession();
  if (!canApproveSoJd(user.role)) {
    throw new AuthError(
      "Akses ditolak. Hanya Leader Approval, Admin OD, atau Superadmin yang dapat memproses persetujuan.",
      403
    );
  }
  return user;
}
