import { redirect } from "next/navigation";
import { AuthError, requireAdmin } from "@/lib/auth/guard";
import { getPositionsPageData } from "@/lib/queries/positions";
import { PositionsManager } from "@/components/positions/positions-manager";

export default async function PositionsPage() {
  try {
    await requireAdmin();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/");
  }

  const data = await getPositionsPageData();

  return (
    <PositionsManager
      departments={data.departments}
      positions={data.positions}
    />
  );
}
