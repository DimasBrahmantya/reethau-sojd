import { redirect } from "next/navigation";
import { WorkPlanDocumentWorkspace } from "@/components/hc/governance/work-plan-document-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcHeadAccess, isHcValidatorAccess } from "@/lib/auth/roles";
import { getWorkPlanData } from "@/lib/queries/hc-governance-work";

export default async function HcWorkPlansPage() {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const data = await getWorkPlanData();
  return (
    <WorkPlanDocumentWorkspace
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
      canFinalize={isHcHeadAccess(user.role, user.hcRole)}
    />
  );
}
