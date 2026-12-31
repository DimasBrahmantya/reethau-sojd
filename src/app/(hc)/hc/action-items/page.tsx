import { redirect } from "next/navigation";
import { ActionItemWorkspace } from "@/components/hc/governance/work-workspaces";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcHeadAccess, isHcValidatorAccess } from "@/lib/auth/roles";
import { getActionItemData } from "@/lib/queries/hc-governance-work";

export default async function HcActionItemsPage() {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const data = await getActionItemData();
  return (
    <ActionItemWorkspace
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
      canVerify={isHcHeadAccess(user.role, user.hcRole)}
    />
  );
}
