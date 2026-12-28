import { redirect } from "next/navigation";
import { AuthError, requireSession } from "@/lib/auth/guard";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user;
  try {
    user = await requireSession();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    throw err;
  }

  return <DashboardShell user={user}>{children}</DashboardShell>;
}
