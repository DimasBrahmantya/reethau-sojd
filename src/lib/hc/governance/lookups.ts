import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";
import type { GovernanceOption } from "@/components/hc/governance/types";

export interface GovernanceLookups {
  departments: GovernanceOption[];
  profiles: GovernanceOption[];
  kpis: GovernanceOption[];
}

/** Dropdown sources shared by every governance form. Callers must already be guarded. */
export async function getGovernanceLookups(): Promise<GovernanceLookups> {
  const admin = createAdminClient();
  const [deptRes, profileRes, inactiveHcRes, kpiRes] = await Promise.all([
    admin.from("departments").select("id, name").order("name"),
    admin.from("profiles").select("id, full_name").order("full_name"),
    admin.from("hc_members").select("profile_id").eq("is_active", false),
    admin
      .from("hc_kpis")
      .select("id, code, name")
      .eq("is_active", true)
      .order("code"),
  ]);

  const inactiveIds = new Set(
    (inactiveHcRes.data ?? []).map((m) => m.profile_id)
  );

  return {
    departments: (deptRes.data ?? []).map((d) => ({ value: d.id, label: d.name })),
    profiles: (profileRes.data ?? [])
      .filter((p) => !inactiveIds.has(p.id))
      .map((p) => ({
        value: p.id,
        label: p.full_name ?? "(tanpa nama)",
      })),
    kpis: (kpiRes.data ?? []).map((k) => ({
      value: k.id,
      label: `${k.code} - ${k.name}`,
    })),
  };
}

export function nameMap(options: GovernanceOption[]): Map<string, string> {
  return new Map(options.map((o) => [o.value, o.label]));
}

export function currentMonthPeriod(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}
