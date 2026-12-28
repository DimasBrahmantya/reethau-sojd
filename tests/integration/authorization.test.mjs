/**
 * Phase 7 Integration Test: HTTP Route & API Authorization (Admin vs User vs Unauthenticated)
 *
 * Verifies:
 * 1. Unauthenticated requests to protected pages redirect to /login.
 * 2. Unauthenticated POST /api/export returns 401.
 * 3. Standard User can access /, /org-chart, /job-descriptions, /export (200),
 *    is redirected away from /users (307 -> /), and can export SO via /api/export (200).
 * 4. Admin can access /users, /departments, /positions, /export (200).
 *
 * Run against a running Next.js server (default http://127.0.0.1:3107):
 *   node --env-file=.env.local tests/integration/authorization.test.mjs
 */
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";

const BASE_URL = process.env.AUTH_TEST_BASE_URL ?? "http://127.0.0.1:3107";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

assert.ok(SUPABASE_URL, "NEXT_PUBLIC_SUPABASE_URL is required");
assert.ok(PUBLISHABLE_KEY, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required");
assert.ok(SERVICE_ROLE_KEY, "SUPABASE_SERVICE_ROLE_KEY is required");

const serviceClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function buildSupabaseAuthCookie(session) {
  const projectRef = new URL(SUPABASE_URL).hostname.split(".")[0];
  const name = `sb-${projectRef}-auth-token`;
  const payload = `base64-${Buffer.from(JSON.stringify(session), "utf8").toString("base64url")}`;
  const CHUNK_SIZE = 3180;
  if (payload.length <= CHUNK_SIZE) return `${name}=${payload}`;
  const chunks = [];
  for (let i = 0, idx = 0; i < payload.length; i += CHUNK_SIZE, idx++) {
    chunks.push(`${name}.${idx}=${payload.slice(i, i + CHUNK_SIZE)}`);
  }
  return chunks.join("; ");
}

async function getPage(pathname, cookie = null) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  return fetch(`${BASE_URL}${pathname}`, {
    method: "GET",
    headers,
    redirect: "manual",
  });
}

const TEST_USER_EMAIL = `authz-phase7-${Date.now()}@reethau.com`;
const TEST_USER_PASSWORD = "TestUser123!";
let testUserId = null;

async function run() {
  // 1. Unauthenticated redirects
  console.log("1. Checking unauthenticated redirects to /login...");
  for (const route of ["/", "/departments", "/positions", "/org-chart", "/job-descriptions", "/export", "/users"]) {
    const res = await getPage(route);
    assert.ok(
      res.status === 307 || res.status === 302,
      `Expected redirect on ${route}, got ${res.status}`
    );
    const loc = res.headers.get("location") ?? "";
    assert.ok(loc.includes("/login"), `Expected ${route} redirect to /login, got ${loc}`);
  }

  // Unauthenticated /api/export -> 401
  const apiUnauth = await fetch(`${BASE_URL}/api/export`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "so", format: "pdf" }),
  });
  assert.equal(apiUnauth.status, 401, "Expected 401 for unauthenticated /api/export");

  // 2. Create temporary standard User
  console.log("2. Creating temporary User and signing in...");
  const { data: created, error: createErr } =
    await serviceClient.auth.admin.createUser({
      email: TEST_USER_EMAIL,
      password: TEST_USER_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: "User Uji Phase 7" },
    });
  assert.ifError(createErr);
  testUserId = created.user.id;

  const userClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userSignIn, error: userSignInErr } =
    await userClient.auth.signInWithPassword({
      email: TEST_USER_EMAIL,
      password: TEST_USER_PASSWORD,
    });
  assert.ifError(userSignInErr);
  const userCookie = buildSupabaseAuthCookie(userSignIn.session);

  // 3. Verify User allowed & blocked routes
  console.log("3. Checking User role authorization on pages and /api/export...");
  for (const allowed of ["/", "/org-chart", "/job-descriptions", "/export"]) {
    const res = await getPage(allowed, userCookie);
    assert.equal(res.status, 200, `User should access ${allowed}, got ${res.status}`);
  }

  // /users is admin-only -> redirected to /
  const userOnAdminRoute = await getPage("/users", userCookie);
  assert.ok(
    userOnAdminRoute.status === 307 || userOnAdminRoute.status === 302,
    `User must be redirected from /users, got ${userOnAdminRoute.status}`
  );

  // User CAN export SO
  const userExport = await fetch(`${BASE_URL}/api/export`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: userCookie },
    body: JSON.stringify({ type: "so", format: "pdf", showHolders: true, includeSignatures: true }),
  });
  assert.equal(userExport.status, 200, "User should be allowed to export SO");

  // 4. Verify Admin access to admin routes
  console.log("4. Checking Admin role authorization...");
  const adminClient = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: adminSignIn, error: adminSignInErr } =
    await adminClient.auth.signInWithPassword({
      email: "admin@reethau.com",
      password: process.env.INITIAL_ADMIN_PASSWORD ?? "admin123",
    });
  assert.ifError(adminSignInErr);
  const adminCookie = buildSupabaseAuthCookie(adminSignIn.session);

  for (const route of ["/users", "/departments", "/positions", "/export"]) {
    const res = await getPage(route, adminCookie);
    assert.equal(res.status, 200, `Admin should access ${route}, got ${res.status}`);
  }

  console.log("ALL PHASE 7 AUTHORIZATION TESTS PASSED!");
}

run()
  .catch((err) => {
    console.error("Phase 7 authorization test failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (testUserId) {
      await serviceClient.auth.admin.deleteUser(testUserId).catch(() => {});
    }
  });
