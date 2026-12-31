import { redirect } from "next/navigation";
import { CultureWorkspace } from "@/components/hc/governance/culture-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcValidatorAccess } from "@/lib/auth/roles";
import { getCultureListData } from "@/lib/queries/hc-governance-docs";

export default async function HcCulturePage() {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const data = await getCultureListData();
  return (
    <CultureWorkspace
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
    />
  );
}
