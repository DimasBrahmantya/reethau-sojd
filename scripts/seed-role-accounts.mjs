/**
 * Server-side script to provision operational accounts:
 *   - Admin OD (role: admin_od)
 *   - Leader Approval (role: leader_approval)
 *
 * Usage:
 *   node --env-file=.env.local scripts/seed-role-accounts.mjs
 */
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

const ACCOUNTS = [
  {
    email: process.env.ADMIN_OD_EMAIL ?? "admin.od@reethau.com",
    password: process.env.ADMIN_OD_PASSWORD ?? "AdminOD2026!",
    fullName: process.env.ADMIN_OD_NAME ?? "Admin OD",
    role: "admin_od",
  },
  {
    email: process.env.LEADER_EMAIL ?? "leader@reethau.com",
    password: process.env.LEADER_PASSWORD ?? "Leader2026!",
    fullName: process.env.LEADER_NAME ?? "Leader Approval",
    role: "leader_approval",
  },
];

async function main() {
  const { data: usersData, error: listError } =
    await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });

  if (listError) {
    console.error("Failed to list users:", listError.message);
    process.exit(1);
  }

  for (const account of ACCOUNTS) {
    const existing = usersData.users.find(
      (u) => u.email?.toLowerCase() === account.email.toLowerCase()
    );

    let userId = existing?.id;

    if (!userId) {
      const { data: created, error: createError } =
        await supabase.auth.admin.createUser({
          email: account.email,
          password: account.password,
          email_confirm: true,
          user_metadata: { full_name: account.fullName },
        });

      if (createError || !created.user) {
        console.error(
          `Failed to create ${account.email}:`,
          createError?.message
        );
        process.exit(1);
      }

      userId = created.user.id;
      console.log(`Created auth user: ${account.email} (${userId})`);
    } else {
      console.log(`Auth user already exists: ${account.email} (${userId})`);
    }

    const { error: upsertError } = await supabase.from("profiles").upsert(
      {
        id: userId,
        full_name: account.fullName,
        role: account.role,
      },
      { onConflict: "id" }
    );

    if (upsertError) {
      console.error(
        `Failed to set role '${account.role}' for ${account.email}:`,
        upsertError.message
      );
      process.exit(1);
    }

    console.log(
      `Profile confirmed: ${account.email} -> role='${account.role}', name='${account.fullName}'`
    );
  }
}

main();
