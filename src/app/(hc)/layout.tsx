import { redirect } from "next/navigation";
import { AuthError, requireHcMember } from "@/lib/auth/guard";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function HcModuleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  let user;
  try {
    user = await requireHcMember();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  return (
    <DashboardShell user={user} activeModule="hc-planning">
      {children}
    </DashboardShell>
  );
}
