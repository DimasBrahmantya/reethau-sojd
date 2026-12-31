import { redirect } from "next/navigation";
import { CultureDetail } from "@/components/hc/governance/culture-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcHeadAccess, isHcValidatorAccess } from "@/lib/auth/roles";
import { getCultureDetail } from "@/lib/queries/hc-governance-docs";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function HcCultureDetailPage({ params }: PageProps) {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const { id } = await params;
  const data = await getCultureDetail(id);
  return (
    <CultureDetail
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
      canFinalize={isHcHeadAccess(user.role, user.hcRole)}
    />
  );
}
