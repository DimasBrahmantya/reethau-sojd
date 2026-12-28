/**
 * Phase 4 Integration Test: Master Data CRUD, Hierarchy Cycle Trigger,
 * Delete RESTRICT, JD Versioning/Atomic Publish, Seed Verification, & Audit Fields.
 *
 * Run with:
 *   node --env-file=.env.local tests/integration/master-data.test.mjs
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

const SUFFIX = Date.now();
const TEST_USER_EMAIL = `phase4-user-${SUFFIX}@reethau.com`;
const TEST_USER_PASSWORD = "TestUser123!";

let testUserId = null;
const cleanupIds = {
  jds: [],
  employees: [],
  positions: [],
  departments: [],
};

async function run() {
  // Sign in as Admin
  const adminClient = makePublicClient();
  const { data: adminSignIn, error: adminSignInErr } =
    await adminClient.auth.signInWithPassword({
      email: "admin@reethau.com",
      password: process.env.INITIAL_ADMIN_PASSWORD ?? "admin123",
    });
  assert.ifError(adminSignInErr);
  const adminId = adminSignIn.user.id;

  // Create temporary User for RBAC checks
  const { data: createdUser, error: createUserErr } =
    await serviceClient.auth.admin.createUser({
      email: TEST_USER_EMAIL,
      password: TEST_USER_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: "Pengguna Uji Phase 4" },
    });
  assert.ifError(createUserErr);
  testUserId = createdUser.user.id;

  const userClient = makePublicClient();
  const { error: userSignInErr } = await userClient.auth.signInWithPassword({
    email: TEST_USER_EMAIL,
    password: TEST_USER_PASSWORD,
  });
  assert.ifError(userSignInErr);

  // 1. Verify Seed Data (Direksi & company_settings)
  console.log("1. Verifying seed data (Direksi & company_settings)...");
  const { data: direksi, error: direksiErr } = await adminClient
    .from("departments")
    .select("id, name")
    .ilike("name", "Direksi")
    .single();
  assert.ifError(direksiErr);
  assert.equal(direksi.name, "Direksi");

  const { data: settings, error: settingsErr } = await adminClient
    .from("company_settings")
    .select("id, company_name, primary_color")
    .eq("id", 1)
    .single();
  assert.ifError(settingsErr);
  assert.equal(settings.company_name, "PT Reethau Cipta Energi");
  assert.equal(settings.primary_color, "#007643");
  console.log("   PASS: Direksi department & company_settings verified");

  // 2. Departments CRUD & Case-Insensitive Duplicate Validation
  console.log("2. Testing Departments CRUD & duplicate validation...");
  const deptName = `Divisi Operasional Uji ${SUFFIX}`;
  const { data: dept, error: deptCreateErr } = await adminClient
    .from("departments")
    .insert({
      name: deptName,
      description: "Deskripsi awal",
      created_by: adminId,
      updated_by: adminId,
    })
    .select("*")
    .single();
  assert.ifError(deptCreateErr);
  cleanupIds.departments.push(dept.id);
  assert.equal(dept.created_by, adminId);
  assert.equal(dept.updated_by, adminId);

  // Duplicate department name (different casing & whitespace) must fail with 23505
  const { error: dupDeptErr } = await adminClient.from("departments").insert({
    name: `  ${deptName.toUpperCase()}  `,
    created_by: adminId,
    updated_by: adminId,
  });
  assert.ok(dupDeptErr, "Duplicate department name must be rejected");
  assert.equal(dupDeptErr.code, "23505");

  // Update department & check updated_at trigger
  const prevUpdatedAt = dept.updated_at;
  await new Promise((r) => setTimeout(r, 25));
  const { data: deptUpdated, error: deptUpdErr } = await adminClient
    .from("departments")
    .update({ description: "Deskripsi diperbarui", updated_by: adminId })
    .eq("id", dept.id)
    .select("*")
    .single();
  assert.ifError(deptUpdErr);
  assert.equal(deptUpdated.description, "Deskripsi diperbarui");
  assert.ok(
    new Date(deptUpdated.updated_at).getTime() >=
      new Date(prevUpdatedAt).getTime(),
    "updated_at should be updated"
  );
  console.log("   PASS: Departments CRUD, duplicate guard, & audit fields");

  // 3. Positions CRUD, Hierarchy Cycle Trigger, & Delete RESTRICT
  console.log("3. Testing Positions CRUD, cycle trigger, & delete RESTRICT...");
  const { data: posA, error: posAErr } = await adminClient
    .from("positions")
    .insert({
      department_id: dept.id,
      parent_position_id: null,
      name: `Direktur Uji ${SUFFIX}`,
      level: 1,
      sort_order: 1,
      created_by: adminId,
      updated_by: adminId,
    })
    .select("*")
    .single();
  assert.ifError(posAErr);
  cleanupIds.positions.push(posA.id);

  // Department delete RESTRICT when referenced by posA
  const { error: deptRestrictErr } = await adminClient
    .from("departments")
    .delete()
    .eq("id", dept.id);
  assert.ok(deptRestrictErr, "Deleting department in use must fail (RESTRICT)");
  assert.equal(deptRestrictErr.code, "23503");

  // Create child posB -> posA and grandchild posC -> posB
  const { data: posB, error: posBErr } = await adminClient
    .from("positions")
    .insert({
      department_id: dept.id,
      parent_position_id: posA.id,
      name: `Manajer Uji ${SUFFIX}`,
      level: 2,
      sort_order: 1,
      created_by: adminId,
      updated_by: adminId,
    })
    .select("*")
    .single();
  assert.ifError(posBErr);
  cleanupIds.positions.push(posB.id);

  const { data: posC, error: posCErr } = await adminClient
    .from("positions")
    .insert({
      department_id: dept.id,
      parent_position_id: posB.id,
      name: `Staf Uji ${SUFFIX}`,
      level: 3,
      sort_order: 1,
      created_by: adminId,
      updated_by: adminId,
    })
    .select("*")
    .single();
  assert.ifError(posCErr);
  cleanupIds.positions.push(posC.id);

  // Self-parent must fail
  const { error: selfParentErr } = await adminClient
    .from("positions")
    .update({ parent_position_id: posA.id })
    .eq("id", posA.id);
  assert.ok(selfParentErr, "Self-parent must be rejected");

  // 3-node cycle (posA.parent = posC) must fail via prevent_position_cycle trigger
  const { error: cycleErr } = await adminClient
    .from("positions")
    .update({ parent_position_id: posC.id })
    .eq("id", posA.id);
  assert.ok(cycleErr, "Circular hierarchy must be rejected by DB trigger");
  assert.ok(
    cycleErr.message.includes("position hierarchy cycle"),
    `Expected cycle error, got: ${cycleErr.message}`
  );

  // Position delete RESTRICT when it has child positions
  const { error: posChildRestrictErr } = await adminClient
    .from("positions")
    .delete()
    .eq("id", posA.id);
  assert.ok(
    posChildRestrictErr,
    "Deleting position with children must fail (RESTRICT)"
  );
  assert.equal(posChildRestrictErr.code, "23503");
  console.log("   PASS: Positions hierarchy cycle trigger & child RESTRICT");

  // 4. Employees CRUD (multiple holders) & Position Delete RESTRICT
  console.log("4. Testing Employees CRUD & position RESTRICT...");
  const { data: emp1, error: emp1Err } = await adminClient
    .from("employees")
    .insert({
      position_id: posC.id,
      full_name: "Budi Santoso",
      created_by: adminId,
      updated_by: adminId,
    })
    .select("*")
    .single();
  assert.ifError(emp1Err);
  cleanupIds.employees.push(emp1.id);

  const { data: emp2, error: emp2Err } = await adminClient
    .from("employees")
    .insert({
      position_id: posC.id,
      full_name: "Siti Rahma",
      created_by: adminId,
      updated_by: adminId,
    })
    .select("*")
    .single();
  assert.ifError(emp2Err);
  cleanupIds.employees.push(emp2.id);

  // Update employee name
  const { data: emp1Upd, error: emp1UpdErr } = await adminClient
    .from("employees")
    .update({ full_name: "Budi Santoso, S.T.", updated_by: adminId })
    .eq("id", emp1.id)
    .select("*")
    .single();
  assert.ifError(emp1UpdErr);
  assert.equal(emp1Upd.full_name, "Budi Santoso, S.T.");

  // Position delete RESTRICT when referenced by employees
  const { error: posEmpRestrictErr } = await adminClient
    .from("positions")
    .delete()
    .eq("id", posC.id);
  assert.ok(
    posEmpRestrictErr,
    "Deleting position with employees must fail (RESTRICT)"
  );
  assert.equal(posEmpRestrictErr.code, "23503");
  console.log("   PASS: Employees CRUD (multiple holders) & RESTRICT");

  // 5. Job Descriptions CRUD, Atomic Publish, Version History, & User RLS
  console.log("5. Testing Job Descriptions draft, publish, archive, & RLS...");
  const baseJdPayload = {
    position_id: posB.id,
    job_purpose: "Memimpin operasional harian sesuai target perusahaan.",
    responsibilities: ["Mengelola tim operasional", "Menyusun laporan berkala"],
    authorities: ["Menyetujui jadwal kerja", "Menilai kinerja bawahan"],
    qualifications: ["S1 Teknik / Manajemen", "Pengalaman minimal 5 tahun"],
    work_relationships: {
      internal: ["Direksi", "Divisi Keuangan"],
      external: ["Vendor Operasional"],
    },
    performance_indicators: ["SLA operasional >= 98%"],
    document_code: `JD-UJI-${SUFFIX}`,
    effective_date: "2026-01-01",
    created_by: adminId,
    updated_by: adminId,
  };

  // Create v1 draft
  const { data: jdV1, error: jdV1Err } = await adminClient
    .from("job_descriptions")
    .insert({ ...baseJdPayload, version_number: 1, status: "draft" })
    .select("*")
    .single();
  assert.ifError(jdV1Err);
  cleanupIds.jds.push(jdV1.id);

  // User MUST NOT see draft JD
  const { data: userVisibleBefore } = await userClient
    .from("job_descriptions")
    .select("id")
    .eq("position_id", posB.id);
  assert.equal(
    userVisibleBefore?.length ?? 0,
    0,
    "User must not see draft JDs"
  );

  // Publish v1 via RPC
  const { data: pubV1, error: pubV1Err } = await adminClient.rpc(
    "publish_job_description",
    { p_jd_id: jdV1.id }
  );
  assert.ifError(pubV1Err);
  assert.equal(pubV1.status, "active");

  // User NOW sees v1 active JD
  const { data: userVisibleV1 } = await userClient
    .from("job_descriptions")
    .select("id, version_number, status")
    .eq("position_id", posB.id);
  assert.equal(userVisibleV1?.length, 1);
  assert.equal(userVisibleV1[0].version_number, 1);
  assert.equal(userVisibleV1[0].status, "active");

  // Create v2 draft & edit it
  const { data: jdV2, error: jdV2Err } = await adminClient
    .from("job_descriptions")
    .insert({
      ...baseJdPayload,
      version_number: 2,
      status: "draft",
      job_purpose: "Tujuan jabatan revisi v2.",
    })
    .select("*")
    .single();
  assert.ifError(jdV2Err);
  cleanupIds.jds.push(jdV2.id);

  // Publish v2 via RPC -> v1 must automatically become 'archived', v2 becomes 'active'
  const { data: pubV2, error: pubV2Err } = await adminClient.rpc(
    "publish_job_description",
    { p_jd_id: jdV2.id }
  );
  assert.ifError(pubV2Err);
  assert.equal(pubV2.status, "active");

  const { data: allVersions } = await adminClient
    .from("job_descriptions")
    .select("id, version_number, status")
    .eq("position_id", posB.id)
    .order("version_number", { ascending: true });
  assert.equal(allVersions.length, 2);
  assert.equal(allVersions[0].status, "archived", "v1 must be archived");
  assert.equal(allVersions[1].status, "active", "v2 must be active");

  // User only sees v2 active (not v1 archived)
  const { data: userVisibleV2 } = await userClient
    .from("job_descriptions")
    .select("id, version_number, status")
    .eq("position_id", posB.id);
  assert.equal(userVisibleV2.length, 1);
  assert.equal(userVisibleV2[0].version_number, 2);

  // Admin cannot delete active or archived JD (RLS jd_delete_draft_admin blocks)
  const { data: deletedActive } = await adminClient
    .from("job_descriptions")
    .delete()
    .eq("id", jdV2.id)
    .select("id");
  assert.equal(
    deletedActive?.length ?? 0,
    0,
    "Active JD must not be deletable"
  );

  // Create v3 draft & verify Admin CAN delete draft
  const { data: jdV3, error: jdV3Err } = await adminClient
    .from("job_descriptions")
    .insert({
      ...baseJdPayload,
      version_number: 3,
      status: "draft",
    })
    .select("id")
    .single();
  assert.ifError(jdV3Err);

  const { data: deletedDraft, error: delDraftErr } = await adminClient
    .from("job_descriptions")
    .delete()
    .eq("id", jdV3.id)
    .select("id");
  assert.ifError(delDraftErr);
  assert.equal(deletedDraft.length, 1, "Draft JD must be deletable by Admin");

  console.log("   PASS: JD draft, atomic publish, archive, delete guard, & RLS");
  console.log("\nALL PHASE 4 MASTER DATA INTEGRATION TESTS PASSED.");
}

run()
  .catch((err) => {
    console.error("\nTEST FAILED:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    // Cleanup in reverse dependency order using service_role
    if (cleanupIds.jds.length > 0) {
      await serviceClient
        .from("job_descriptions")
        .delete()
        .in("id", cleanupIds.jds);
    }
    if (cleanupIds.employees.length > 0) {
      await serviceClient
        .from("employees")
        .delete()
        .in("id", cleanupIds.employees);
    }
    // Delete child positions before parents
    for (const posId of [...cleanupIds.positions].reverse()) {
      await serviceClient.from("positions").delete().eq("id", posId);
    }
    if (cleanupIds.departments.length > 0) {
      await serviceClient
        .from("departments")
        .delete()
        .in("id", cleanupIds.departments);
    }
    if (testUserId) {
      await serviceClient.auth.admin.deleteUser(testUserId);
    }
    console.log("Cleanup complete.");
  });
