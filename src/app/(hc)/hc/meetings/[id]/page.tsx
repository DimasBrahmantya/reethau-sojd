import { redirect } from "next/navigation";
import { MeetingDetailWorkspace } from "@/components/hc/governance/meetings-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcValidatorAccess } from "@/lib/auth/roles";
import { getMeetingDetailData } from "@/lib/queries/hc-governance-meetings";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function HcMeetingDetailPage({ params }: PageProps) {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const { id } = await params;
  const data = await getMeetingDetailData(id);
  return (
    <MeetingDetailWorkspace
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
    />
  );
}
