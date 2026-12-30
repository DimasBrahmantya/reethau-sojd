import { redirect } from "next/navigation";
import { HcMonthlyPlanningWorkspace } from "@/components/hc/monthly-planning/hc-monthly-planning-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcHeadAccess, isHcValidatorAccess } from "@/lib/auth/roles";
import { getHcMonthlyPlanningWorkspaceData } from "@/lib/queries/hc-monthly-planning";

interface HcMonthlyPlanningPageProps {
  searchParams: Promise<{ yearId?: string; month?: string }>;
}

export default async function HcMonthlyPlanningPage({
  searchParams,
}: HcMonthlyPlanningPageProps) {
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
  const parsedMonth =
    typeof params.month === "string" ? Number.parseInt(params.month, 10) : null;
  const month =
    parsedMonth && Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
      ? parsedMonth
      : null;

  const data = await getHcMonthlyPlanningWorkspaceData(yearId, month);
  const isValidator = isHcValidatorAccess(user.role, user.hcRole);
  const isHead = isHcHeadAccess(user.role, user.hcRole);

  return (
    <HcMonthlyPlanningWorkspace
      key={`${data.activeYear?.id ?? "none"}-${data.selectedMonth}-${data.activePlan?.updated_at ?? "empty"}`}
      data={data}
      isValidator={isValidator}
      isHead={isHead}
    />
  );
}
