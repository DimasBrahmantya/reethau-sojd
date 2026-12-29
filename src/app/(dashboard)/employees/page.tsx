import { redirect } from "next/navigation";
import { EmployeesManager } from "@/components/employees/employees-manager";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { getEmployeesPageData } from "@/lib/queries/employees";

export default async function EmployeesPage() {
  try {
    await requireAdmin();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const data = await getEmployeesPageData();
  return <EmployeesManager data={data} />;
}
