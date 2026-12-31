import { redirect } from "next/navigation";
import { HcSettingsManager } from "@/components/hc/settings/hc-settings-manager";
import { AuthError, requireHcHead } from "@/lib/auth/guard";
import { getHcGovernanceConfigData } from "@/lib/queries/hc-governance-config";
import { getHcSettingsData } from "@/lib/queries/hc-planning";

interface HcSettingsPageProps {
  searchParams: Promise<{ yearId?: string }>;
}

export default async function HcSettingsPage({
  searchParams,
}: HcSettingsPageProps) {
  try {
    await requireHcHead();
  } catch (err) {
    if (err instanceof AuthError && err.statusCode === 401) {
      redirect("/login");
    }
    redirect("/hc");
  }

  const params = await searchParams;
  const yearId = typeof params.yearId === "string" ? params.yearId : null;
  const [data, configData] = await Promise.all([
    getHcSettingsData(yearId),
    getHcGovernanceConfigData(),
  ]);

  return <HcSettingsManager data={data} configData={configData} />;
}
