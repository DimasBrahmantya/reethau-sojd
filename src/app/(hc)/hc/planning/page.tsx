import { redirect } from "next/navigation";
import { HcPlanningWorkspace } from "@/components/hc/planning/hc-planning-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcHeadAccess, isHcValidatorAccess } from "@/lib/auth/roles";
import { getHcPlanningWorkspaceData } from "@/lib/queries/hc-planning";

interface HcPlanningPageProps {
  searchParams: Promise<{ yearId?: string }>;
}

export default async function HcPlanningPage({
  searchParams,
}: HcPlanningPageProps) {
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
  const data = await getHcPlanningWorkspaceData(yearId);

  const isHead = isHcHeadAccess(user.role, user.hcRole);
  const isValidator = isHcValidatorAccess(user.role, user.hcRole);

  return (
    <HcPlanningWorkspace
      data={data}
      isHead={isHead}
      isValidator={isValidator}
    />
  );
}
