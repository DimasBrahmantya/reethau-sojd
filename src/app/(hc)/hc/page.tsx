import { redirect } from "next/navigation";
import { HcDashboardView } from "@/components/hc/dashboard/hc-dashboard-view";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import {
  getEffectiveHcRole,
  getHcRoleBadgeClass,
  getHcRoleLabel,
  isHcValidatorAccess,
  isSuperadmin,
} from "@/lib/auth/roles";
import { getHcGovernanceOverview } from "@/lib/queries/hc-governance-overview";
import { getHcDashboardData } from "@/lib/queries/hc-reviews";

interface HcDashboardPageProps {
  searchParams: Promise<{ yearId?: string }>;
}

export default async function HcDashboardPage({
  searchParams,
}: HcDashboardPageProps) {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const params = await searchParams;
  const yearId = typeof params.yearId === "string" ? params.yearId : null;
  const [data, governanceOverview] = await Promise.all([
    getHcDashboardData(yearId),
    getHcGovernanceOverview(),
  ]);

  const effectiveHcRole = getEffectiveHcRole(user.role, user.hcRole);
  const roleBadgeLabel = isSuperadmin(user.role)
    ? "Superadmin · HC Head"
    : getHcRoleLabel(effectiveHcRole);

  return (
    <HcDashboardView
      data={data}
      governanceOverview={governanceOverview}
      roleBadgeLabel={roleBadgeLabel}
      roleBadgeClass={getHcRoleBadgeClass(effectiveHcRole)}
      isValidator={isHcValidatorAccess(user.role, user.hcRole)}
      showUserLink={isSuperadmin(user.role)}
    />
  );
}