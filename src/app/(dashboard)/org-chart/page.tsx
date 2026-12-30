import { redirect } from "next/navigation";
import { AuthError, requireSession } from "@/lib/auth/guard";
import { isAdminRole } from "@/lib/auth/roles";
import { getOrgChartPageData } from "@/lib/queries/org-chart";
import { OrgChartViewer } from "@/components/org-chart/org-chart-viewer";

export default async function OrgChartPage() {
  let user;
  try {
    user = await requireSession();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const data = await getOrgChartPageData(user.role);

  return (
    <OrgChartViewer
      departments={data.departments}
      positions={data.positions}
      isAdmin={isAdminRole(user.role)}
    />
  );
}
