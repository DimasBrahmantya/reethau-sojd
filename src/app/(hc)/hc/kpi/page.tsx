import { redirect } from "next/navigation";
import { KpiWorkspace } from "@/components/hc/governance/kpi-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcValidatorAccess } from "@/lib/auth/roles";
import { getKpiWorkspaceData } from "@/lib/queries/hc-governance-kpi";

export default async function HcKpiPage() {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const data = await getKpiWorkspaceData();
  return (
    <KpiWorkspace
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
    />
  );
}
