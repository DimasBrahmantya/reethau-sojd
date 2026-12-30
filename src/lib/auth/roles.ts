import type { UserRole } from "@/types/database";

export const USER_ROLES = [
  "superadmin",
  "admin_od",
  "leader_approval",
  "user",
] as const satisfies readonly UserRole[];

export const ROLE_LABELS: Record<UserRole, string> = {
  superadmin: "Superadmin",
  admin_od: "Admin OD",
  leader_approval: "Leader Approval",
  user: "User",
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  superadmin: "Akses penuh sistem termasuk manajemen user & role",
  admin_od: "Kelola master data SO, JD, karyawan, dan export",
  leader_approval: "Approval pengajuan SO/JD, lihat & export",
  user: "Lihat & export SO/JD aktif serta dapat mengajukan perubahan",
};

export const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  superadmin:
    "bg-brand-dark text-white",
  admin_od:
    "bg-brand-soft text-brand-text",
  leader_approval:
    "bg-warning-soft text-warning-foreground",
  user:
    "bg-secondary text-secondary-foreground",
};

export function isSuperadmin(role: UserRole | string | null | undefined): boolean {
  return role === "superadmin";
}

/**
 * Roles that can manage SO/JD master data (departments, positions, employees, JDs, branding).
 */
export function isAdminRole(role: UserRole | string | null | undefined): boolean {
  return role === "superadmin" || role === "admin_od";
}

/**
 * Roles that can manage user accounts and role assignments.
 */
export function canManageUsers(role: UserRole | string | null | undefined): boolean {
  return role === "superadmin";
}

/**
 * Roles that can approve SO/JD submissions.
 */
export function canApproveSoJd(role: UserRole | string | null | undefined): boolean {
  return (
    role === "superadmin" ||
    role === "admin_od" ||
    role === "leader_approval"
  );
}

/**
 * Roles that can submit SO/JD change requests.
 */
export function canSubmitSoJd(role: UserRole | string | null | undefined): boolean {
  return (
    role === "user" ||
    role === "leader_approval" ||
    role === "admin_od" ||
    role === "superadmin"
  );
}

export function getRoleLabel(role: UserRole | string | null | undefined): string {
  if (role && role in ROLE_LABELS) {
    return ROLE_LABELS[role as UserRole];
  }
  return "User";
}

export function getRoleBadgeClass(role: UserRole | string | null | undefined): string {
  if (role && role in ROLE_BADGE_CLASSES) {
    return ROLE_BADGE_CLASSES[role as UserRole];
  }
  return ROLE_BADGE_CLASSES.user;
}
