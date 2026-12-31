import { redirect } from "next/navigation";
import { KpiMonitoringWorkspace } from "@/components/hc/governance/kpi-monitoring-workspace";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { isHcValidatorAccess } from "@/lib/auth/roles";
import { currentMonthPeriod } from "@/lib/hc/governance/lookups";
import { getKpiMonitoringData } from "@/lib/queries/hc-governance-kpi";

interface PageProps {
  searchParams: Promise<{ month?: string }>;
}

export default async function HcKpiMonitoringPage({ searchParams }: PageProps) {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) redirect("/login");
    redirect("/");
  }

  const { month } = await searchParams;
  const monthPeriod =
    month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : currentMonthPeriod();

  const data = await getKpiMonitoringData(monthPeriod);
  return (
    <KpiMonitoringWorkspace
      data={data}
      canWrite={isHcValidatorAccess(user.role, user.hcRole)}
    />
  );
}
