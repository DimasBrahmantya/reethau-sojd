import { redirect } from "next/navigation";
import { HcTeamManager } from "@/components/hc/team/hc-team-manager";
import { AuthError, requireHcHead } from "@/lib/auth/guard";
import { isSuperadmin } from "@/lib/auth/roles";
import { getHcTeamWorkspaceData } from "@/lib/queries/hc-team";

export default async function HcTeamPage() {
  let user;
  try {
    user = await requireHcHead();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/hc");
  }

  const data = await getHcTeamWorkspaceData();

  return (
    <HcTeamManager
      data={data}
      currentUserId={user.id}
      canResetPassword={isSuperadmin(user.role)}
    />
  );
}
