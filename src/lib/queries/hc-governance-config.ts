import "server-only";

import { requireHcHead } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import type { GovernanceRow } from "@/components/hc/governance/types";

export interface HcGovernanceConfigData {
  kpiUnits: GovernanceRow[];
  documentCategories: GovernanceRow[];
  settings: {
    cultureValues: string;
    cultureSessionWeek: string;
    kpiReviewWeek: string;
  };
}

export async function getHcGovernanceConfigData(): Promise<HcGovernanceConfigData> {
  await requireHcHead();
  const admin = createAdminClient();

  const [unitsRes, catsRes, settingsRes] = await Promise.all([
    admin.from("hc_kpi_units").select("*").order("name"),
    admin.from("hc_document_categories").select("*").order("name"),
    admin.from("hc_governance_settings").select("key, value"),
  ]);

  if (unitsRes.error || catsRes.error) {
    throw new Error("Gagal memuat master konfigurasi governance.");
  }

  const settingMap = new Map(
    (settingsRes.data ?? []).map((s) => [s.key, s.value])
  );

  return {
    kpiUnits: (unitsRes.data ?? []).map((u) => ({
      id: u.id,
      name: u.name,
      symbol: u.symbol,
      description: u.description,
      status: u.is_active ? "active" : "inactive",
    })),
    documentCategories: (catsRes.data ?? []).map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      status: c.is_active ? "active" : "inactive",
    })),
    settings: {
      cultureValues:
        settingMap.get("culture_values") ??
        "Integrity, Ownership, Collaboration, Excellence, Customer Focus",
      cultureSessionWeek: settingMap.get("culture_session_week") ?? "3",
      kpiReviewWeek: settingMap.get("kpi_review_week") ?? "4",
    },
  };
}
