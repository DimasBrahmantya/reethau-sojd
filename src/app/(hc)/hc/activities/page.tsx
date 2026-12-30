import { redirect } from "next/navigation";
import { HcActivitiesWorkspace } from "@/components/hc/activities/hc-activities-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { getEffectiveHcRole, isHcValidatorAccess } from "@/lib/auth/roles";
import { getHcActivitiesWorkspaceData } from "@/lib/queries/hc-activities";

interface HcActivitiesPageProps {
  searchParams: Promise<{ yearId?: string }>;
}

export default async function HcActivitiesPage({
  searchParams,
}: HcActivitiesPageProps) {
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
  const data = await getHcActivitiesWorkspaceData(yearId);

  const effectiveRole = getEffectiveHcRole(user.role, user.hcRole);
  const isValidator = isHcValidatorAccess(user.role, user.hcRole);

  return (
    <HcActivitiesWorkspace
      data={data}
      currentUserId={user.id}
      currentUserName={user.fullName}
      defaultTab={effectiveRole === "hc_pic" ? "mine" : "all"}
      isValidator={isValidator}
    />
  );
}