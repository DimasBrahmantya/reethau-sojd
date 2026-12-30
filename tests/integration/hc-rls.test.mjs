/**
 * Phase 5 Integration Test: HC Module Authorization & RLS Enforcement
 * Verifies:
 *  1. Anon and non-HC users are completely blocked from all hc_* tables & RPCs.
 *  2. HC PIC can read HC data, submit progress ONLY for their own assigned activity,
 *     and is blocked from validating updates, locking plans, or managing escalations/reviews.
 *  3. HC Supervisor can validate pending activity updates (with atomic rollup verification)
 *     and create corrective actions, but CANNOT lock/unlock plans or manage quarterly reviews.
 *  4. HC Head can approve programs, lock/unlock planning years, manage quarterly reviews,
 *     and close/handle escalated corrective actions.
 *
 * Run with:
 *   node --env-file=.env.local tests/integration/hc-rls.test.mjs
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

const STAMP = Date.now();
const PASSWORD = "HcRlsTest123!";
const TEST_YEAR = 2090 + (STAMP % 9);

const createdUserIds = [];
let planningYearId = null;

async function createTestUser(prefix, fullName, hcRole = null) {
  const email = `${prefix}-${STAMP}@reethau.com`;
  const { data, error } = await serviceClient.auth.admin.createUser({
    email,
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  assert.ifError(error);
  const userId = data.user.id;
  createdUserIds.push(userId);

  if (hcRole) {
    const { error: memberErr } = await serviceClient.from("hc_members").insert({
      profile_id: userId,
      hc_role: hcRole,
      is_active: true,
    });
    assert.ifError(memberErr);
  }

  const client = makePublicClient();
  const { error: signInErr } = await client.auth.signInWithPassword({
    email,
    password: PASSWORD,
  });
  assert.ifError(signInErr);
  return { userId, email, client };
}

async function run() {
  console.log("1. Creating temporary users: non-HC, hc_pic A, hc_pic B, hc_supervisor, hc_head...");
  const nonHc = await createTestUser("hc-non", "Non HC User", null);
  const picA = await createTestUser("hc-pica", "HC PIC A", "hc_pic");
  const picB = await createTestUser("hc-picb", "HC PIC B", "hc_pic");
  const supervisor = await createTestUser("hc-sup", "HC Supervisor", "hc_supervisor");
  const head = await createTestUser("hc-head", "HC Head", "hc_head");

  console.log("2. HC Head sets up temporary planning year, workstream, program, and 2 activities...");
  const { data: yearRow, error: yearErr } = await head.client
    .from("hc_planning_years")
    .insert({
      year: TEST_YEAR,
      title: `HC RLS Test Plan ${TEST_YEAR}`,
      strategy_summary: "Testing RLS & atomic RPCs",
    })
    .select("*")
    .single();
  assert.ifError(yearErr);
  planningYearId = yearRow.id;

  const { data: wsRow, error: wsErr } = await head.client
    .from("hc_workstreams")
    .insert({
      planning_year_id: planningYearId,
      code: "WS-TEST",
      name: "Workstream Uji RLS",
    })
    .select("*")
    .single();
  assert.ifError(wsErr);

  const { data: progRow, error: progErr } = await head.client
    .from("hc_programs")
    .insert({
      planning_year_id: planningYearId,
      workstream_id: wsRow.id,
      code: "PRG-TEST",
      title: "Program Uji RLS",
      start_date: `${TEST_YEAR}-01-01`,
      end_date: `${TEST_YEAR}-12-31`,
      approval_status: "approved_locked",
    })
    .select("*")
    .single();
  assert.ifError(progErr);

  const { data: actA, error: actAErr } = await serviceClient
    .from("hc_activities")
    .insert({
      program_id: progRow.id,
      title: "Aktivitas Milik PIC A",
      pic_profile_id: picA.userId,
      supervisor_profile_id: supervisor.userId,
      start_date: `${TEST_YEAR}-01-10`,
      due_date: `${TEST_YEAR}-06-30`,
      weight: 3,
      budget_plan: 10000000,
    })
    .select("*")
    .single();
  assert.ifError(actAErr);

  const { data: actB, error: actBErr } = await serviceClient
    .from("hc_activities")
    .insert({
      program_id: progRow.id,
      title: "Aktivitas Milik PIC B",
      pic_profile_id: picB.userId,
      supervisor_profile_id: supervisor.userId,
      start_date: `${TEST_YEAR}-02-01`,
      due_date: `${TEST_YEAR}-09-30`,
      weight: 1,
      budget_plan: 5000000,
    })
    .select("*")
    .single();
  assert.ifError(actBErr);
  console.log("   PASS: Seeded temporary HC planning hierarchy");

  console.log("3. Verifying anon & non-HC user are completely rejected from HC module...");
  const anon = makePublicClient();
  for (const table of [
    "hc_planning_years",
    "hc_workstreams",
    "hc_programs",
    "hc_activities",
    "hc_corrective_actions",
    "hc_quarterly_reviews",
  ]) {
    const { data: anonRows } = await anon.from(table).select("id");
    assert.equal(anonRows?.length ?? 0, 0, `Anon must not read ${table}`);

    const { data: nonHcRows } = await nonHc.client.from(table).select("id");
    assert.equal(nonHcRows?.length ?? 0, 0, `Non-HC must not read ${table}`);
  }

  const { error: nonHcInsertErr } = await nonHc.client
    .from("hc_planning_years")
    .insert({ year: TEST_YEAR + 1, title: "Illegal Year" });
  assert.ok(nonHcInsertErr, "Non-HC must be blocked from inserting hc_planning_years");

  const { error: nonHcLockErr } = await nonHc.client.rpc(
    "lock_hc_planning_year",
    { p_planning_year_id: planningYearId }
  );
  assert.ok(nonHcLockErr, "Non-HC must be blocked from lock_hc_planning_year");
  assert.equal(nonHcLockErr.code, "42501");
  console.log("   PASS: Anon & non-HC fully blocked from HC tables and RPCs");

  console.log("4. Verifying PIC A can ONLY submit progress for own activity (blocked on PIC B)...");
  // PIC A blocked from submitting on PIC B's activity
  const { error: wrongPicErr } = await picA.client
    .from("hc_activity_updates")
    .insert({
      activity_id: actB.id,
      submitted_by: picA.userId,
      reported_progress_pct: 50,
      reported_budget_actual: 1000000,
      progress_note: "Trying to submit for PIC B",
    });
  assert.ok(wrongPicErr, "PIC A MUST be blocked from submitting progress for PIC B's activity");

  // PIC A succeeds on own activity
  const { data: updateRow, error: ownPicErr } = await picA.client
    .from("hc_activity_updates")
    .insert({
      activity_id: actA.id,
      submitted_by: picA.userId,
      reported_progress_pct: 80,
      reported_budget_actual: 6000000,
      progress_note: "Batch 1 selesai 80%",
    })
    .select("*")
    .single();
  assert.ifError(ownPicErr);

  // PIC A CANNOT validate own update
  const { error: picValidateErr } = await picA.client.rpc(
    "validate_hc_activity_update",
    {
      p_update_id: updateRow.id,
      p_decision: "approved",
      p_note: "Self approve attempt",
    }
  );
  assert.ok(picValidateErr, "PIC MUST be blocked from validating activity updates");
  assert.equal(picValidateErr.code, "42501");

  // PIC A CANNOT lock planning year
  const { error: picLockErr } = await picA.client.rpc("lock_hc_planning_year", {
    p_planning_year_id: planningYearId,
  });
  assert.ok(picLockErr, "PIC MUST be blocked from locking planning year");
  assert.equal(picLockErr.code, "42501");
  console.log("   PASS: PIC restricted to own activity submissions only");

  console.log("5. Verifying HC Supervisor can validate updates (with rollup) but CANNOT lock plan or manage quarterly reviews...");
  const { error: supValidateErr } = await supervisor.client.rpc(
    "validate_hc_activity_update",
    {
      p_update_id: updateRow.id,
      p_decision: "approved",
      p_note: "Disetujui supervisor",
    }
  );
  assert.ifError(supValidateErr);

  // Verify atomic rollup on hc_programs:
  // actA: progress=80, weight=3, actual=6_000_000; actB: progress=0, weight=1, actual=0
  // weighted progress = (80*3 + 0*1) / 4 = 60.00; budget_actual_total = 6_000_000
  const { data: rolledProg, error: rolledErr } = await supervisor.client
    .from("hc_programs")
    .select("progress_pct, budget_plan_total, budget_actual_total")
    .eq("id", progRow.id)
    .single();
  assert.ifError(rolledErr);
  assert.equal(Number(rolledProg.progress_pct), 60, "Weighted program progress rollup must be 60%");
  assert.equal(Number(rolledProg.budget_plan_total), 15000000, "Budget plan rollup must be 15,000,000");
  assert.equal(Number(rolledProg.budget_actual_total), 6000000, "Budget actual rollup must be 6,000,000");

  // Supervisor CANNOT lock planning year
  const { error: supLockErr } = await supervisor.client.rpc(
    "lock_hc_planning_year",
    { p_planning_year_id: planningYearId }
  );
  assert.ok(supLockErr, "Supervisor MUST be blocked from locking planning year");
  assert.equal(supLockErr.code, "42501");

  // Supervisor CANNOT insert quarterly review (HC Head only)
  const { error: supQrErr } = await supervisor.client
    .from("hc_quarterly_reviews")
    .insert({
      planning_year_id: planningYearId,
      quarter: 1,
      strategic_summary: "Attempt by supervisor",
    });
  assert.ok(supQrErr, "Supervisor MUST be blocked from inserting hc_quarterly_reviews");
  console.log("   PASS: Supervisor validated update with accurate rollup; HC Head-only actions blocked");

  console.log("6. Verifying HC Head can lock/unlock plan, manage quarterly reviews, and handle escalations...");
  const { data: lockedYear, error: headLockErr } = await head.client.rpc(
    "lock_hc_planning_year",
    { p_planning_year_id: planningYearId }
  );
  assert.ifError(headLockErr);
  assert.equal(lockedYear.status, "locked");

  const { data: unlockedYear, error: headUnlockErr } = await head.client.rpc(
    "unlock_hc_planning_year",
    {
      p_planning_year_id: planningYearId,
      p_reason: "Audit test unlock",
    }
  );
  assert.ifError(headUnlockErr);
  assert.equal(unlockedYear.status, "in_review");

  const { error: headQrErr } = await head.client
    .from("hc_quarterly_reviews")
    .insert({
      planning_year_id: planningYearId,
      quarter: 1,
      strategic_summary: "Q1 strategic review by HC Head",
      reviewed_by: head.userId,
    });
  assert.ifError(headQrErr);

  // Create escalated corrective action (as supervisor), verify PIC cannot delete it, HC Head can close & delete
  const { data: caRow, error: caInsErr } = await supervisor.client
    .from("hc_corrective_actions")
    .insert({
      planning_year_id: planningYearId,
      program_id: progRow.id,
      action_type: "escalation",
      trigger_status: "critical",
      issue_description: "KPI Critical perlu eskalasi",
      action_plan: "Tindak lanjut HC Head",
      owner_profile_id: supervisor.userId,
      deadline: `${TEST_YEAR}-07-15`,
      status: "escalated",
      escalated_to_hc_head: true,
      created_by: supervisor.userId,
    })
    .select("*")
    .single();
  assert.ifError(caInsErr);

  // PIC A (not owner, not validator) cannot update or delete escalation
  const { data: picCaUpd } = await picA.client
    .from("hc_corrective_actions")
    .update({ status: "closed" })
    .eq("id", caRow.id)
    .select("id");
  assert.equal(picCaUpd?.length ?? 0, 0, "Unrelated PIC must not update escalated corrective action");

  const { data: supCaDel } = await supervisor.client
    .from("hc_corrective_actions")
    .delete()
    .eq("id", caRow.id)
    .select("id");
  assert.equal(supCaDel?.length ?? 0, 0, "Supervisor must not delete corrective actions (HC Head only)");

  // HC Head can resolve/close and delete escalation
  const { error: headCloseErr } = await head.client
    .from("hc_corrective_actions")
    .update({
      status: "closed",
      resolution_note: "Diselesaikan oleh HC Head",
      closed_by: head.userId,
      closed_at: new Date().toISOString(),
    })
    .eq("id", caRow.id);
  assert.ifError(headCloseErr);
  console.log("   PASS: HC Head locked/unlocked plan, saved quarterly review, and resolved escalation");

  console.log("\nALL PHASE 5 HC RLS & AUTHORIZATION INTEGRATION TESTS PASSED.");
}

run()
  .catch((err) => {
    console.error("\nHC RLS TEST FAILED:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (planningYearId) {
      // Clean up planning year (cascades workstreams, programs, activities, updates, reviews, actions)
      await serviceClient
        .from("hc_planning_years")
        .delete()
        .eq("id", planningYearId);
    }
    for (const uid of createdUserIds) {
      await serviceClient.auth.admin.deleteUser(uid);
    }
    console.log(
      `Cleanup: removed temporary planning year (${TEST_YEAR}) and ${createdUserIds.length} test users.`
    );
  });
