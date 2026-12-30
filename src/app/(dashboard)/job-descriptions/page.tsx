import { redirect } from "next/navigation";
import { AuthError, requireSession } from "@/lib/auth/guard";
import { isAdminRole } from "@/lib/auth/roles";
import { getJobDescriptionsPageData } from "@/lib/queries/job-descriptions";
import { JobDescriptionsManager } from "@/components/job-descriptions/job-descriptions-manager";

export default async function JobDescriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ positionId?: string }>;
}) {
  let user;
  try {
    user = await requireSession();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const [{ positionId }, bundles] = await Promise.all([
    searchParams,
    getJobDescriptionsPageData(user.role),
  ]);

  return (
    <JobDescriptionsManager
      bundles={bundles}
      isAdmin={isAdminRole(user.role)}
      initialPositionId={positionId}
    />
  );
}
