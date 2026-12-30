/**
 * Production data backup & health verification script for Supabase.
 * Exports all application tables to a timestamped JSON snapshot in ./backups/
 * using SUPABASE_SERVICE_ROLE_KEY (server-only).
 *
 * Usage:
 *   node --env-file=.env.local scripts/backup-supabase.mjs
 *   pnpm run backup:db
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment."
  );
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const TABLES = [
  "company_settings",
  "departments",
  "positions",
  "employees",
  "job_descriptions",
  "profiles",
  "employee_import_logs",
];

async function fetchAllRows(table) {
  const pageSize = 1000;
  let from = 0;
  const rows = [];

  while (true) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .range(from, from + pageSize - 1);

    if (error) {
      throw new Error(`Failed to read table "${table}": ${error.message}`);
    }

    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return rows;
}

async function main() {
  const now = new Date();
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");

  const snapshot = {
    meta: {
      exportedAt: now.toISOString(),
      supabaseUrl,
      tables: TABLES,
    },
    counts: {},
    data: {},
  };

  console.log(`Starting Supabase logical backup from ${supabaseUrl}...`);

  for (const table of TABLES) {
    const rows = await fetchAllRows(table);
    snapshot.data[table] = rows;
    snapshot.counts[table] = rows.length;
    console.log(`  - ${table}: ${rows.length} rows`);
  }

  const superadmins = (snapshot.data.profiles ?? []).filter(
    (p) => p.role === "superadmin"
  );
  console.log(`  - superadmin accounts: ${superadmins.length}`);
  if (superadmins.length === 0) {
    console.warn(
      "WARNING: No superadmin profile found. Run `node --env-file=.env.local scripts/seed-admin.mjs`."
    );
  }

  const outDir = path.join(process.cwd(), "backups");
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `backup-${stamp}.json`);
  fs.writeFileSync(outPath, JSON.stringify(snapshot, null, 2), "utf8");

  console.log(`\nBackup saved to: ${outPath}`);
}

main().catch((err) => {
  console.error("Backup failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
