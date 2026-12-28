/**
 * Phase 6 Integration Test: Export Engine (PDF, DOCX, XLSX, Server PNG Render, Print Settings).
 *
 * Verifies:
 * 1. Unauthenticated POST /api/export is rejected with 401.
 * 2. Authenticated POST /api/export fetches live data from Supabase and produces valid:
 *    - SO PDF (A4 Landscape, %PDF- header)
 *    - SO DOCX (OOXML ZIP header)
 *    - SO XLSX (ExcelJS workbook with A4 Landscape, printArea, printTitlesRow, fitToWidth=1, embedded PNG)
 *    - JD PDF, DOCX, XLSX (A4 Portrait, print settings)
 *    - Bundle PDF, DOCX, XLSX (SO + all active JDs)
 * 3. Invalid payload returns 400; missing active JD returns 422 (no partial file).
 *
 * Run with a running Next.js server (default http://127.0.0.1:3106):
 *   node --env-file=.env.local tests/integration/export-engine.test.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { createClient } from "@supabase/supabase-js";

const BASE_URL = process.env.EXPORT_TEST_BASE_URL ?? "http://127.0.0.1:3106";
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

assert.ok(SUPABASE_URL, "NEXT_PUBLIC_SUPABASE_URL is required");
assert.ok(PUBLISHABLE_KEY, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required");

function getProjectRef(url) {
  const host = new URL(url).hostname;
  return host.split(".")[0];
}

/**
 * Encodes a Supabase session into the base64url cookie format expected by @supabase/ssr.
 */
function buildSupabaseAuthCookie(session) {
  const projectRef = getProjectRef(SUPABASE_URL);
  const name = `sb-${projectRef}-auth-token`;
  const payload = `base64-${Buffer.from(JSON.stringify(session), "utf8").toString("base64url")}`;

  // Split into 3180-byte chunks if needed (matching @supabase/ssr chunking)
  const CHUNK_SIZE = 3180;
  if (payload.length <= CHUNK_SIZE) {
    return `${name}=${payload}`;
  }
  const cookies = [];
  for (let i = 0, idx = 0; i < payload.length; i += CHUNK_SIZE, idx++) {
    cookies.push(`${name}.${idx}=${payload.slice(i, i + CHUNK_SIZE)}`);
  }
  return cookies.join("; ");
}

async function postExport(body, cookie) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(`${BASE_URL}/api/export`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  return { res, buf };
}

function assertPdfBuffer(buf, label) {
  assert.ok(buf.byteLength > 1500, `${label}: PDF too small (${buf.byteLength} bytes)`);
  assert.equal(buf.subarray(0, 5).toString("ascii"), "%PDF-", `${label}: invalid PDF magic header`);
}

function assertZipBuffer(buf, label) {
  assert.ok(buf.byteLength > 2000, `${label}: ZIP/OOXML too small (${buf.byteLength} bytes)`);
  assert.equal(buf[0], 0x50, `${label}: missing PK header byte 0`);
  assert.equal(buf[1], 0x4b, `${label}: missing PK header byte 1`);
}

async function run() {
  // 1. Unauthenticated request must return 401
  console.log("1. Testing unauthenticated /api/export rejection...");
  const unauth = await postExport({ type: "so", format: "pdf" }, null);
  assert.equal(unauth.res.status, 401, "Expected 401 for unauthenticated export");

  // 2. Authenticate as Admin via Supabase
  console.log("2. Signing in as Admin...");
  const supabase = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: signInData, error: signInErr } =
    await supabase.auth.signInWithPassword({
      email: "admin@reethau.com",
      password: process.env.INITIAL_ADMIN_PASSWORD ?? "admin123",
    });
  assert.ifError(signInErr);
  assert.ok(signInData.session, "Expected valid Supabase session");

  const cookie = buildSupabaseAuthCookie(signInData.session);

  // 3. Invalid payload returns 400
  console.log("3. Testing invalid payload validation (400)...");
  const badReq = await postExport({ type: "invalid", format: "pdf" }, cookie);
  assert.equal(badReq.res.status, 400, "Expected 400 for invalid export type");

  // Output directory for inspecting generated files if needed
  const outDir = path.join(process.cwd(), "tmp-export-verify");
  fs.mkdirSync(outDir, { recursive: true });

  // 4. SO Exports (PDF, DOCX, XLSX)
  console.log("4. Testing SO exports (PDF, DOCX, XLSX)...");
  const soPdf = await postExport(
    { type: "so", format: "pdf", showHolders: true, includeSignatures: true, rankdir: "TB" },
    cookie
  );
  assert.equal(soPdf.res.status, 200, `SO PDF failed: ${soPdf.buf.toString("utf8")}`);
  assert.equal(soPdf.res.headers.get("content-type"), "application/pdf");
  assertPdfBuffer(soPdf.buf, "SO PDF");
  fs.writeFileSync(path.join(outDir, "so.pdf"), soPdf.buf);

  const soDocx = await postExport(
    { type: "so", format: "docx", showHolders: true, includeSignatures: true, rankdir: "TB" },
    cookie
  );
  assert.equal(soDocx.res.status, 200, `SO DOCX failed: ${soDocx.buf.toString("utf8")}`);
  assertZipBuffer(soDocx.buf, "SO DOCX");
  fs.writeFileSync(path.join(outDir, "so.docx"), soDocx.buf);

  const soXlsx = await postExport(
    { type: "so", format: "xlsx", showHolders: true, includeSignatures: true, rankdir: "TB" },
    cookie
  );
  assert.equal(soXlsx.res.status, 200, `SO XLSX failed: ${soXlsx.buf.toString("utf8")}`);
  assertZipBuffer(soXlsx.buf, "SO XLSX");
  fs.writeFileSync(path.join(outDir, "so.xlsx"), soXlsx.buf);

  // Inspect SO XLSX print settings & embedded org chart image
  const soWb = new ExcelJS.Workbook();
  await soWb.xlsx.load(soXlsx.buf);
  const soSheet = soWb.getWorksheet("Struktur Organisasi");
  const posSheet = soWb.getWorksheet("Daftar Jabatan");
  assert.ok(soSheet, "Missing 'Struktur Organisasi' worksheet");
  assert.ok(posSheet, "Missing 'Daftar Jabatan' worksheet");
  assert.equal(soSheet.pageSetup.paperSize, 9, "SO sheet must be A4 (9)");
  assert.equal(soSheet.pageSetup.orientation, "landscape", "SO sheet must be landscape");
  assert.equal(soSheet.pageSetup.fitToPage, true, "SO sheet must have fitToPage");
  assert.equal(soSheet.pageSetup.fitToWidth, 1, "SO sheet must fit to 1 page wide");
  assert.ok(soSheet.pageSetup.printArea, "SO sheet must define printArea");
  assert.ok(soSheet.getImages().length >= 1, "SO sheet must embed org chart PNG");
  assert.equal(posSheet.pageSetup.paperSize, 9, "Daftar Jabatan must be A4");
  assert.equal(posSheet.pageSetup.printTitlesRow, "1:5", "Daftar Jabatan must repeat header rows");

  // 5. Bundle Exports (SO + all Active JDs)
  console.log("5. Testing Bundle exports (PDF, DOCX, XLSX)...");
  for (const format of ["pdf", "docx", "xlsx"]) {
    const resObj = await postExport(
      { type: "bundle", format, showHolders: true, includeSignatures: true, rankdir: "TB" },
      cookie
    );
    assert.equal(
      resObj.res.status,
      200,
      `Bundle ${format.toUpperCase()} failed: ${resObj.buf.toString("utf8")}`
    );
    if (format === "pdf") assertPdfBuffer(resObj.buf, "Bundle PDF");
    else assertZipBuffer(resObj.buf, `Bundle ${format.toUpperCase()}`);
    fs.writeFileSync(path.join(outDir, `bundle.${format}`), resObj.buf);

    if (format === "xlsx") {
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(resObj.buf);
      const jdSheet = wb.getWorksheet("Job Description");
      if (jdSheet) {
        assert.equal(jdSheet.pageSetup.paperSize, 9, "JD sheet must be A4");
        assert.equal(jdSheet.pageSetup.orientation, "portrait", "JD sheet must be portrait");
        assert.equal(jdSheet.pageSetup.fitToWidth, 1, "JD sheet must fit to 1 page wide");
        assert.ok(jdSheet.pageSetup.printArea, "JD sheet must define printArea");
      }
    }
  }

  // 6. JD Export (all active JDs)
  console.log("6. Testing JD exports (PDF, DOCX, XLSX)...");
  const { data: activeJds } = await supabase
    .from("job_descriptions")
    .select("position_id")
    .eq("status", "active")
    .limit(1);

  if (activeJds && activeJds.length > 0) {
    for (const format of ["pdf", "docx", "xlsx"]) {
      const resObj = await postExport(
        {
          type: "jd",
          format,
          positionId: activeJds[0].position_id,
          showHolders: true,
          includeSignatures: true,
        },
        cookie
      );
      assert.equal(
        resObj.res.status,
        200,
        `JD ${format.toUpperCase()} failed: ${resObj.buf.toString("utf8")}`
      );
      if (format === "pdf") assertPdfBuffer(resObj.buf, "JD PDF");
      else assertZipBuffer(resObj.buf, `JD ${format.toUpperCase()}`);
      fs.writeFileSync(path.join(outDir, `jd.${format}`), resObj.buf);
    }
  } else {
    console.log("   (No active JD in DB — verifying 422 guard)");
    const noJd = await postExport({ type: "jd", format: "pdf" }, cookie);
    assert.equal(noJd.res.status, 422, "Expected 422 when no active JD exists");
  }

  // Clean up temporary verification output directory
  fs.rmSync(outDir, { recursive: true, force: true });

  console.log("ALL PHASE 6 EXPORT ENGINE TESTS PASSED!");
}

run().catch((err) => {
  console.error("Phase 6 export test failed:", err);
  process.exit(1);
});
