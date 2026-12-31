import { redirect } from "next/navigation";
import { WorkPlanWorkspace } from "@/components/hc/governance/work-workspaces";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcValidatorAccess } from "@/lib/auth/roles";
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
    <WorkPlanWorkspace
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
    />
  );
}
