import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { generateHcPdfExport } from "@/lib/export/hc-pdf-generator";
import {
  computeWorkPlanTotals,
  evaluateSnapshotKpisForMonth,
  resolveKpiValuesForMonth,
} from "@/lib/export/hc-report-helpers";
import {
  buildHcExportFilename,
  type HcExportSnapshot,
} from "@/lib/export/hc-types";
import { generateHcXlsxExport } from "@/lib/export/hc-xlsx-generator";
import {
  calculateBudgetVariance,
  calculateWeightedProgramProgress,
} from "@/lib/hc/activity-rules";
import {
  evaluateAnnualKpi,
  evaluateMonthlyKpi,
} from "@/lib/hc/kpi-status";
import { sumActivityBudgets } from "@/lib/hc/planning-rules";
import { hcExportRequestSchema } from "@/lib/validators/hc-export";

const YEAR_ID = "11111111-1111-4111-8111-111111111111";
const OBJ_ID = "22222222-2222-4222-8222-222222222222";
const WS_ID = "33333333-3333-4333-8333-333333333333";
const PROG_1_ID = "44444444-4444-4444-8444-444444444444";
const KPI_MONTHLY_ID = "55555555-5555-4555-8555-555555555555";
const KPI_ANNUAL_ID = "66666666-6666-4666-8666-666666666666";
const ACT_1_ID = "77777777-7777-4777-8777-777777777777";
const ACT_2_ID = "88888888-8888-4888-8888-888888888888";

function createSampleSnapshot(): HcExportSnapshot {
  const nowIso = "2026-06-15T08:00:00.000Z";
  return {
    exportedAt: new Date("2026-06-15T08:00:00.000Z"),
    exportedByName: "HC Head Reethau",
    branding: {
      companyName: "PT Reethau Cipta Energi",
      address: "Jakarta Selatan, Indonesia",
      logoPath: "/branding/reethau.png",
      primaryColor: "#007941",
      primaryDarkColor: "#005A30",
      primarySoftColor: "#E6F4EC",
      secondaryColor: "#00A262",
      accentColor: "#4BAB48",
      preparedBy: "HC Supervisor",
      reviewedBy: "Head of Human Capital",
      approvedBy: "Direktur Utama",
      documentCodePrefix: "RCE",
      soVersion: "1.0",
      soEffectiveDate: "2026-01-01",
      standardHseClause: null,
    },
    planningYear: {
      id: YEAR_ID,
      year: 2026,
      title: "HC Annual Work Plan 2026",
      strategy_summary:
        "Meningkatkan kapabilitas talenta energi dan efisiensi operasional HC.",
      status: "locked",
      on_track_min_pct: 100,
      at_risk_min_pct: 70,
      locked_at: nowIso,
      locked_by: null,
      created_at: nowIso,
      updated_at: nowIso,
      created_by: null,
      updated_by: null,
    },
    objectives: [
      {
        id: OBJ_ID,
        planning_year_id: YEAR_ID,
        code: "OBJ-01",
        title: "Penguatan Talenta & Kompetensi Teknis",
        description: "Meningkatkan kesiapan kompetensi inti karyawan.",
        priority: "high",
        sort_order: 10,
        created_at: nowIso,
        updated_at: nowIso,
        created_by: null,
      },
    ],
    workstreams: [
      {
        id: WS_ID,
        planning_year_id: YEAR_ID,
        objective_id: OBJ_ID,
        code: "WS-LD",
        name: "Learning & Development",
        description: "Pelatihan teknis dan kepemimpinan",
        sort_order: 10,
        created_at: nowIso,
        updated_at: nowIso,
        created_by: null,
        objectiveTitle: "Penguatan Talenta & Kompetensi Teknis",
        objectiveCode: "OBJ-01",
        programCount: 1,
        budgetPlanTotal: 150_000_000,
      },
    ],
    programs: [
      {
        id: PROG_1_ID,
        planning_year_id: YEAR_ID,
        workstream_id: WS_ID,
        code: "PRG-01",
        title: "Akademi Kepemimpinan & Teknis 2026",
        description: "Program pelatihan terstruktur 4 batch",
        deliverables: ["Kurikulum pelatihan", "Laporan sertifikasi"],
        start_date: "2026-01-15",
        end_date: "2026-11-30",
        approval_status: "approved_locked",
        review_note: null,
        reviewed_by: null,
        reviewed_at: nowIso,
        progress_pct: 70,
        budget_plan_total: 150_000_000,
        budget_actual_total: 90_000_000,
        created_at: nowIso,
        updated_at: nowIso,
        created_by: null,
        updated_by: null,
        workstreamName: "Learning & Development",
        workstreamCode: "WS-LD",
        reviewedByName: "Head of HC",
        kpis: [
          {
            id: KPI_MONTHLY_ID,
            program_id: PROG_1_ID,
            name: "Penyelesaian Pelatihan Bulanan",
            tracking_frequency: "monthly",
            unit: "peserta",
            target_value: 20,
            actual_value: 16,
            achievement_pct: 80,
            performance_status: "at_risk",
            created_at: nowIso,
            updated_at: nowIso,
            monthlyEntries: [
              {
                id: "99999999-9999-4999-8999-999999999991",
                kpi_id: KPI_MONTHLY_ID,
                month: 6,
                target_value: 20,
                actual_value: 16,
                achievement_pct: 80,
                performance_status: "at_risk",
                notes: "4 peserta reschedule",
                updated_at: nowIso,
                updated_by: null,
              },
            ],
          },
          {
            id: KPI_ANNUAL_ID,
            program_id: PROG_1_ID,
            name: "Sertifikasi Kompetensi Tahunan",
            tracking_frequency: "annual",
            unit: "sertifikat",
            target_value: 120,
            actual_value: 36,
            achievement_pct: 60,
            performance_status: "critical",
            created_at: nowIso,
            updated_at: nowIso,
            monthlyEntries: [
              {
                id: "99999999-9999-4999-8999-999999999992",
                kpi_id: KPI_ANNUAL_ID,
                month: 6,
                target_value: 120,
                actual_value: 36,
                achievement_pct: 60,
                performance_status: "critical",
                notes: "Tertunda jadwal vendor",
                updated_at: nowIso,
                updated_by: null,
              },
            ],
          },
        ],
        activities: [
          {
            id: ACT_1_ID,
            program_id: PROG_1_ID,
            title: "Pelatihan Batch 1 & 2",
            description: "Pelaksanaan pelatihan gelombang pertama",
            pic_profile_id: null,
            supervisor_profile_id: null,
            start_date: "2026-02-01",
            due_date: "2026-06-30",
            weight: 3,
            budget_plan: 100_000_000,
            budget_actual: 70_000_000,
            progress_pct: 80,
            status: "in_progress",
            last_validation_note: null,
            validated_by: null,
            validated_at: null,
            created_at: nowIso,
            updated_at: nowIso,
            picName: "Budi PIC",
            supervisorName: "Sari Supervisor",
          },
          {
            id: ACT_2_ID,
            program_id: PROG_1_ID,
            title: "Evaluasi & Sertifikasi",
            description: "Ujian sertifikasi kompetensi",
            pic_profile_id: null,
            supervisor_profile_id: null,
            start_date: "2026-07-01",
            due_date: "2026-11-30",
            weight: 2,
            budget_plan: 50_000_000,
            budget_actual: 20_000_000,
            progress_pct: 55,
            status: "in_progress",
            last_validation_note: null,
            validated_by: null,
            validated_at: null,
            created_at: nowIso,
            updated_at: nowIso,
            picName: "Dina PIC",
            supervisorName: "Sari Supervisor",
          },
        ],
      },
    ],
    reviewPrograms: [
      {
        id: PROG_1_ID,
        workstreamId: WS_ID,
        workstreamName: "Learning & Development",
        workstreamCode: "WS-LD",
        code: "PRG-01",
        title: "Akademi Kepemimpinan & Teknis 2026",
        approvalStatus: "approved_locked",
        progressPct: 70,
        budgetPlanTotal: 150_000_000,
        budgetActualTotal: 90_000_000,
      },
    ],
    kpis: [
      {
        id: KPI_MONTHLY_ID,
        program_id: PROG_1_ID,
        name: "Penyelesaian Pelatihan Bulanan",
        tracking_frequency: "monthly",
        unit: "peserta",
        target_value: 20,
        actual_value: 16,
        achievement_pct: 80,
        performance_status: "at_risk",
        created_at: nowIso,
        updated_at: nowIso,
        programTitle: "Akademi Kepemimpinan & Teknis 2026",
        programCode: "PRG-01",
        workstreamId: WS_ID,
        workstreamName: "Learning & Development",
        workstreamCode: "WS-LD",
        monthlyEntries: [
          {
            id: "99999999-9999-4999-8999-999999999991",
            kpi_id: KPI_MONTHLY_ID,
            month: 6,
            target_value: 20,
            actual_value: 16,
            achievement_pct: 80,
            performance_status: "at_risk",
            notes: "4 peserta reschedule",
            updated_at: nowIso,
            updated_by: null,
          },
        ],
      },
      {
        id: KPI_ANNUAL_ID,
        program_id: PROG_1_ID,
        name: "Sertifikasi Kompetensi Tahunan",
        tracking_frequency: "annual",
        unit: "sertifikat",
        target_value: 120,
        actual_value: 36,
        achievement_pct: 60,
        performance_status: "critical",
        created_at: nowIso,
        updated_at: nowIso,
        programTitle: "Akademi Kepemimpinan & Teknis 2026",
        programCode: "PRG-01",
        workstreamId: WS_ID,
        workstreamName: "Learning & Development",
        workstreamCode: "WS-LD",
        monthlyEntries: [
          {
            id: "99999999-9999-4999-8999-999999999992",
            kpi_id: KPI_ANNUAL_ID,
            month: 6,
            target_value: 120,
            actual_value: 36,
            achievement_pct: 60,
            performance_status: "critical",
            notes: "Tertunda jadwal vendor",
            updated_at: nowIso,
            updated_by: null,
          },
        ],
      },
    ],
    monthlyReviews: [
      {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        planning_year_id: YEAR_ID,
        month: 6,
        summary: "Progres pelatihan stabil namun sertifikasi tertunda vendor.",
        deviations_notes: "Vendor sertifikasi mundur 3 minggu.",
        overall_status: "critical",
        reviewed_by: null,
        reviewed_at: nowIso,
        created_at: nowIso,
        updated_at: nowIso,
        reviewedByName: "Head of HC",
      },
    ],
    quarterlyReviews: [
      {
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        planning_year_id: YEAR_ID,
        quarter: 2,
        strategic_summary: "Evaluasi Q2 menunjukkan kebutuhan percepatan sertifikasi.",
        priority_updates: "Tambahkan vendor cadangan untuk Q3.",
        next_cycle_notes: "Kontrak vendor lebih awal di Q4 tahun sebelumnya.",
        reviewed_by: null,
        reviewed_at: nowIso,
        created_at: nowIso,
        updated_at: nowIso,
        reviewedByName: "Head of HC",
      },
    ],
    correctiveActions: [
      {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        planning_year_id: YEAR_ID,
        monthly_review_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        program_id: PROG_1_ID,
        kpi_id: KPI_ANNUAL_ID,
        action_type: "escalation",
        trigger_status: "critical",
        issue_description: "Sertifikasi baru mencapai 60% dari target pro-rata Q2.",
        action_plan: "Penunjukan vendor paralel dengan persetujuan HC Head.",
        owner_profile_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        deadline: "2026-07-15",
        status: "escalated",
        escalated_to_hc_head: true,
        resolution_note: null,
        closed_by: null,
        closed_at: null,
        created_by: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        created_at: nowIso,
        updated_at: nowIso,
        programTitle: "Akademi Kepemimpinan & Teknis 2026",
        programCode: "PRG-01",
        kpiName: "Sertifikasi Kompetensi Tahunan",
        ownerName: "Sari Supervisor",
        createdByName: "Head of HC",
        closedByName: null,
      },
    ],
  };
}

describe("HC Phase 5 — Budget rollup & weighted progress rollup", () => {
  it("rolls up activity budgets accurately across programs and detects variance", () => {
    const activities = [
      { budget_plan: 100_000_000 },
      { budget_plan: 50_000_000 },
      { budget_plan: 0 },
    ];
    expect(sumActivityBudgets(activities)).toBe(150_000_000);

    const snapshot = createSampleSnapshot();
    const totals = computeWorkPlanTotals(snapshot.programs);
    expect(totals.totalPrograms).toBe(1);
    expect(totals.approvedLockedPrograms).toBe(1);
    expect(totals.totalKpis).toBe(2);
    expect(totals.totalActivities).toBe(2);
    expect(totals.totalBudgetPlan).toBe(150_000_000);
    expect(totals.totalBudgetActual).toBe(90_000_000);
    expect(totals.budgetAbsorptionPct).toBe(60);
    expect(totals.avgProgressPct).toBe(70);

    const zeroPlanWithActual = calculateBudgetVariance(0, 5_000_000);
    expect(zeroPlanWithActual.isOverBudget).toBe(true);
    expect(zeroPlanWithActual.utilizationPct).toBe(100);
  });

  it("computes weighted program progress accurately and handles invalid weights", () => {
    // (80 * 3 + 55 * 2) / (3 + 2) = (240 + 110) / 5 = 70
    expect(
      calculateWeightedProgramProgress([
        { progress_pct: 80, weight: 3 },
        { progress_pct: 55, weight: 2 },
      ])
    ).toBe(70);

    // Ignores zero or negative weights
    expect(
      calculateWeightedProgramProgress([
        { progress_pct: 100, weight: 0 },
        { progress_pct: 50, weight: -2 },
        { progress_pct: 40, weight: 4 },
      ])
    ).toBe(40);

    // Rounds to 2 decimal places
    expect(
      calculateWeightedProgramProgress([
        { progress_pct: 100, weight: 1 },
        { progress_pct: 50, weight: 2 },
      ])
    ).toBe(66.67);
  });
});

describe("HC Phase 5 — KPI status evaluation (monthly & annual) in reports", () => {
  it("evaluates mixed monthly and annual KPIs for a review month", () => {
    const snapshot = createSampleSnapshot();
    const result = evaluateSnapshotKpisForMonth(snapshot.kpis, 6, {
      onTrackMinPct: 100,
      atRiskMinPct: 70,
    });

    expect(result.summary).toEqual({
      total: 2,
      onTrack: 0,
      atRisk: 1,
      critical: 1,
    });
    expect(result.overallStatus).toBe("critical");

    const monthlyRow = result.rows.find((r) => r.kpiId === KPI_MONTHLY_ID);
    expect(monthlyRow?.status).toBe("at_risk");
    expect(monthlyRow?.achievementPct).toBe(80);
    expect(monthlyRow?.proRataTargetValue).toBeNull();

    const annualRow = result.rows.find((r) => r.kpiId === KPI_ANNUAL_ID);
    expect(annualRow?.proRataTargetValue).toBe(60); // 120 * 6 / 12
    expect(annualRow?.achievementPct).toBe(60); // 36 / 60 * 100
    expect(annualRow?.annualAchievementPct).toBe(30); // 36 / 120 * 100
    expect(annualRow?.status).toBe("critical");
  });

  it("falls back to prior recorded month for annual KPIs and 0 for unrecorded monthly KPIs", () => {
    const snapshot = createSampleSnapshot();
    const monthlyKpi = snapshot.kpis[0];
    const annualKpi = snapshot.kpis[1];

    // Month 7 has no entry: monthly defaults actual to 0, annual falls back to month 6 (36)
    expect(resolveKpiValuesForMonth(monthlyKpi, 7)).toEqual({
      targetValue: 20,
      actualValue: 0,
    });
    expect(resolveKpiValuesForMonth(annualKpi, 7)).toEqual({
      targetValue: 120,
      actualValue: 36,
    });

    // Sanity check direct evaluators with custom threshold (>90% On Track)
    expect(
      evaluateMonthlyKpi({
        month: 6,
        targetValue: 100,
        actualValue: 91,
        thresholds: { onTrackMinPct: 90, atRiskMinPct: 70 },
      }).status
    ).toBe("on_track");

    expect(
      evaluateAnnualKpi({
        month: 6,
        annualTargetValue: 120,
        ytdActualValue: 55, // 91.67% of 60
        thresholds: { onTrackMinPct: 90, atRiskMinPct: 70 },
      }).status
    ).toBe("on_track");
  });
});

describe("HC Phase 5 — Export validator, filenames & PDF/XLSX generators", () => {
  it("validates HC export request payloads strictly", () => {
    expect(
      hcExportRequestSchema.safeParse({
        type: "annual_work_plan",
        format: "pdf",
        planningYearId: YEAR_ID,
      }).success
    ).toBe(true);

    expect(
      hcExportRequestSchema.safeParse({
        type: "monthly_review",
        format: "xlsx",
        planningYearId: YEAR_ID,
      }).success
    ).toBe(false); // missing month

    expect(
      hcExportRequestSchema.safeParse({
        type: "quarterly_review",
        format: "pdf",
        planningYearId: YEAR_ID,
        quarter: 2,
      }).success
    ).toBe(true);

    expect(
      hcExportRequestSchema.safeParse({
        type: "quarterly_review",
        format: "docx",
        planningYearId: YEAR_ID,
        quarter: 2,
      }).success
    ).toBe(false);
  });

  it("builds deterministic export filenames", () => {
    const date = new Date(2026, 5, 15); // 2026-06-15 local
    expect(
      buildHcExportFilename({
        type: "annual_work_plan",
        format: "pdf",
        year: 2026,
        date,
      })
    ).toBe("hc-annual-work-plan-2026-reethau-20260615.pdf");

    expect(
      buildHcExportFilename({
        type: "monthly_review",
        format: "xlsx",
        year: 2026,
        month: 6,
        date,
      })
    ).toBe("hc-monthly-review-2026-06-reethau-20260615.xlsx");

    expect(
      buildHcExportFilename({
        type: "quarterly_review",
        format: "pdf",
        year: 2026,
        quarter: 2,
        date,
      })
    ).toBe("hc-quarterly-review-2026-q2-reethau-20260615.pdf");
  });

  it("generates valid PDF buffers for Annual Work Plan, Monthly Review, and Quarterly Review", async () => {
    const snapshot = createSampleSnapshot();

    const annualPdf = await generateHcPdfExport(snapshot, {
      type: "annual_work_plan",
      format: "pdf",
      planningYearId: YEAR_ID,
    });
    expect(annualPdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(annualPdf.byteLength).toBeGreaterThan(2000);

    const monthlyPdf = await generateHcPdfExport(snapshot, {
      type: "monthly_review",
      format: "pdf",
      planningYearId: YEAR_ID,
      month: 6,
    });
    expect(monthlyPdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(monthlyPdf.byteLength).toBeGreaterThan(2000);

    const quarterlyPdf = await generateHcPdfExport(snapshot, {
      type: "quarterly_review",
      format: "pdf",
      planningYearId: YEAR_ID,
      quarter: 2,
    });
    expect(quarterlyPdf.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    expect(quarterlyPdf.byteLength).toBeGreaterThan(2000);
  });

  it("generates valid XLSX workbooks with expected sheets for Annual Work Plan, Monthly Review, and Quarterly Review", async () => {
    const snapshot = createSampleSnapshot();

    const annualXlsx = await generateHcXlsxExport(snapshot, {
      type: "annual_work_plan",
      format: "xlsx",
      planningYearId: YEAR_ID,
    });
    expect(annualXlsx.subarray(0, 2).toString("utf8")).toBe("PK");
    const wbAnnual = new ExcelJS.Workbook();
    await wbAnnual.xlsx.load(annualXlsx as unknown as ArrayBuffer);
    expect(wbAnnual.worksheets.map((s) => s.name)).toEqual([
      "Ringkasan & Strategi",
      "Program & KPI",
      "Aktivitas & Budget",
    ]);

    const monthlyXlsx = await generateHcXlsxExport(snapshot, {
      type: "monthly_review",
      format: "xlsx",
      planningYearId: YEAR_ID,
      month: 6,
    });
    const wbMonthly = new ExcelJS.Workbook();
    await wbMonthly.xlsx.load(monthlyXlsx as unknown as ArrayBuffer);
    expect(wbMonthly.worksheets.map((s) => s.name)).toEqual([
      "Ringkasan Review",
      "Rekap KPI",
      "Corrective Actions",
    ]);

    const quarterlyXlsx = await generateHcXlsxExport(snapshot, {
      type: "quarterly_review",
      format: "xlsx",
      planningYearId: YEAR_ID,
      quarter: 2,
    });
    const wbQuarterly = new ExcelJS.Workbook();
    await wbQuarterly.xlsx.load(quarterlyXlsx as unknown as ArrayBuffer);
    expect(wbQuarterly.worksheets.map((s) => s.name)).toEqual([
      "Strategic Review Q2",
      "Rekap KPI Q2",
      "Corrective Actions",
    ]);
  });
});
