import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local"
  );
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DEFAULT_HC_PASSWORD = "ReethauHC2026!";

async function ensureAuthUser({ email, fullName, password = DEFAULT_HC_PASSWORD }) {
  const { data: listData, error: listError } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 500,
  });
  if (listError) throw listError;

  const existing = listData.users.find(
    (u) => (u.email ?? "").toLowerCase() === email.toLowerCase()
  );
  if (existing) {
    await supabase
      .from("profiles")
      .upsert({ id: existing.id, full_name: fullName, role: "user" }, { onConflict: "id" });
    return existing.id;
  }

  const { data: created, error: createError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (createError || !created.user) {
    throw createError ?? new Error(`Gagal membuat akun ${email}`);
  }

  await supabase
    .from("profiles")
    .upsert({ id: created.user.id, full_name: fullName, role: "user" }, { onConflict: "id" });

  return created.user.id;
}

async function ensureHcTeam() {
  // Respect single active hc_head constraint: reuse existing active hc_head if present
  const { data: existingHead } = await supabase
    .from("hc_members")
    .select("profile_id")
    .eq("hc_role", "hc_head")
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  let headId = existingHead?.profile_id ?? null;
  if (!headId) {
    headId = await ensureAuthUser({
      email: "hc.head@reethau.com",
      fullName: "Rina Kusuma (Head of HC)",
    });
    const { error } = await supabase.from("hc_members").upsert(
      {
        profile_id: headId,
        hc_role: "hc_head",
        is_active: true,
        created_by: headId,
      },
      { onConflict: "profile_id" }
    );
    if (error) throw error;
  }

  const staffSpecs = [
    {
      key: "picTa",
      email: "hc.ta@reethau.com",
      fullName: "Nadia Putri",
      hcRole: "hc_pic",
    },
    {
      key: "picLd",
      email: "hc.ld@reethau.com",
      fullName: "Dimas Pratama",
      hcRole: "hc_pic",
    },
    {
      key: "picIr",
      email: "hc.ir@reethau.com",
      fullName: "Siti Rahmawati",
      hcRole: "hc_pic",
    },
  ];

  const ids = { head: headId, supervisor: headId };
  for (const spec of staffSpecs) {
    const uid = await ensureAuthUser(spec);
    const { error } = await supabase.from("hc_members").upsert(
      {
        profile_id: uid,
        hc_role: spec.hcRole,
        is_active: true,
        created_by: headId,
      },
      { onConflict: "profile_id" }
    );
    if (error) throw error;
    ids[spec.key] = uid;
  }

  return ids;
}

async function seedHcDummy() {
  console.log("=== Seed Data Dummy Modul HC Planning (Tahun 2026) ===");

  const team = await ensureHcTeam();
  console.log("1. Tim Internal HC siap:", team);

  // Clean existing 2026 dummy year if re-running to keep seed idempotent
  const { data: existingYear } = await supabase
    .from("hc_planning_years")
    .select("id")
    .eq("year", 2026)
    .maybeSingle();

  if (existingYear) {
    console.log("   Menghapus data Tahun Perencanaan 2026 sebelumnya agar bersih...");
    const { error: delErr } = await supabase
      .from("hc_planning_years")
      .delete()
      .eq("id", existingYear.id);
    if (delErr) throw delErr;
  }

  // 2. Planning Year 2026 (Locked Baseline)
  const { data: yearRow, error: yearErr } = await supabase
    .from("hc_planning_years")
    .insert({
      year: 2026,
      title: "HC Annual Work Plan 2026 — PT Reethau Cipta Energi",
      strategy_summary:
        "Membangun organisasi energi bersih yang lincah melalui pemenuhan talenta strategis tepat waktu, akselerasi kapabilitas kepemimpinan & teknis HSE, serta tata kelola remunerasi dan hubungan industrial yang transparan.",
      status: "locked",
      on_track_min_pct: 100,
      at_risk_min_pct: 70,
      locked_at: "2026-01-05T08:30:00.000Z",
      locked_by: team.head,
      created_by: team.head,
      updated_by: team.head,
    })
    .select("*")
    .single();
  if (yearErr) throw yearErr;
  console.log("2. Planning Year 2026 dibuat (status: locked).");

  // 3. Objectives
  const { data: objectives, error: objErr } = await supabase
    .from("hc_objectives")
    .insert([
      {
        planning_year_id: yearRow.id,
        code: "OBJ-01",
        title: "Akselerasi Pemenuhan Talenta Kritis & Retensi Karyawan",
        description:
          "Menjamin kesiapan SDM proyek energi dan menekan turnover talenta kunci di bawah 5%.",
        priority: "high",
        sort_order: 10,
        created_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        code: "OBJ-02",
        title: "Penguatan Kapabilitas Kepemimpinan & Kompetensi Teknis HSE",
        description:
          "Meningkatkan kesiapan leader lini pertama dan sertifikasi kompetensi keselamatan kerja.",
        priority: "high",
        sort_order: 20,
        created_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        code: "OBJ-03",
        title: "Modernisasi Tata Kelola Organisasi, Remunerasi & Kepatuhan IR",
        description:
          "Menyelaraskan Struktur Organisasi, Job Description, evaluasi jabatan, serta kepatuhan ketenagakerjaan.",
        priority: "medium",
        sort_order: 30,
        created_by: team.head,
      },
    ])
    .select("*");
  if (objErr) throw objErr;

  const objByCode = Object.fromEntries(objectives.map((o) => [o.code, o]));

  // 4. Workstreams
  const { data: workstreams, error: wsErr } = await supabase
    .from("hc_workstreams")
    .insert([
      {
        planning_year_id: yearRow.id,
        objective_id: objByCode["OBJ-01"].id,
        code: "WS-TA",
        name: "Talent Acquisition & Onboarding",
        description: "Rekrutmen posisi strategis, employer branding, dan onboarding.",
        sort_order: 10,
        created_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        objective_id: objByCode["OBJ-02"].id,
        code: "WS-LD",
        name: "Learning & Leadership Development",
        description: "Pengembangan kepemimpinan, pelatihan teknis, dan sertifikasi HSE.",
        sort_order: 20,
        created_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        objective_id: objByCode["OBJ-03"].id,
        code: "WS-OD",
        name: "Organization Development & Performance",
        description: "Review SO & JD, job grading, serta sistem manajemen kinerja.",
        sort_order: 30,
        created_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        objective_id: objByCode["OBJ-03"].id,
        code: "WS-IR",
        name: "Compensation, Benefits & Industrial Relations",
        description: "Kepatuhan regulasi ketenagakerjaan, BPJS, PKWT, dan Peraturan Perusahaan.",
        sort_order: 40,
        created_by: team.head,
      },
    ])
    .select("*");
  if (wsErr) throw wsErr;

  const wsByCode = Object.fromEntries(workstreams.map((w) => [w.code, w]));

  // 5. Approved Annual Programs
  const { data: programs, error: progErr } = await supabase
    .from("hc_programs")
    .insert([
      {
        planning_year_id: yearRow.id,
        workstream_id: wsByCode["WS-TA"].id,
        code: "PRG-2026-01",
        title: "Rekrutmen Posisi Strategis & Engineer Proyek Energi",
        description:
          "Pemenuhan tenaga ahli teknik, project engineer, dan supervisor operasional sepanjang 2026.",
        deliverables: [
          "SOP & SLA Rekrutmen 2026",
          "Pemenuhan 18 posisi kritikal",
          "Program Onboarding 90 Hari",
        ],
        start_date: "2026-01-05",
        end_date: "2026-12-20",
        approval_status: "approved_locked",
        review_note: "Disetujui sesuai proyeksi manpower plan 2026.",
        reviewed_by: team.head,
        reviewed_at: "2026-01-04T10:00:00.000Z",
        created_by: team.supervisor,
        updated_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        workstream_id: wsByCode["WS-LD"].id,
        code: "PRG-2026-02",
        title: "Reethau Leadership & Technical HSE Academy",
        description:
          "Pelatihan kepemimpinan untuk manager/supervisor dan sertifikasi K3/HSE wajib bagi tim lapangan.",
        deliverables: [
          "Kurikulum Leadership Batch 1 & 2",
          "Sertifikasi AK3U & Technical HSE",
          "Evaluasi efektivitas pelatihan level 1-3",
        ],
        start_date: "2026-01-15",
        end_date: "2026-11-30",
        approval_status: "approved_locked",
        review_note: "Prioritaskan sertifikasi HSE sebelum proyek lapangan Q2.",
        reviewed_by: team.head,
        reviewed_at: "2026-01-04T10:15:00.000Z",
        created_by: team.supervisor,
        updated_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        workstream_id: wsByCode["WS-OD"].id,
        code: "PRG-2026-03",
        title: "Review Struktur Organisasi, Job Description & KPI Alignment",
        description:
          "Pemutakhiran seluruh Job Description berbasis Mercer IPE dan penyelarasan KPI lintas divisi.",
        deliverables: [
          "100% JD aktif tervalidasi",
          "Matriks Job Grading 2026",
          "Kalibrasi KPI Semester 1 & 2",
        ],
        start_date: "2026-01-10",
        end_date: "2026-10-31",
        approval_status: "approved_locked",
        review_note: "Terintegrasi dengan modul SO & JD.",
        reviewed_by: team.head,
        reviewed_at: "2026-01-04T10:25:00.000Z",
        created_by: team.supervisor,
        updated_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        workstream_id: wsByCode["WS-IR"].id,
        code: "PRG-2026-04",
        title: "Audit Kepatuhan Ketenagakerjaan & Pembaruan Peraturan Perusahaan",
        description:
          "Audit kontrak kerja PKWT/PKWTT, kepesertaan BPJS, dan pengesahan Peraturan Perusahaan periode baru.",
        deliverables: [
          "Laporan Audit Kepatuhan 100%",
          "Draft & Sosialisasi Peraturan Perusahaan",
          "Pengesahan Disnaker",
        ],
        start_date: "2026-02-01",
        end_date: "2026-09-30",
        approval_status: "approved_locked",
        review_note: "Pastikan zero finding pada audit kepatuhan.",
        reviewed_by: team.head,
        reviewed_at: "2026-01-04T10:40:00.000Z",
        created_by: team.supervisor,
        updated_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        workstream_id: wsByCode["WS-TA"].id,
        code: "PRG-2026-05",
        title: "Program Employee Engagement & Retention Survey",
        description:
          "Survei keterikatan karyawan, focus group discussion, dan program tindak lanjut retensi.",
        deliverables: [
          "Laporan Hasil Engagement Survey",
          "Action Plan Retensi per Divisi",
          "Townhall & Feedback Session",
        ],
        start_date: "2026-02-01",
        end_date: "2026-12-15",
        approval_status: "approved_locked",
        review_note: "Target partisipasi minimal 90% karyawan aktif.",
        reviewed_by: team.head,
        reviewed_at: "2026-01-04T10:50:00.000Z",
        created_by: team.supervisor,
        updated_by: team.head,
      },
    ])
    .select("*");
  if (progErr) throw progErr;

  const progByCode = Object.fromEntries(programs.map((p) => [p.code, p]));
  console.log("3. Objectives (3), Workstreams (4), dan Approved Programs (5) dibuat.");

  // 6. Program KPIs (Monthly & Annual mix, covering On Track / At Risk / Critical)
  const { data: kpis, error: kpiErr } = await supabase
    .from("hc_program_kpis")
    .insert([
      {
        program_id: progByCode["PRG-2026-01"].id,
        name: "Fulfillment Rate Posisi Kritis",
        tracking_frequency: "monthly",
        unit: "%",
        target_value: 100,
        actual_value: 100,
        achievement_pct: 100,
        performance_status: "on_track",
      },
      {
        program_id: progByCode["PRG-2026-01"].id,
        name: "Ketepatan Waktu Onboarding 90 Hari",
        tracking_frequency: "monthly",
        unit: "%",
        target_value: 95,
        actual_value: 95,
        achievement_pct: 100,
        performance_status: "on_track",
      },
      {
        program_id: progByCode["PRG-2026-02"].id,
        name: "Realisasi Jam Pelatihan Teknis & HSE",
        tracking_frequency: "annual",
        unit: "jam",
        target_value: 1200,
        actual_value: 240,
        achievement_pct: 80,
        performance_status: "at_risk",
      },
      {
        program_id: progByCode["PRG-2026-02"].id,
        name: "Skor Kepuasan Leadership Training",
        tracking_frequency: "monthly",
        unit: "%",
        target_value: 85,
        actual_value: 88,
        achievement_pct: 103.53,
        performance_status: "on_track",
      },
      {
        program_id: progByCode["PRG-2026-03"].id,
        name: "Kelengkapan Job Description Tervalidasi",
        tracking_frequency: "annual",
        unit: "%",
        target_value: 100,
        actual_value: 25,
        achievement_pct: 100,
        performance_status: "on_track",
      },
      {
        program_id: progByCode["PRG-2026-03"].id,
        name: "Tingkat Penyelesaian Kalibrasi KPI Divisi",
        tracking_frequency: "monthly",
        unit: "%",
        target_value: 100,
        actual_value: 78,
        achievement_pct: 78,
        performance_status: "at_risk",
      },
      {
        program_id: progByCode["PRG-2026-04"].id,
        name: "Kepatuhan Dokumen PKWT & BPJS",
        tracking_frequency: "monthly",
        unit: "%",
        target_value: 100,
        actual_value: 100,
        achievement_pct: 100,
        performance_status: "on_track",
      },
      {
        program_id: progByCode["PRG-2026-05"].id,
        name: "Partisipasi Employee Engagement Survey",
        tracking_frequency: "annual",
        unit: "%",
        target_value: 90,
        actual_value: 12,
        achievement_pct: 53.33,
        performance_status: "critical",
      },
    ])
    .select("*");
  if (kpiErr) throw kpiErr;

  const kpiByName = Object.fromEntries(kpis.map((k) => [k.name, k]));

  // Monthly KPI entries for Jan (1), Feb (2), Mar (3)
  const kpiEntries = [
    // Month 1 (Jan)
    {
      kpi_id: kpiByName["Fulfillment Rate Posisi Kritis"].id,
      month: 1,
      target_value: 100,
      actual_value: 100,
      achievement_pct: 100,
      performance_status: "on_track",
      notes: "Seluruh posisi target Januari terpenuhi.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Realisasi Jam Pelatihan Teknis & HSE"].id,
      month: 1,
      target_value: 100,
      actual_value: 90,
      achievement_pct: 90,
      performance_status: "at_risk",
      notes: "Vendor HSE baru terkonfirmasi minggu ke-3 Januari.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Kelengkapan Job Description Tervalidasi"].id,
      month: 1,
      target_value: 8.33,
      actual_value: 10,
      achievement_pct: 120.05,
      performance_status: "on_track",
      notes: "Review JD Divisi Operasi selesai lebih cepat.",
      updated_by: team.supervisor,
    },
    // Month 2 (Feb)
    {
      kpi_id: kpiByName["Fulfillment Rate Posisi Kritis"].id,
      month: 2,
      target_value: 100,
      actual_value: 85,
      achievement_pct: 85,
      performance_status: "at_risk",
      notes: "1 kandidat Senior Engineer mundur saat offering.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Realisasi Jam Pelatihan Teknis & HSE"].id,
      month: 2,
      target_value: 200,
      actual_value: 165,
      achievement_pct: 82.5,
      performance_status: "at_risk",
      notes: "Jadwal batch 1 bergeser karena aktivitas site.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Kepatuhan Dokumen PKWT & BPJS"].id,
      month: 2,
      target_value: 100,
      actual_value: 100,
      achievement_pct: 100,
      performance_status: "on_track",
      notes: "Audit internal Februari zero finding.",
      updated_by: team.supervisor,
    },
    // Month 3 (Mar)
    {
      kpi_id: kpiByName["Fulfillment Rate Posisi Kritis"].id,
      month: 3,
      target_value: 100,
      actual_value: 100,
      achievement_pct: 100,
      performance_status: "on_track",
      notes: "Seluruh 4 posisi kritis Q1 berhasil terisi.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Ketepatan Waktu Onboarding 90 Hari"].id,
      month: 3,
      target_value: 95,
      actual_value: 95,
      achievement_pct: 100,
      performance_status: "on_track",
      notes: "Onboarding karyawan baru berjalan sesuai jadwal.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Realisasi Jam Pelatihan Teknis & HSE"].id,
      month: 3,
      target_value: 300,
      actual_value: 240,
      achievement_pct: 80,
      performance_status: "at_risk",
      notes: "Perlu akselerasi 2 batch tambahan di Q2.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Skor Kepuasan Leadership Training"].id,
      month: 3,
      target_value: 85,
      actual_value: 88,
      achievement_pct: 103.53,
      performance_status: "on_track",
      notes: "Feedback peserta sangat positif.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Kelengkapan Job Description Tervalidasi"].id,
      month: 3,
      target_value: 25,
      actual_value: 25,
      achievement_pct: 100,
      performance_status: "on_track",
      notes: "25% target tahunan tercapai di Q1.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Tingkat Penyelesaian Kalibrasi KPI Divisi"].id,
      month: 3,
      target_value: 100,
      actual_value: 78,
      achievement_pct: 78,
      performance_status: "at_risk",
      notes: "2 divisi masih finalisasi bobot KPI.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Kepatuhan Dokumen PKWT & BPJS"].id,
      month: 3,
      target_value: 100,
      actual_value: 100,
      achievement_pct: 100,
      performance_status: "on_track",
      notes: "100% patuh regulasi ketenagakerjaan.",
      updated_by: team.supervisor,
    },
    {
      kpi_id: kpiByName["Partisipasi Employee Engagement Survey"].id,
      month: 3,
      target_value: 22.5,
      actual_value: 12,
      achievement_pct: 53.33,
      performance_status: "critical",
      notes: "Responden lapangan masih sangat rendah, perlu eskalasi ke HC Head.",
      updated_by: team.supervisor,
    },
  ];

  const { error: entriesErr } = await supabase
    .from("hc_kpi_monthly_entries")
    .insert(kpiEntries);
  if (entriesErr) throw entriesErr;

  // 7. Monthly Plans (Jan-Mar Published, Apr Submitted, May Draft)
  const { data: monthlyPlans, error: mpErr } = await supabase
    .from("hc_monthly_plans")
    .insert([
      {
        planning_year_id: yearRow.id,
        month: 1,
        title: "HC Monthly Work Plan — Januari 2026",
        previous_month_notes: "Awal tahun perencanaan, mengacu penuh pada baseline Annual Plan 2026.",
        monthly_priorities: [
          "Kick-off rekrutmen posisi engineer proyek energi",
          "Finalisasi vendor pelatihan HSE & Leadership",
          "Pemetaan ulang struktur & JD Divisi Operasi",
        ],
        kpi_budget_confirmed: true,
        kpi_budget_notes: "Kebutuhan anggaran Januari telah sesuai baseline Annual Work Plan.",
        status: "published",
        review_note: "Disetujui untuk eksekusi Januari.",
        reviewed_by: team.head,
        reviewed_at: "2026-01-06T09:00:00.000Z",
        published_by: team.head,
        published_at: "2026-01-06T09:00:00.000Z",
        created_by: team.supervisor,
        updated_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        month: 2,
        title: "HC Monthly Work Plan — Februari 2026",
        previous_month_notes: "Perlu percepatan jadwal vendor HSE yang sempat tertunda di Januari.",
        monthly_priorities: [
          "Interview user & offering kandidat Project Engineer",
          "Pelaksanaan Leadership Academy Batch 1",
          "Audit kepatuhan dokumen PKWT & BPJS Q1",
        ],
        kpi_budget_confirmed: true,
        kpi_budget_notes: "Alokasi budget Februari terkonfirmasi.",
        status: "published",
        review_note: "Siap dijalankan.",
        reviewed_by: team.head,
        reviewed_at: "2026-02-02T08:30:00.000Z",
        published_by: team.head,
        published_at: "2026-02-02T08:30:00.000Z",
        created_by: team.supervisor,
        updated_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        month: 3,
        title: "HC Monthly Work Plan — Maret 2026",
        previous_month_notes: "Fokus penutupan gap rekrutmen Februari & penutupan Q1.",
        monthly_priorities: [
          "Onboarding batch Q1 dan penutupan posisi kritis",
          "Pelaksanaan Technical HSE Certification Batch 1",
          "Peluncuran Employee Engagement Survey 2026",
        ],
        kpi_budget_confirmed: true,
        kpi_budget_notes: "Anggaran Q1 terkendali di bawah pagu.",
        status: "published",
        review_note: "Disetujui & dipublikasikan.",
        reviewed_by: team.head,
        reviewed_at: "2026-03-02T09:15:00.000Z",
        published_by: team.head,
        published_at: "2026-03-02T09:15:00.000Z",
        created_by: team.supervisor,
        updated_by: team.head,
      },
      {
        planning_year_id: yearRow.id,
        month: 4,
        title: "HC Monthly Work Plan — April 2026",
        previous_month_notes:
          "Perlu recovery action untuk jam pelatihan HSE (At Risk) dan eskalasi partisipasi Engagement Survey (Critical).",
        monthly_priorities: [
          "Akselerasi partisipasi Engagement Survey di seluruh site lapangan",
          "Pelaksanaan Technical HSE Batch 2 untuk menutup gap jam pelatihan",
          "Finalisasi kalibrasi KPI 2 divisi tersisa",
          "Penyusunan draft pembaruan Peraturan Perusahaan 2026",
        ],
        kpi_budget_confirmed: true,
        kpi_budget_notes:
          "Total budget aktivitas April sesuai pagu Q2 dan sudah mencakup kebutuhan sosialisasi survey.",
        status: "submitted",
        created_by: team.supervisor,
        updated_by: team.supervisor,
      },
      {
        planning_year_id: yearRow.id,
        month: 5,
        title: "HC Monthly Work Plan — Mei 2026",
        previous_month_notes: "Menunggu hasil evaluasi April.",
        monthly_priorities: [
          "Analisis hasil Engagement Survey & penyusunan Action Plan",
          "Leadership Development Batch 2",
        ],
        kpi_budget_confirmed: false,
        status: "draft",
        created_by: team.supervisor,
        updated_by: team.supervisor,
      },
    ])
    .select("*");
  if (mpErr) throw mpErr;

  const mpByMonth = Object.fromEntries(monthlyPlans.map((m) => [m.month, m]));

  // Link Selected Approved Programs & Milestones to Monthly Plans (Mar & Apr)
  const { error: mppErr } = await supabase.from("hc_monthly_plan_programs").insert([
    {
      monthly_plan_id: mpByMonth[3].id,
      program_id: progByCode["PRG-2026-01"].id,
      milestones: ["4 posisi kritis terisi", "Onboarding batch Q1 selesai"],
      budget_allocation: 28000000,
      kpi_focus_notes: "Fulfillment rate 100% di akhir Q1.",
    },
    {
      monthly_plan_id: mpByMonth[3].id,
      program_id: progByCode["PRG-2026-02"].id,
      milestones: ["Pelaksanaan HSE Batch 1 untuk 20 teknisi"],
      budget_allocation: 45000000,
      kpi_focus_notes: "Kejar target YTD pro-rata 300 jam pelatihan.",
    },
    {
      monthly_plan_id: mpByMonth[4].id,
      program_id: progByCode["PRG-2026-02"].id,
      milestones: ["Pelaksanaan HSE Batch 2", "Evaluasi efektivitas Batch 1"],
      budget_allocation: 42000000,
      kpi_focus_notes: "Tutup deviasi At Risk jam pelatihan HSE.",
    },
    {
      monthly_plan_id: mpByMonth[4].id,
      program_id: progByCode["PRG-2026-03"].id,
      milestones: ["Finalisasi kalibrasi KPI Divisi Operasi & Keuangan"],
      budget_allocation: 12000000,
      kpi_focus_notes: "Capai 100% kalibrasi KPI divisi.",
    },
    {
      monthly_plan_id: mpByMonth[4].id,
      program_id: progByCode["PRG-2026-04"].id,
      milestones: ["Draft final Peraturan Perusahaan selesai direview legal"],
      budget_allocation: 15000000,
      kpi_focus_notes: "Zero finding kepatuhan dokumen ketenagakerjaan.",
    },
    {
      monthly_plan_id: mpByMonth[4].id,
      program_id: progByCode["PRG-2026-05"].id,
      milestones: ["Sosialisasi & FGD Engagement Survey di seluruh site"],
      budget_allocation: 18000000,
      kpi_focus_notes: "Angkat partisipasi survey dari 12% menjadi minimal 65% di April.",
    },
  ]);
  if (mppErr) throw mppErr;
  console.log("4. Monthly Plans (Jan–Mei) & Program Milestones dibuat.");

  // 8. Activities (10 items with diverse statuses, per-activity budget, internal HC PICs)
  const { data: activities, error: actErr } = await supabase
    .from("hc_activities")
    .insert([
      {
        program_id: progByCode["PRG-2026-01"].id,
        monthly_plan_id: mpByMonth[1].id,
        title: "Penyusunan SLA Rekrutmen & Sourcing Portal Lowongan 2026",
        description: "Pembaruan alur seleksi kandidat dan aktivasi kanal sourcing engineer.",
        pic_profile_id: team.picTa,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-01-06",
        due_date: "2026-01-25",
        weight: 20,
        budget_plan: 15000000,
        budget_actual: 14200000,
        progress_pct: 100,
        status: "completed",
        last_validation_note: "SLA dan kontrak job portal tervalidasi lengkap.",
        validated_by: team.supervisor,
        validated_at: "2026-01-26T10:00:00.000Z",
      },
      {
        program_id: progByCode["PRG-2026-01"].id,
        monthly_plan_id: mpByMonth[3].id,
        title: "Rekrutmen & Onboarding 4 Posisi Project Engineer Q1",
        description: "Seleksi akhir, medical check-up, offering, dan orientasi 90 hari.",
        pic_profile_id: team.picTa,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-02-01",
        due_date: "2026-03-28",
        weight: 40,
        budget_plan: 28000000,
        budget_actual: 26500000,
        progress_pct: 100,
        status: "completed",
        last_validation_note: "Seluruh 4 engineer sudah bergabung dan mengikuti induksi.",
        validated_by: team.supervisor,
        validated_at: "2026-03-29T14:20:00.000Z",
      },
      {
        program_id: progByCode["PRG-2026-02"].id,
        monthly_plan_id: mpByMonth[2].id,
        title: "Pelaksanaan Reethau Leadership Academy Batch 1",
        description: "Workshop kepemimpinan 2 hari untuk 24 Supervisor & Manager.",
        pic_profile_id: team.picLd,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-02-10",
        due_date: "2026-02-27",
        weight: 35,
        budget_plan: 55000000,
        budget_actual: 52800000,
        progress_pct: 100,
        status: "completed",
        last_validation_note: "Daftar hadir, dokumentasi foto, dan laporan evaluasi lengkap.",
        validated_by: team.head,
        validated_at: "2026-03-01T11:00:00.000Z",
      },
      {
        program_id: progByCode["PRG-2026-02"].id,
        monthly_plan_id: mpByMonth[3].id,
        title: "Sertifikasi Technical HSE & K3 Lapangan Batch 1",
        description: "Sertifikasi K3 wajib untuk 20 teknisi operasional pembangkit.",
        pic_profile_id: team.picLd,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-03-05",
        due_date: "2026-04-15",
        weight: 35,
        budget_plan: 45000000,
        budget_actual: 28000000,
        progress_pct: 65,
        status: "submitted_for_validation",
      },
      {
        program_id: progByCode["PRG-2026-03"].id,
        monthly_plan_id: mpByMonth[3].id,
        title: "Validasi Job Description & Evaluasi Jabatan Divisi Operasi",
        description: "Review JD eksisting dan penyelarasan level Mercer IPE.",
        pic_profile_id: team.picLd,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-02-05",
        due_date: "2026-03-30",
        weight: 50,
        budget_plan: 18000000,
        budget_actual: 12500000,
        progress_pct: 75,
        status: "in_progress",
        last_validation_note: "Progres 75% disetujui, lanjutkan finalisasi 4 jabatan tersisa.",
        validated_by: team.supervisor,
        validated_at: "2026-03-25T15:00:00.000Z",
      },
      {
        program_id: progByCode["PRG-2026-03"].id,
        monthly_plan_id: mpByMonth[4].id,
        title: "Kalibrasi KPI Lintas Divisi Semester 1",
        description: "Sesi kalibrasi target dan bobot KPI bersama seluruh Kepala Divisi.",
        pic_profile_id: team.picLd,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-03-15",
        due_date: "2026-04-20",
        weight: 50,
        budget_plan: 12000000,
        budget_actual: 6000000,
        progress_pct: 60,
        status: "submitted_for_validation",
      },
      {
        program_id: progByCode["PRG-2026-04"].id,
        monthly_plan_id: mpByMonth[2].id,
        title: "Audit Kepatuhan Kontrak PKWT & Kepesertaan BPJS Q1",
        description: "Pemeriksaan kelengkapan administrasi kontrak kerja dan iuran BPJS.",
        pic_profile_id: team.picIr,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-02-03",
        due_date: "2026-03-20",
        weight: 50,
        budget_plan: 10000000,
        budget_actual: 8500000,
        progress_pct: 85,
        status: "in_progress",
        last_validation_note: "Data audit sudah 85%, lengkapi lampiran berita acara BPJS.",
        validated_by: team.supervisor,
        validated_at: "2026-03-21T11:30:00.000Z",
      },
      {
        program_id: progByCode["PRG-2026-04"].id,
        monthly_plan_id: mpByMonth[4].id,
        title: "Penyusunan Draft Pembaruan Peraturan Perusahaan 2026–2028",
        description: "Review pasal-pasal ketenagakerjaan bersama tim Legal dan perwakilan karyawan.",
        pic_profile_id: team.picIr,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-04-01",
        due_date: "2026-04-28",
        weight: 50,
        budget_plan: 15000000,
        budget_actual: 0,
        progress_pct: 0,
        status: "not_started",
      },
      {
        program_id: progByCode["PRG-2026-05"].id,
        monthly_plan_id: mpByMonth[3].id,
        title: "Distribusi & Pengumpulan Responden Employee Engagement Survey",
        description: "Penyebaran kuesioner digital & kertas untuk karyawan kantor pusat dan site.",
        pic_profile_id: team.picTa,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-03-01",
        due_date: "2026-04-10",
        weight: 50,
        budget_plan: 18000000,
        budget_actual: 4500000,
        progress_pct: 25,
        status: "needs_correction",
        last_validation_note:
          "Bukti rekap responden Excel belum menyertakan rincian per site lapangan. Mohon perbarui lampiran.",
        validated_by: team.supervisor,
        validated_at: "2026-03-28T16:00:00.000Z",
      },
      {
        program_id: progByCode["PRG-2026-05"].id,
        monthly_plan_id: mpByMonth[4].id,
        title: "Focus Group Discussion (FGD) Retensi Karyawan Site Lapangan",
        description: "Sesi FGD langsung bersama perwakilan karyawan proyek untuk menggali masukan retensi.",
        pic_profile_id: team.picTa,
        supervisor_profile_id: team.supervisor,
        start_date: "2026-04-12",
        due_date: "2026-04-30",
        weight: 50,
        budget_plan: 22000000,
        budget_actual: 0,
        progress_pct: 0,
        status: "not_started",
      },
    ])
    .select("*");
  if (actErr) throw actErr;

  const actByTitle = Object.fromEntries(activities.map((a) => [a.title, a]));

  // 9. Activity Updates (2 Pending for Validation Queue + 2 Historical Approved/Returned)
  const { error: updErr } = await supabase.from("hc_activity_updates").insert([
    {
      activity_id:
        actByTitle["Sertifikasi Technical HSE & K3 Lapangan Batch 1"].id,
      submitted_by: team.picLd,
      reported_progress_pct: 85,
      reported_budget_actual: 36500000,
      progress_note:
        "17 dari 20 teknisi telah menyelesaikan ujian sertifikasi HSE Batch 1. Sisa 3 peserta dijadwalkan ujian susulan minggu depan.",
      validation_status: "pending",
    },
    {
      activity_id: actByTitle["Kalibrasi KPI Lintas Divisi Semester 1"].id,
      submitted_by: team.picLd,
      reported_progress_pct: 90,
      reported_budget_actual: 9800000,
      progress_note:
        "Kalibrasi KPI untuk 6 dari 7 divisi sudah ditandatangani Kepala Divisi. Tinggal finalisasi 1 divisi pendukung.",
      validation_status: "pending",
    },
    {
      activity_id:
        actByTitle["Distribusi & Pengumpulan Responden Employee Engagement Survey"]
          .id,
      submitted_by: team.picTa,
      reported_progress_pct: 35,
      reported_budget_actual: 5200000,
      progress_note:
        "Kuesioner telah disebar ke kantor pusat dan 2 site proyek, tingkat pengisian masih bertahap.",
      validation_status: "returned",
      validated_by: team.supervisor,
      validated_at: "2026-03-28T16:00:00.000Z",
      validation_note:
        "Bukti rekap responden Excel belum menyertakan rincian per site lapangan. Mohon perbarui lampiran.",
    },
    {
      activity_id:
        actByTitle["Pelaksanaan Reethau Leadership Academy Batch 1"].id,
      submitted_by: team.picLd,
      reported_progress_pct: 100,
      reported_budget_actual: 52800000,
      progress_note:
        "Pelatihan Leadership Batch 1 selesai 100% diikuti 24 peserta dengan skor evaluasi rata-rata 88%.",
      validation_status: "approved",
      validated_by: team.head,
      validated_at: "2026-03-01T11:00:00.000Z",
      validation_note:
        "Daftar hadir, dokumentasi foto, dan laporan evaluasi lengkap.",
    },
  ]);
  if (updErr) throw updErr;

  // Recalculate rollups for all 5 programs
  for (const prog of programs) {
    const { error: rpcErr } = await supabase.rpc("recalculate_hc_program_rollups", {
      p_program_id: prog.id,
    });
    if (rpcErr) throw rpcErr;
  }
  console.log("5. Aktivitas (10), Update Progres (2 pending, 1 returned, 1 approved), dan Rollup Program selesai.");

  // 10. Monthly Reviews (Jan, Feb, Mar)
  const { data: reviews, error: revErr } = await supabase
    .from("hc_monthly_reviews")
    .insert([
      {
        planning_year_id: yearRow.id,
        month: 1,
        summary:
          "Bulan Januari berjalan baik untuk rekrutmen dan pemetaan JD. Terdapat sedikit pergeseran jadwal pelatihan HSE karena finalisasi vendor.",
        deviations_notes:
          "Jam pelatihan teknis HSE berada di 90% target bulan pertama (At Risk).",
        overall_status: "at_risk",
        reviewed_by: team.head,
        reviewed_at: "2026-01-31T16:00:00.000Z",
      },
      {
        planning_year_id: yearRow.id,
        month: 2,
        summary:
          "Leadership Academy Batch 1 dan audit kepatuhan PKWT berjalan On Track. Rekrutmen 1 posisi Senior Engineer perlu pipeline cadangan.",
        deviations_notes:
          "Fulfillment rate Februari 85% dan YTD jam pelatihan HSE 82.5% (At Risk).",
        overall_status: "at_risk",
        reviewed_by: team.head,
        reviewed_at: "2026-02-28T16:00:00.000Z",
      },
      {
        planning_year_id: yearRow.id,
        month: 3,
        summary:
          "Mayoritas KPI Q1 (5 dari 8 KPI) mencapai On Track termasuk pemenuhan posisi kritis dan kepatuhan ketenagakerjaan. Namun partisipasi Engagement Survey berada pada status Critical (53.3%) dan membutuhkan intervensi langsung HC Head.",
        deviations_notes:
          "1) Partisipasi Engagement Survey Critical (53.3% vs target pro-rata). 2) Jam pelatihan HSE (80%) & Kalibrasi KPI Divisi (78%) berstatus At Risk.",
        overall_status: "critical",
        reviewed_by: team.head,
        reviewed_at: "2026-03-31T16:30:00.000Z",
      },
    ])
    .select("*");
  if (revErr) throw revErr;

  const revByMonth = Object.fromEntries(reviews.map((r) => [r.month, r]));

  // 11. Corrective Actions (Recovery + Escalation + Closed)
  const { error: caErr } = await supabase.from("hc_corrective_actions").insert([
    {
      planning_year_id: yearRow.id,
      monthly_review_id: revByMonth[3].id,
      program_id: progByCode["PRG-2026-05"].id,
      kpi_id: kpiByName["Partisipasi Employee Engagement Survey"].id,
      action_type: "escalation",
      trigger_status: "critical",
      issue_description:
        "Partisipasi Employee Engagement Survey karyawan site lapangan baru mencapai 12% (53,33% dari target pro-rata Q1).",
      action_plan:
        "HC Head mengeluarkan surat edaran resmi bersama Kepala Site dan menjadwalkan sesi pengisian serentak saat toolbox meeting.",
      owner_profile_id: team.picTa,
      deadline: "2026-04-18",
      status: "escalated",
      escalated_to_hc_head: true,
      created_by: team.supervisor,
    },
    {
      planning_year_id: yearRow.id,
      monthly_review_id: revByMonth[3].id,
      program_id: progByCode["PRG-2026-02"].id,
      kpi_id: kpiByName["Realisasi Jam Pelatihan Teknis & HSE"].id,
      action_type: "recovery",
      trigger_status: "at_risk",
      issue_description:
        "Realisasi YTD jam pelatihan HSE baru 240 jam dari target pro-rata 300 jam (80%).",
      action_plan:
        "Menambah 1 batch pelatihan HSE onsite di minggu ke-3 April untuk 25 teknisi operasional.",
      owner_profile_id: team.picLd,
      deadline: "2026-04-25",
      status: "in_progress",
      escalated_to_hc_head: false,
      created_by: team.supervisor,
    },
    {
      planning_year_id: yearRow.id,
      monthly_review_id: revByMonth[2].id,
      program_id: progByCode["PRG-2026-01"].id,
      kpi_id: kpiByName["Fulfillment Rate Posisi Kritis"].id,
      action_type: "recovery",
      trigger_status: "at_risk",
      issue_description:
        "1 kandidat Senior Project Engineer mengundurkan diri saat tahap offering Februari.",
      action_plan:
        "Aktivasi kandidat cadangan #2 dan percepatan interview panel dalam 5 hari kerja.",
      owner_profile_id: team.picTa,
      deadline: "2026-03-15",
      status: "closed",
      escalated_to_hc_head: false,
      resolution_note:
        "Kandidat pengganti telah menandatangani offering letter dan mulai bekerja 23 Maret 2026.",
      closed_by: team.head,
      closed_at: "2026-03-14T15:00:00.000Z",
      created_by: team.supervisor,
    },
  ]);
  if (caErr) throw caErr;

  // 12. Quarterly Strategic Review Q1 2026
  const { error: qrErr } = await supabase.from("hc_quarterly_reviews").insert({
    planning_year_id: yearRow.id,
    quarter: 1,
    strategic_summary:
      "Kinerja Q1 2026 menunjukkan fondasi kuat pada pemenuhan talenta strategis (100%), Leadership Academy Batch 1 (skor 88%), dan kepatuhan ketenagakerjaan (100%). Serapan anggaran Q1 sangat efisien dibandingkan pagu.",
    priority_updates:
      "Prioritas Q2 difokuskan pada pemulihan partisipasi Engagement Survey di seluruh site proyek serta akselerasi sertifikasi Technical HSE sebelum puncak proyek konstruksi semester 2.",
    next_cycle_notes:
      "Untuk perencanaan tahun 2027, jadwal vendor sertifikasi HSE perlu dikunci sejak November tahun sebelumnya agar eksekusi Januari tidak bergeser.",
    reviewed_by: team.head,
    reviewed_at: "2026-04-01T10:00:00.000Z",
  });
  if (qrErr) throw qrErr;

  // 13. Audit Logs
  await supabase.from("hc_audit_logs").insert([
    {
      planning_year_id: yearRow.id,
      entity_type: "planning_year",
      entity_id: yearRow.id,
      action: "lock_planning_year",
      note: "Seluruh 5 program tahunan 2026 telah disetujui dan dikunci sebagai baseline resmi.",
      metadata: { year: 2026, program_count: 5 },
      actor_profile_id: team.head,
    },
    {
      planning_year_id: yearRow.id,
      entity_type: "monthly_plan",
      entity_id: mpByMonth[3].id,
      action: "publish_monthly_plan",
      note: "Monthly Work Plan Maret 2026 disetujui dan dipublikasikan.",
      metadata: { month: 3 },
      actor_profile_id: team.head,
    },
    {
      planning_year_id: yearRow.id,
      entity_type: "monthly_plan",
      entity_id: mpByMonth[4].id,
      action: "submit_monthly_plan",
      note: "Monthly Work Plan April 2026 diajukan untuk review HC Head.",
      metadata: { month: 4 },
      actor_profile_id: team.supervisor,
    },
  ]);

  console.log("6. Monthly Reviews (Jan–Mar), Corrective Actions (3), Quarterly Review (Q1), & Audit Logs selesai.");
  console.log("");
  console.log("=== SELESAI! Akun Demo Tim Internal HC ===");
  console.log(`Password default akun baru: ${DEFAULT_HC_PASSWORD}`);
  console.log("- HC Head       : hc.head@reethau.com");
  console.log("- HC PIC (TA)   : hc.ta@reethau.com (Nadia Putri)");
  console.log("- HC PIC (L&D)  : hc.ld@reethau.com (Dimas Pratama)");
  console.log("- HC PIC (IR)   : hc.ir@reethau.com (Siti Rahmawati)");
  console.log("(HC Head menggunakan akun HC Head aktif yang sudah terdaftar / hc.head@reethau.com)");
}

seedHcDummy().catch((err) => {
  console.error("Seed HC Dummy gagal:", err);
  process.exit(1);
});
