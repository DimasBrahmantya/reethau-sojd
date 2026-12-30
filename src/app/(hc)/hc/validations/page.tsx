import { redirect } from "next/navigation";
import { HcValidationsWorkspace } from "@/components/hc/validations/hc-validations-workspace";
import { AuthError, requireHcValidator } from "@/lib/auth/guard";
import { getHcValidationsWorkspaceData } from "@/lib/queries/hc-activities";

interface HcValidationsPageProps {
  searchParams: Promise<{ yearId?: string }>;
}

export default async function HcValidationsPage({
  searchParams,
}: HcValidationsPageProps) {
  try {
    await requireHcValidator();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/hc");
  }

  const params = await searchParams;
  const yearId = typeof params.yearId === "string" ? params.yearId : null;
  const data = await getHcValidationsWorkspaceData(yearId);

  return <HcValidationsWorkspace data={data} />;
}