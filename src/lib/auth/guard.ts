import "server-only";

import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import {
  canApproveSoJd,
  hasHcAccess,
  isAdminRole,
  isHcHeadAccess,
  isHcValidatorAccess,
  isSuperadmin,
} from "@/lib/auth/roles";
import type { AuthenticatedUser } from "@/types/domain";
import type { HcRole, UserRole } from "@/types/database";

export class AuthError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 401) {
    super(message);
    this.name = "AuthError";
    this.statusCode = statusCode;
  }
}

/**
 * Verifies the active Supabase session (locally via JWKS when asymmetric JWTs are
 * enabled, falling back to Auth API otherwise) and loads the user's profile, role,
 * and optional HC module membership in parallel.
 * Deduplicated per server request via React.cache() so layout + page don't double-query.
 * Throws AuthError(401) if unauthenticated or profile is missing.
 */
export const requireSession = cache(async (): Promise<AuthenticatedUser> => {
  const supabase = await createClient();
  const { data: claimsData, error: authError } =
    await supabase.auth.getClaims();

  const claims = claimsData?.claims;
  const userId = typeof claims?.sub === "string" ? claims.sub : null;

  if (authError || !userId) {
    throw new AuthError("Sesi tidak valid. Silakan masuk kembali.", 401);
  }

  const [profileRes, hcMemberRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, role")
      .eq("id", userId)
      .single(),
    supabase
      .from("hc_members")
      .select("hc_role, is_active")
      .eq("profile_id", userId)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (profileRes.error || !profileRes.data) {
    throw new AuthError("Profil pengguna tidak ditemukan.", 403);
  }

  const rawHcRole = hcMemberRes.data?.hc_role;
  const hcRole: HcRole | null =
    rawHcRole === "hc_head" ||
    rawHcRole === "hc_supervisor" ||
    rawHcRole === "hc_pic"
      ? rawHcRole
      : null;

  return {
    id: profileRes.data.id,
    email: typeof claims?.email === "string" ? claims.email : "",
    fullName: profileRes.data.full_name,
    role: profileRes.data.role as UserRole,
    hcRole,
  };
});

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

/**
 * Verifies that the authenticated user has access to the HC Planning module
 * (Superadmin or active member of `hc_members`).
 * Deduplicated per request via React.cache().
 */
export const requireHcMember = cache(async (): Promise<AuthenticatedUser> => {
  const user = await requireSession();
  if (!hasHcAccess(user.role, user.hcRole)) {
    throw new AuthError(
      "Akses ditolak. Modul HC Planning hanya dapat diakses oleh tim internal HC atau Superadmin.",
      403
    );
  }
  return user;
});

/**
 * Verifies that the authenticated user can validate HC activity progress updates
 * (Superadmin, `hc_head`, or `hc_supervisor`).
 * Deduplicated per request via React.cache().
 */
export const requireHcValidator = cache(async (): Promise<AuthenticatedUser> => {
  const user = await requireSession();
  if (!isHcValidatorAccess(user.role, user.hcRole)) {
    throw new AuthError(
      "Akses ditolak. Hanya HC Head, HC Supervisor, atau Superadmin yang diizinkan.",
      403
    );
  }
  return user;
});

/**
 * Verifies that the authenticated user has HC Head authority
 * (Superadmin or `hc_head`).
 * Deduplicated per request via React.cache().
 */
export const requireHcHead = cache(async (): Promise<AuthenticatedUser> => {
  const user = await requireSession();
  if (!isHcHeadAccess(user.role, user.hcRole)) {
    throw new AuthError(
      "Akses ditolak. Hanya HC Head atau Superadmin yang diizinkan.",
      403
    );
  }
  return user;
});
