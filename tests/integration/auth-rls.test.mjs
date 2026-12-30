/**
 * Phase 3 Integration Test: Admin vs User Access & RLS Policy Enforcement
 * Run with:
 *   node --env-file=.env.local tests/integration/auth-rls.test.mjs
 */
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

assert.ok(SUPABASE_URL, "NEXT_PUBLIC_SUPABASE_URL is required");
assert.ok(PUBLISHABLE_KEY, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required");
assert.ok(SERVICE_ROLE_KEY, "SUPABASE_SERVICE_ROLE_KEY is required");

const serviceClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function makePublicClient() {
  return createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

const TEST_USER_EMAIL = `rls-test-${Date.now()}@reethau.com`;
const TEST_USER_PASSWORD = "TestUser123!";
let testUserId = null;

async function run() {
  console.log("1. Verifying unauthenticated (anon) access is blocked by RLS...");
  const anonClient = makePublicClient();
  const { data: anonDepts } = await anonClient.from("departments").select("id");
  const { data: anonProfiles } = await anonClient.from("profiles").select("id");
  assert.equal(anonDepts?.length ?? 0, 0, "Anon must not read departments");
  assert.equal(anonProfiles?.length ?? 0, 0, "Anon must not read profiles");
  console.log("   PASS: anon blocked from reading departments & profiles");

  console.log("2. Creating temporary standard user via service_role...");
  const { data: created, error: createErr } =
    await serviceClient.auth.admin.createUser({
      email: TEST_USER_EMAIL,
      password: TEST_USER_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: "Pengguna Uji RLS" },
    });
  assert.ifError(createErr);
  assert.ok(created.user, "Test user should be created");
  testUserId = created.user.id;

  // Verify handle_new_user trigger created profile with role 'user'
  const { data: createdProfile, error: profCheckErr } = await serviceClient
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", testUserId)
    .single();
  assert.ifError(profCheckErr);
  assert.equal(createdProfile.role, "user", "Default role must be 'user'");
  console.log("   PASS: handle_new_user trigger created profile with role='user'");

  console.log("3. Testing standard User permissions & profiles.role protection...");
  const userClient = makePublicClient();
  const { error: userSignInErr } = await userClient.auth.signInWithPassword({
    email: TEST_USER_EMAIL,
    password: TEST_USER_PASSWORD,
  });
  assert.ifError(userSignInErr);

  // User can read ONLY own profile (not admin's profile)
  const { data: visibleProfiles, error: visProfErr } = await userClient
    .from("profiles")
    .select("id, full_name, role");
  assert.ifError(visProfErr);
  assert.equal(visibleProfiles.length, 1, "User must only see own profile");
  assert.equal(visibleProfiles[0].id, testUserId);

  // User CAN update own full_name
  const { error: nameUpdErr } = await userClient
    .from("profiles")
    .update({ full_name: "Pengguna Uji Diperbarui" })
    .eq("id", testUserId);
  assert.ifError(nameUpdErr);

  // User CANNOT escalate own role to superadmin (column privilege + RLS)
  const { error: roleEscalationErr } = await userClient
    .from("profiles")
    .update({ role: "superadmin" })
    .eq("id", testUserId);
  assert.ok(
    roleEscalationErr,
    "User MUST be blocked from updating profiles.role"
  );
  assert.equal(
    roleEscalationErr.code,
    "42501",
    `Expected permission denied (42501), got ${roleEscalationErr.code}`
  );

  // User CAN read departments and company_settings
  const { data: userDepts, error: userDeptsErr } = await userClient
    .from("departments")
    .select("name");
  assert.ifError(userDeptsErr);
  assert.ok(userDepts.length >= 1, "User must be able to read departments");

  const { data: userSettings, error: userSettingsErr } = await userClient
    .from("company_settings")
    .select("company_name")
    .single();
  assert.ifError(userSettingsErr);
  assert.equal(userSettings.company_name, "PT Reethau Cipta Energi");

  // User CANNOT insert department
  const { error: userInsertDeptErr } = await userClient
    .from("departments")
    .insert({ name: "Divisi Ilegal" });
  assert.ok(userInsertDeptErr, "User MUST be blocked from inserting department");

  // User CANNOT update company_settings
  const { data: userUpdSettings } = await userClient
    .from("company_settings")
    .update({ company_name: "Diubah User" })
    .eq("id", 1)
    .select("company_name");
  assert.equal(
    userUpdSettings?.length ?? 0,
    0,
    "User MUST NOT update company_settings"
  );

  // User CANNOT call publish_job_description RPC
  const { error: rpcErr } = await userClient.rpc("publish_job_description", {
    p_jd_id: "00000000-0000-0000-0000-000000000000",
  });
  assert.ok(rpcErr, "User MUST be blocked from calling publish_job_description");
  assert.equal(rpcErr.code, "42501");
  console.log("   PASS: User read allowed, writes & role escalation blocked");

  console.log("4. Testing Admin permissions...");
  const adminClient = makePublicClient();
  const { error: adminSignInErr } = await adminClient.auth.signInWithPassword({
    email: "admin@reethau.com",
    password: process.env.INITIAL_ADMIN_PASSWORD ?? "admin123",
  });
  assert.ifError(adminSignInErr);

  // Admin can read ALL profiles (at least admin + test user)
  const { data: adminProfiles, error: adminProfErr } = await adminClient
    .from("profiles")
    .select("id, role");
  assert.ifError(adminProfErr);
  assert.ok(
    adminProfiles.length >= 2,
    "Admin must be able to read all profiles"
  );

  // Admin can insert and delete a temporary department
  const tempDeptName = `Divisi Uji ${Date.now()}`;
  const { data: insertedDept, error: insDeptErr } = await adminClient
    .from("departments")
    .insert({ name: tempDeptName })
    .select("id")
    .single();
  assert.ifError(insDeptErr);

  const { error: delDeptErr } = await adminClient
    .from("departments")
    .delete()
    .eq("id", insertedDept.id);
  assert.ifError(delDeptErr);
  console.log("   PASS: Admin can read all profiles and CRUD master data");

  console.log("\nALL PHASE 3 AUTH & RLS INTEGRATION TESTS PASSED.");
}

run()
  .catch((err) => {
    console.error("\nTEST FAILED:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (testUserId) {
      await serviceClient.auth.admin.deleteUser(testUserId);
      console.log(`Cleanup: deleted temporary test user (${TEST_USER_EMAIL}).`);
    }
  });
