import type { HcRole, UserRole } from "@/types/database";

export const USER_ROLES = [
  "superadmin",
  "admin_od",
  "leader_approval",
  "user",
] as const satisfies readonly UserRole[];

export const HC_ROLES = [
  "hc_head",
  "hc_supervisor",
  "hc_pic",
] as const satisfies readonly HcRole[];

export const HC_ROLE_LABELS: Record<HcRole, string> = {
  hc_head: "HC Head",
  hc_supervisor: "HC Supervisor",
  hc_pic: "HC PIC",
};

export const HC_ROLE_DESCRIPTIONS: Record<HcRole, string> = {
  hc_head: "Akses penuh HC Planning, approval, lock plan, dan eskalasi",
  hc_supervisor: "Susun draft program, validasi progres PIC, kelola recovery action",
  hc_pic: "Update progres aktivitas, input realisasi biaya, dan upload bukti",
};

export const HC_ROLE_BADGE_CLASSES: Record<HcRole, string> = {
  hc_head: "bg-brand-dark text-white",
  hc_supervisor: "bg-brand-soft text-brand-text",
  hc_pic: "bg-sky-50 text-sky-800 border border-sky-200",
};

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

export function getEffectiveHcRole(
  role: UserRole | string | null | undefined,
  hcRole: HcRole | string | null | undefined
): HcRole | null {
  if (isSuperadmin(role)) {
    return "hc_head";
  }
  if (hcRole === "hc_head" || hcRole === "hc_supervisor" || hcRole === "hc_pic") {
    return hcRole;
  }
  return null;
}

export function hasHcAccess(
  role: UserRole | string | null | undefined,
  hcRole: HcRole | string | null | undefined
): boolean {
  return getEffectiveHcRole(role, hcRole) !== null;
}

export function isHcHeadAccess(
  role: UserRole | string | null | undefined,
  hcRole: HcRole | string | null | undefined
): boolean {
  return getEffectiveHcRole(role, hcRole) === "hc_head";
}

export function isHcValidatorAccess(
  role: UserRole | string | null | undefined,
  hcRole: HcRole | string | null | undefined
): boolean {
  const effective = getEffectiveHcRole(role, hcRole);
  return effective === "hc_head" || effective === "hc_supervisor";
}

export function getHcRoleLabel(hcRole: HcRole | string | null | undefined): string {
  if (hcRole && hcRole in HC_ROLE_LABELS) {
    return HC_ROLE_LABELS[hcRole as HcRole];
  }
  return "Non-HC";
}

export function getHcRoleBadgeClass(hcRole: HcRole | string | null | undefined): string {
  if (hcRole && hcRole in HC_ROLE_BADGE_CLASSES) {
    return HC_ROLE_BADGE_CLASSES[hcRole as HcRole];
  }
  return "bg-secondary text-muted-foreground";
}

/**
 * Default landing path after login:
 * - Superadmin: `/` (has access to both SO & JD and HC Planning in sidebar)
 * - Non-superadmin with HC role: `/hc` (direct to HC Planning module)
 * - Other roles (Admin OD, Leader Approval, User): `/` (direct to SO & JD module)
 */
export function getDefaultHomePath(
  role: UserRole | string | null | undefined,
  hcRole: HcRole | string | null | undefined
): string {
  if (!isSuperadmin(role) && hasHcAccess(role, hcRole)) {
    return "/hc";
  }
  return "/";
}
