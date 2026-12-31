import "server-only";

import { requireHcHead } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import type { GovernanceRow } from "@/components/hc/governance/types";

export interface HcGovernanceConfigData {
  kpiUnits: GovernanceRow[];
  documentCategories: GovernanceRow[];
}

export async function getHcGovernanceConfigData(): Promise<HcGovernanceConfigData> {
  await requireHcHead();
  const admin = createAdminClient();

  const [unitsRes, catsRes] = await Promise.all([
    admin.from("hc_kpi_units").select("*").order("name"),
    admin.from("hc_document_categories").select("*").order("name"),
  ]);

  if (unitsRes.error || catsRes.error) {
    throw new Error("Gagal memuat master konfigurasi governance.");
  }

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
  };
}
