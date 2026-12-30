/**
 * Server-side bootstrap script to create the initial Admin account.
 * Run once after applying database migrations:
 *   node --env-file=.env.local scripts/seed-admin.mjs
 *
 * Uses SUPABASE_SERVICE_ROLE_KEY (server-only, never exposed to browser).
 */
import { createClient } from "@supabase/supabase-js";

const INITIAL_ADMIN_EMAIL = process.env.INITIAL_ADMIN_EMAIL ?? "admin@reethau.com";
const INITIAL_ADMIN_PASSWORD = process.env.INITIAL_ADMIN_PASSWORD ?? "admin123";
const INITIAL_ADMIN_NAME = process.env.INITIAL_ADMIN_NAME ?? "Administrator";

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

async function main() {
  const { data: usersData, error: listError } =
    await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });

  if (listError) {
    console.error("Failed to list users:", listError.message);
    process.exit(1);
  }

  let userId = usersData.users.find(
    (u) => u.email?.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase()
  )?.id;

  if (!userId) {
    const { data: created, error: createError } =
      await supabase.auth.admin.createUser({
        email: INITIAL_ADMIN_EMAIL,
        password: INITIAL_ADMIN_PASSWORD,
        email_confirm: true,
        user_metadata: { full_name: INITIAL_ADMIN_NAME },
      });

    if (createError || !created.user) {
      console.error("Failed to create initial admin:", createError?.message);
      process.exit(1);
    }

    userId = created.user.id;
    console.log(`Created auth user: ${INITIAL_ADMIN_EMAIL} (${userId})`);
  } else {
    console.log(`Auth user already exists: ${INITIAL_ADMIN_EMAIL} (${userId})`);
  }

  const { error: upsertError } = await supabase.from("profiles").upsert(
    {
      id: userId,
      full_name: INITIAL_ADMIN_NAME,
      role: "superadmin",
    },
    { onConflict: "id" }
  );

  if (upsertError) {
    console.error("Failed to promote user to superadmin in profiles:", upsertError.message);
    process.exit(1);
  }

  console.log(`Profile role confirmed as 'superadmin' for ${INITIAL_ADMIN_EMAIL}.`);
}

main();
