import { redirect } from "next/navigation";
import { AuthError, requireSession } from "@/lib/auth/guard";
import { getJobDescriptionsPageData } from "@/lib/queries/job-descriptions";
import { JobDescriptionsManager } from "@/components/job-descriptions/job-descriptions-manager";

export default async function JobDescriptionsPage() {
  let user;
  try {
    user = await requireSession();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const bundles = await getJobDescriptionsPageData(user.role);

  return (
    <JobDescriptionsManager
      bundles={bundles}
      isAdmin={user.role === "admin"}
    />
  );
}
