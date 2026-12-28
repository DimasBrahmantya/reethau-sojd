import { redirect } from "next/navigation";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { listDepartmentsWithMeta } from "@/lib/queries/departments";
import { DepartmentsManager } from "@/components/departments/departments-manager";

export default async function DepartmentsPage() {
  try {
    await requireAdmin();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const departments = await listDepartmentsWithMeta();

  return <DepartmentsManager departments={departments} />;
}
