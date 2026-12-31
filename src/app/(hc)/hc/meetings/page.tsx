import { redirect } from "next/navigation";
import { MeetingsWorkspace } from "@/components/hc/governance/meetings-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcValidatorAccess } from "@/lib/auth/roles";
import { getMeetingListData } from "@/lib/queries/hc-governance-meetings";

export default async function HcMeetingsPage() {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const data = await getMeetingListData();
  return (
    <MeetingsWorkspace
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
    />
  );
}
