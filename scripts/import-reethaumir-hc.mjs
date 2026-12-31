import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const rawLine of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const sqlPath =
  process.argv[2] ?? path.resolve(process.cwd(), "..", "reethaumir.sql");
if (!fs.existsSync(sqlPath)) {
  console.error(`SQL dump not found: ${sqlPath}`);
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function unescapePgCopy(val) {
  if (val === "\\N") return null;
  return val
    .replace(/\\n/g, "\n")
    .replace(/\\r/g, "\r")
    .replace(/\\t/g, "\t")
    .replace(/\\\\/g, "\\");
}

function parsePgDumpCopy(filePath) {
  const tables = {};
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  let current = null;
  let cols = [];

  for (const line of lines) {
    const start = line.match(/^COPY public\.(\S+)\s*\((.+)\)\s+FROM stdin;$/);
    if (start) {
      current = start[1];
      cols = start[2].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      tables[current] = [];
      continue;
    }
    if (current && line === "\\.") {
      current = null;
      cols = [];
      continue;
    }
    if (current) {
      const parts = line.split("\t");
      const row = {};
      for (let i = 0; i < cols.length; i++) {
        row[cols[i]] = unescapePgCopy(parts[i] ?? "\\N");
      }
      tables[current].push(row);
    }
  }
  return tables;
}

function num(v) {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function dateOnly(v) {
  if (!v) return null;
  const m = String(v).match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function isValidWorkDate(v) {
  const d = dateOnly(v);
  if (!d) return false;
  const year = Number(d.slice(0, 4));
  return year >= 2020 && year <= 2100;
}

function computeKpi(target, actual, direction, onTrackThreshold, atRiskThreshold) {
  if (actual == null) return { gap: null, achievementPct: null, status: null };
  let achievement;
  if (direction === "higher_better") {
    achievement = target === 0 ? (actual >= 0 ? 100 : 0) : (actual / target) * 100;
  } else {
    achievement = actual === 0 ? 200 : (target / actual) * 100;
  }
  achievement = Math.min(Math.max(achievement, 0), 200);
  const status =
    achievement >= onTrackThreshold
      ? "on_track"
      : achievement >= atRiskThreshold
        ? "at_risk"
        : "off_track";
  return {
    gap: Math.round((actual - target) * 100) / 100,
    achievementPct: Math.round(achievement * 100) / 100,
    status,
  };
}

function computeTrend(curr, prev) {
  if (curr == null || prev == null) return "na";
  const delta = curr - prev;
  if (delta > 2) return "improving";
  if (delta < -2) return "worsening";
  return "stable";
}

function toProgramKpiStatus(status) {
  if (status === "on_track") return "on_track";
  if (status === "at_risk") return "at_risk";
  return "critical";
}

function parseAttendance(v) {
  if (v == null) return null;
  const m = String(v).match(/(\d+)/);
  return m ? Number(m[1]) : null;
}

function cleanTypo(v) {
  if (!v) return v;
  return v.replace(/Collaborationijji/g, "Collaboration");
}

function previousMonthPeriod(period) {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

async function ensureDepartment({ code, name, description, parentId }) {
  const { data: existing } = await supabase
    .from("departments")
    .select("id, code, name")
    .eq("code", code)
    .maybeSingle();
  if (existing) return existing.id;

  const { data: created, error } = await supabase
    .from("departments")
    .insert({
      code,
      name,
      unit_type: "divisi",
      parent_id: parentId,
      description: description || null,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Failed creating dept ${code}: ${error.message}`);
  return created.id;
}

async function main() {
  console.log(`Reading dump from ${sqlPath}...`);
  const dump = parsePgDumpCopy(sqlPath);

  // 1. Load live departments & HC profiles
  const { data: liveDepts, error: deptErr } = await supabase
    .from("departments")
    .select("id, code, name, unit_type");
  if (deptErr) throw deptErr;

  const dirDept = liveDepts.find((d) => d.code === "DIR") ?? null;
  const hcDept = liveDepts.find((d) => d.code === "HC") ?? null;

  const deptIdMap = new Map(); // legacy dept id -> supabase dept id
  const deptCodeMap = new Map(); // legacy dept code -> supabase dept id

  for (const d of dump.departments ?? []) {
    if (d.code === "HRD" && hcDept) {
      deptIdMap.set(d.id, hcDept.id);
      deptCodeMap.set(d.code, hcDept.id);
      console.log(`Dept map: ${d.code} (${d.name}) -> existing HC (${hcDept.id})`);
    } else {
      const id = await ensureDepartment({
        code: d.code,
        name: d.name,
        description: d.description,
        parentId: dirDept?.id ?? null,
      });
      deptIdMap.set(d.id, id);
      deptCodeMap.set(d.code, id);
      console.log(`Dept map: ${d.code} (${d.name}) -> ${id}`);
    }
  }

  // 2. Map legacy users to existing HC members
  const { data: hcMembers, error: hmErr } = await supabase
    .from("hc_members")
    .select("profile_id, hc_role, is_active")
    .eq("is_active", true);
  if (hmErr) throw hmErr;
  const { data: profiles, error: pErr } = await supabase
    .from("profiles")
    .select("id, full_name, role");
  if (pErr) throw pErr;

  const profById = new Map(profiles.map((p) => [p.id, p]));
  const hcHead =
    hcMembers.find((m) => m.hc_role === "hc_head")?.profile_id ??
    profiles.find((p) => p.role === "superadmin")?.id ??
    profiles[0]?.id;
  const hcSupervisor =
    hcMembers.find((m) => m.hc_role === "hc_supervisor")?.profile_id ?? hcHead;
  const hcPics = hcMembers
    .filter((m) => m.hc_role === "hc_pic")
    .map((m) => m.profile_id);
  const picA = hcPics[0] ?? hcSupervisor;
  const picB = hcPics[1] ?? hcSupervisor;
  const picC = hcPics[2] ?? hcSupervisor;

  if (!hcHead) throw new Error("No HC Head or profile found in Supabase.");

  const legacyDeptCodeById = new Map(
    (dump.departments ?? []).map((d) => [d.id, d.code])
  );
  const userIdMap = new Map(); // legacy user id -> supabase profile id
  for (const u of dump.users ?? []) {
    const code = legacyDeptCodeById.get(u.department_id);
    let target = picC;
    if (u.role === "admin" || u.role === "director" || u.name === "Ratna Sari" || code === "HRD") {
      target = hcHead;
    } else if (code === "OPS") {
      target = hcSupervisor;
    } else if (code === "FIN") {
      target = picA;
    } else if (code === "IT") {
      target = picB;
    }
    userIdMap.set(u.id, target);
  }
  console.log(
    `User mapping ready: ${userIdMap.size} legacy users -> HC Head (${profById.get(hcHead)?.full_name}), Supervisor (${profById.get(hcSupervisor)?.full_name}), PICs (${hcPics.map((id) => profById.get(id)?.full_name).join(", ")})`
  );

  // 3. Clear old HC dummy data & previous governance imports
  console.log("Clearing old HC dummy data...");
  for (const t of [
    "hc_culture_commitments",
    "hc_culture_cases",
    "hc_culture_sessions",
    "hc_document_approvals",
    "hc_document_versions",
    "hc_documents",
    "hc_action_items",
    "hc_work_plans",
    "hc_kpi_monitoring",
    "hc_kpis",
    "hc_corrective_actions",
    "hc_quarterly_reviews",
    "hc_monthly_reviews",
    "hc_activity_evidences",
    "hc_activity_updates",
    "hc_activities",
    "hc_monthly_plan_programs",
    "hc_monthly_plans",
    "hc_kpi_monthly_entries",
    "hc_program_kpis",
    "hc_programs",
    "hc_workstreams",
    "hc_objectives",
    "hc_audit_logs",
    "hc_planning_years",
  ]) {
    const { error } = await supabase.from(t).delete().neq("id", "00000000-0000-0000-0000-000000000000");
    if (error) throw new Error(`Failed clearing ${t}: ${error.message}`);
  }

  // 4. Master data: KPI units & Document categories
  for (const u of dump.kpi_units ?? []) {
    await supabase.from("hc_kpi_units").upsert(
      {
        name: u.name,
        symbol: u.symbol ?? u.name,
        description: u.description,
        is_active: u.is_active !== "f",
      },
      { onConflict: "name" }
    );
  }
  const catMap = new Map();
  for (const c of dump.document_categories ?? []) {
    const { data: cat } = await supabase
      .from("hc_document_categories")
      .upsert(
        { name: c.name, description: c.description, is_active: c.is_active !== "f" },
        { onConflict: "name" }
      )
      .select("id, name")
      .single();
    if (cat) catMap.set(cat.name, cat.id);
  }
  console.log(`Synced ${(dump.kpi_units ?? []).length} KPI units and ${catMap.size} doc categories.`);

  // 5. Governance KPIs & Monitoring entries
  const kpiIdMap = new Map();
  const kpiMetaMap = new Map();
  for (const k of dump.kpi_metrics ?? []) {
    const target = num(k.target_value) ?? 0;
    const actual = num(k.actual_value);
    const onTrack = num(k.on_track_threshold) ?? 100;
    const atRisk = num(k.at_risk_threshold) ?? 80;
    const direction = k.direction === "lower_better" ? "lower_better" : "higher_better";
    const c = computeKpi(target, actual, direction, onTrack, atRisk);

    const { data: inserted, error } = await supabase
      .from("hc_kpis")
      .insert({
        code: k.code,
        name: k.name,
        department_id: deptIdMap.get(k.department_id),
        owner_profile_id: userIdMap.get(k.owner_id) ?? hcHead,
        unit: k.unit || "%",
        period: k.period || "monthly",
        direction,
        target_value: target,
        actual_value: actual,
        gap_value: c.gap,
        achievement_pct: c.achievementPct,
        status: c.status,
        weight_pct: num(k.weight_pct),
        on_track_threshold: onTrack,
        at_risk_threshold: atRisk,
        critical_rule: k.critical_rule,
        data_frequency: k.data_frequency,
        formula_notes: k.formula_notes,
        notes: k.notes,
        is_active: true,
        created_by: hcHead,
      })
      .select("id")
      .single();
    if (error) throw new Error(`Failed inserting KPI ${k.code}: ${error.message}`);
    kpiIdMap.set(k.id, inserted.id);
    kpiMetaMap.set(k.id, { ...k, target, direction, onTrack, atRisk });
  }

  // Group monitoring entries by KPI & sort chronologically to compute trend properly
  const monitoringByKpi = new Map();
  for (const e of dump.kpi_monitoring_entries ?? []) {
    const list = monitoringByKpi.get(e.kpi_id) ?? [];
    list.push(e);
    monitoringByKpi.set(e.kpi_id, list);
  }
  let monCount = 0;
  for (const [legacyKpiId, entries] of monitoringByKpi.entries()) {
    entries.sort((a, b) => a.month_period.localeCompare(b.month_period));
    const meta = kpiMetaMap.get(legacyKpiId);
    const achByPeriod = new Map();

    for (const e of entries) {
      const target = num(e.target_value) ?? meta.target;
      const actual = num(e.actual_value);
      const c = computeKpi(target, actual, meta.direction, meta.onTrack, meta.atRisk);
      const prevAch = achByPeriod.get(previousMonthPeriod(e.month_period)) ?? null;
      const trend = computeTrend(c.achievementPct, prevAch);
      if (c.achievementPct != null) achByPeriod.set(e.month_period, c.achievementPct);

      const { error } = await supabase.from("hc_kpi_monitoring").insert({
        kpi_id: kpiIdMap.get(legacyKpiId),
        month_period: e.month_period,
        target_value: target,
        actual_value: actual,
        gap_value: c.gap,
        achievement_pct: c.achievementPct,
        data_status: actual == null ? "no_data" : "recorded",
        status: c.status,
        trend,
        root_cause: e.root_cause,
        risk: e.risk,
        impact: e.impact,
        next_action: e.next_action,
        notes: e.notes,
        prepared_by: userIdMap.get(e.prepared_by_id) ?? hcHead,
        review_date: dateOnly(e.review_date),
      });
      if (error) throw new Error(`Failed inserting monitoring ${e.month_period}: ${error.message}`);
      monCount++;
    }
  }
  console.log(`Imported ${kpiIdMap.size} KPIs and ${monCount} monitoring entries.`);

  // 6. Populate main /hc planning tables from reethaumir.sql data
  const { data: planYear, error: pyErr } = await supabase
    .from("hc_planning_years")
    .insert({
      year: 2026,
      title: "HC Annual Work Plan & Governance 2026 — PT Reethau",
      strategy_summary:
        "Integrasi target KPI departemen (Operations, Finance, Human Capital, IT), rencana kerja bulanan, kontrol dokumen, dan sesi budaya kerja.",
      status: "draft",
      on_track_min_pct: 95,
      at_risk_min_pct: 80,
      created_by: hcHead,
      updated_by: hcHead,
    })
    .select("id")
    .single();
  if (pyErr) throw new Error(`Failed creating hc_planning_years: ${pyErr.message}`);

  const { data: objOps, error: objErr } = await supabase
    .from("hc_objectives")
    .insert({
      planning_year_id: planYear.id,
      code: "OBJ-2026-01",
      title: "Keunggulan Operasional, Keuangan & Kepatuhan K3",
      description: "Memastikan SLA pengiriman, kualitas produksi, tutup buku tepat waktu, dan arus kas sehat.",
      priority: "high",
      sort_order: 10,
      created_by: hcHead,
    })
    .select("id")
    .single();
  if (objErr) throw objErr;

  const { data: objPeople, error: obj2Err } = await supabase
    .from("hc_objectives")
    .insert({
      planning_year_id: planYear.id,
      code: "OBJ-2026-02",
      title: "Penguatan Budaya Kerja & Keandalan Sistem",
      description: "Mendorong partisipasi budaya kerja dan menjaga keandalan sistem informasi perusahaan.",
      priority: "high",
      sort_order: 20,
      created_by: hcHead,
    })
    .select("id")
    .single();
  if (obj2Err) throw obj2Err;

  const programByDeptCode = new Map();
  const wsOrder = { OPS: 10, FIN: 20, HRD: 30, IT: 40 };
  const programTitles = {
    OPS: "Penguatan SLA Pengiriman, Kualitas Packing & K3 Gudang",
    FIN: "Otomatisasi Rekonsiliasi & Pengelolaan Piutang",
    HRD: "Program Penguatan Budaya Kerja REETHAU",
    IT: "Keandalan Sistem, Alerting & Keamanan Aplikasi MIR",
  };

  for (const d of dump.departments ?? []) {
    const objId = d.code === "OPS" || d.code === "FIN" ? objOps.id : objPeople.id;
    const { data: ws, error: wsErr } = await supabase
      .from("hc_workstreams")
      .insert({
        planning_year_id: planYear.id,
        objective_id: objId,
        code: `WS-${d.code}`,
        name: d.code === "HRD" ? "Human Capital & Culture" : d.name,
        description: d.description,
        sort_order: wsOrder[d.code] ?? 50,
        created_by: hcHead,
      })
      .select("id")
      .single();
    if (wsErr) throw wsErr;

    const { data: prg, error: prgErr } = await supabase
      .from("hc_programs")
      .insert({
        planning_year_id: planYear.id,
        workstream_id: ws.id,
        code: `PRG-${d.code}-2026`,
        title: programTitles[d.code] ?? `Program ${d.name} 2026`,
        description: d.description,
        deliverables: [`KPI ${d.code} bulanan`, `Rencana kerja ${d.code}`],
        start_date: "2026-01-01",
        end_date: "2026-12-31",
        approval_status: "approved_locked",
        reviewed_by: hcHead,
        reviewed_at: "2026-12-01T00:00:00Z",
        created_by: hcHead,
        updated_by: hcHead,
      })
      .select("id")
      .single();
    if (prgErr) throw prgErr;
    programByDeptCode.set(d.code, prg.id);
  }

  // Monthly plan for December 2026
  const { data: monthlyPlan, error: mpErr } = await supabase
    .from("hc_monthly_plans")
    .insert({
      planning_year_id: planYear.id,
      month: 12,
      title: "Rencana Kerja Desember 2026 — Lintas Departemen",
      previous_month_notes: "Review pencapaian KPI November 2026 & tindak lanjut kendala vendor, mesin packing, dan piutang.",
      monthly_priorities: [
        "Evaluasi SLA vendor wilayah barat (OTD >= 95%)",
        "Kalibrasi mesin packing lini 2 (Defect <= 2%)",
        "Penagihan piutang >60 hari dan tutup buku H+5",
        "Culture Session rotasi divisi & hardening uptime MIR",
      ],
      status: "published",
      reviewed_by: hcHead,
      reviewed_at: "2026-12-01T00:00:00Z",
      created_by: hcHead,
      updated_by: hcHead,
    })
    .select("id")
    .single();
  if (mpErr) throw mpErr;

  for (const prgId of programByDeptCode.values()) {
    await supabase.from("hc_monthly_plan_programs").insert({
      monthly_plan_id: monthlyPlan.id,
      program_id: prgId,
    });
  }

  // Mirror KPIs into hc_program_kpis + hc_kpi_monthly_entries
  for (const k of dump.kpi_metrics ?? []) {
    const deptCode = legacyDeptCodeById.get(k.department_id);
    const programId = programByDeptCode.get(deptCode);
    const target = num(k.target_value) ?? 0;
    const actual = num(k.actual_value) ?? 0;
    const direction = k.direction === "lower_better" ? "lower_better" : "higher_better";
    const onTrack = num(k.on_track_threshold) ?? 100;
    const atRisk = num(k.at_risk_threshold) ?? 80;
    const c = computeKpi(target, actual, direction, onTrack, atRisk);

    const { data: pkpi, error: pkErr } = await supabase
      .from("hc_program_kpis")
      .insert({
        program_id: programId,
        name: `${k.code} — ${k.name}`,
        tracking_frequency: "monthly",
        unit: k.unit || "%",
        target_value: target,
        actual_value: actual,
        achievement_pct: c.achievementPct ?? 0,
        performance_status: toProgramKpiStatus(c.status),
      })
      .select("id")
      .single();
    if (pkErr) throw pkErr;

    const entries = monitoringByKpi.get(k.id) ?? [];
    for (const e of entries) {
      const m = Number(e.month_period.split("-")[1]);
      const eTarget = num(e.target_value) ?? target;
      const eActual = num(e.actual_value) ?? 0;
      const ec = computeKpi(eTarget, eActual, direction, onTrack, atRisk);
      await supabase.from("hc_kpi_monthly_entries").insert({
        kpi_id: pkpi.id,
        month: m,
        target_value: eTarget,
        actual_value: eActual,
        achievement_pct: ec.achievementPct ?? 0,
        performance_status: toProgramKpiStatus(ec.status),
        notes: [e.root_cause && e.root_cause !== "-" ? `Akar: ${e.root_cause}` : null, e.next_action ? `Aksi: ${e.next_action}` : null]
          .filter(Boolean)
          .join(" | ") || null,
        updated_by: userIdMap.get(e.prepared_by_id) ?? hcHead,
      });
    }
  }

  // 7. Import clean work plans into hc_work_plans AND hc_activities
  const cleanPlans = (dump.work_plans ?? []).filter(
    (w) => isValidWorkDate(w.start_date) && isValidWorkDate(w.due_date) && !/^(bbhjd|fnebf|dwjdwh|eiuofhefeif)$/i.test(w.title.trim())
  );
  const skippedCount = (dump.work_plans ?? []).length - cleanPlans.length;

  for (const w of cleanPlans) {
    const startDate = dateOnly(w.start_date);
    let dueDate = dateOnly(w.due_date);
    // Fix inverted date in legacy row (Review Insiden K3 had start 2026-12-01, due 2026-11-28)
    const effectiveStart = dueDate < startDate ? dueDate : startDate;
    const statusMap = {
      not_started: "not_started",
      in_progress: "in_progress",
      completed: "completed",
      overdue: "delayed",
      delayed: "delayed",
      cancelled: "cancelled",
    };
    const progress = Number(w.progress_pct ?? 0);
    const govStatus = statusMap[w.status] ?? "not_started";
    const ownerId = userIdMap.get(w.owner_id) ?? hcSupervisor;

    const { error: wpErr } = await supabase.from("hc_work_plans").insert({
      department_id: deptIdMap.get(w.department_id),
      month_period: w.month_period,
      title: w.title,
      description: w.description,
      owner_profile_id: ownerId,
      kpi_id: kpiIdMap.get(w.kpi_id) ?? null,
      monthly_plan_id: monthlyPlan.id,
      awp_ref: w.awp_ref,
      start_date: effectiveStart,
      due_date: dueDate,
      priority: ["high", "medium", "low"].includes(w.priority) ? w.priority : "medium",
      status: govStatus,
      progress_pct: progress,
      expected_result: w.expected_result,
      success_metric: w.success_metric,
      risk_support: w.risk_support,
      is_previous_review: w.is_previous_review === "t",
      review_actual: w.review_actual,
      review_obstacles: w.review_obstacles,
      review_follow_up: w.review_follow_up,
      sort_order: Number(w.sort_order ?? 0),
      created_by: hcHead,
    });
    if (wpErr) throw new Error(`Failed inserting work plan ${w.title}: ${wpErr.message}`);

    const deptCode = legacyDeptCodeById.get(w.department_id);
    const actStatus =
      govStatus === "completed"
        ? "completed"
        : progress > 0
          ? "in_progress"
          : "not_started";

    const { error: actErr } = await supabase.from("hc_activities").insert({
      program_id: programByDeptCode.get(deptCode),
      monthly_plan_id: monthlyPlan.id,
      title: w.title,
      description: [w.expected_result ? `Target: ${w.expected_result}` : null, w.success_metric ? `Indikator: ${w.success_metric}` : null]
        .filter(Boolean)
        .join(" · ") || w.description,
      pic_profile_id: ownerId,
      supervisor_profile_id: hcSupervisor,
      start_date: effectiveStart,
      due_date: dueDate,
      weight: 1,
      progress_pct: progress,
      status: actStatus,
      validated_by: actStatus === "completed" ? hcHead : null,
      validated_at: actStatus === "completed" ? "2026-12-28T00:00:00Z" : null,
    });
    if (actErr) throw new Error(`Failed inserting activity ${w.title}: ${actErr.message}`);
  }
  console.log(`Imported ${cleanPlans.length} work plans & activities (skipped ${skippedCount} garbage test rows).`);

  // 8. Documents & versions
  const docIdMap = new Map();
  for (const d of dump.documents ?? []) {
    const mappedStatus =
      d.status === "submitted"
        ? "in_review"
        : ["draft", "in_review", "approved", "rejected", "archived"].includes(d.status)
          ? d.status
          : "draft";
    const { data: doc, error } = await supabase
      .from("hc_documents")
      .insert({
        doc_code: d.doc_code,
        title: d.title,
        description: d.description,
        category_id: catMap.get(d.category) ?? null,
        department_id: deptIdMap.get(d.department_id),
        owner_profile_id: userIdMap.get(d.owner_id) ?? hcHead,
        kpi_id: kpiIdMap.get(d.kpi_id) ?? null,
        current_version: d.current_version,
        status: mappedStatus,
        effective_date: dateOnly(d.effective_date),
        expiry_date: dateOnly(d.expiry_date),
      })
      .select("id")
      .single();
    if (error) throw new Error(`Failed inserting doc ${d.doc_code}: ${error.message}`);
    docIdMap.set(d.id, doc.id);
  }
  for (const v of dump.document_versions ?? []) {
    const docId = docIdMap.get(v.document_id);
    if (!docId) continue;
    const { error } = await supabase.from("hc_document_versions").insert({
      document_id: docId,
      version_number: v.version_number,
      file_name: v.file_name,
      mime_type: v.mime_type,
      file_size: num(v.file_size),
      change_notes: v.change_notes,
      uploaded_by: userIdMap.get(v.uploaded_by) ?? hcHead,
      approved_by: v.approved_by ? (userIdMap.get(v.approved_by) ?? hcHead) : null,
      approved_at: v.approved_at ? `${dateOnly(v.approved_at)}T00:00:00Z` : null,
    });
    if (error) throw new Error(`Failed inserting doc version ${v.version_number}: ${error.message}`);
  }
  console.log(`Imported ${docIdMap.size} documents and ${(dump.document_versions ?? []).length} versions.`);

  // 9. Culture sessions, cases, commitments
  const sessionIdMap = new Map();
  for (const s of dump.culture_sessions ?? []) {
    const { data: session, error } = await supabase
      .from("hc_culture_sessions")
      .insert({
        title: s.title,
        session_date: dateOnly(s.session_date),
        department_id: deptIdMap.get(s.department_id) ?? null,
        organizer_profile_id: userIdMap.get(s.organizer_id) ?? hcHead,
        category: s.category,
        location: s.location,
        month_period: s.month_period,
        status: s.status === "finalized" ? "finalized" : "draft",
        culture_value: s.culture_value,
        theme_value: s.theme_value,
        behavior_focus: s.behavior_focus,
        objective: s.objective,
        participant_group: s.participant_group,
        attendance: parseAttendance(s.attendance),
        summary: s.summary,
        good_points: s.good_points,
        improvement_areas: s.improvement_areas,
        next_session_topic: cleanTypo(s.next_session_topic),
        created_by: userIdMap.get(s.created_by) ?? hcHead,
      })
      .select("id")
      .single();
    if (error) throw new Error(`Failed inserting culture session ${s.title}: ${error.message}`);
    sessionIdMap.set(s.id, session.id);
  }
  for (const c of dump.culture_cases ?? []) {
    const sessionId = sessionIdMap.get(c.session_id);
    if (!sessionId) continue;
    const { error } = await supabase.from("hc_culture_cases").insert({
      session_id: sessionId,
      situation: c.situation,
      expected_behavior: c.expected_behavior,
      observed_behavior: c.observed_behavior,
      impact: c.impact,
      key_learning: c.key_learning,
      reflection_questions: c.reflection_questions,
      agreement: c.agreement,
      facilitator_notes: c.facilitator_notes,
      sort_order: Number(c.sort_order ?? 0),
    });
    if (error) throw new Error(`Failed inserting culture case: ${error.message}`);
  }
  for (const cm of dump.culture_commitments ?? []) {
    const sessionId = sessionIdMap.get(cm.session_id);
    if (!sessionId) continue;
    const { error } = await supabase.from("hc_culture_commitments").insert({
      session_id: sessionId,
      action_text: cm.action_text,
      culture_value: cm.culture_value,
      pic_profile_id: userIdMap.get(cm.pic_id) ?? hcHead,
      department_id: deptIdMap.get(cm.department_id) ?? null,
      target_application: cm.target_application,
      evidence_indicator: cm.evidence_indicator,
      review_date: dateOnly(cm.review_date),
      status: ["open", "in_progress", "completed", "verified"].includes(cm.status)
        ? cm.status
        : "open",
      notes: cm.notes,
    });
    if (error) throw new Error(`Failed inserting culture commitment: ${error.message}`);
  }
  console.log(
    `Imported ${sessionIdMap.size} culture sessions, ${(dump.culture_cases ?? []).length} cases, ${(dump.culture_commitments ?? []).length} commitments.`
  );

  // 10. Lock planning year after inserting activities & KPIs (clean final state)
  await supabase
    .from("hc_planning_years")
    .update({ status: "locked", locked_at: new Date().toISOString(), locked_by: hcHead })
    .eq("id", planYear.id);

  console.log("Done! All reethaumir.sql data has been imported into HC.");
}

main().catch((err) => {
  console.error("IMPORT FAILED:", err);
  process.exit(1);
});
