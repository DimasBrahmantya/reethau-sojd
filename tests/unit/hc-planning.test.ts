import { describe, expect, it } from "vitest";
import {
  canDeleteProgram,
  canEditPlanningYearStructure,
  canEditProgramPlan,
  canLockPlanningYear,
  canReopenProgram,
  canReviewProgram,
  canSubmitProgram,
  canUnlockPlanningYear,
  isPlanningYearLocked,
  isProgramPlanLocked,
  sumActivityBudgets,
} from "@/lib/hc/planning-rules";
import { getModuleDefinition } from "@/lib/modules/registry";
import {
  createActivitySchema,
  createObjectiveSchema,
  createPlanningYearSchema,
  createProgramKpiSchema,
  createProgramSchema,
  createWorkstreamSchema,
  reopenProgramSchema,
  reviewProgramSchema,
  unlockPlanningYearSchema,
  updateKpiThresholdsSchema,
} from "@/lib/validators/hc-planning";
import type { AuthenticatedUser } from "@/types/domain";

const VALID_UUID_1 = "00000000-0000-4000-8000-000000000001";
const VALID_UUID_2 = "00000000-0000-4000-8000-000000000002";

describe("HC Planning lock & workflow rules", () => {
  it("treats locked and closed planning years as immutable", () => {
    expect(isPlanningYearLocked("draft")).toBe(false);
    expect(isPlanningYearLocked("in_review")).toBe(false);
    expect(isPlanningYearLocked("locked")).toBe(true);
    expect(isPlanningYearLocked("closed")).toBe(true);

    expect(canEditPlanningYearStructure("draft", true)).toBe(true);
    expect(canEditPlanningYearStructure("in_review", true)).toBe(true);
    expect(canEditPlanningYearStructure("draft", false)).toBe(false);
    expect(canEditPlanningYearStructure("locked", true)).toBe(false);
    expect(canEditPlanningYearStructure("closed", true)).toBe(false);
  });

  it("blocks edits and deletes when either program or planning year is locked", () => {
    expect(isProgramPlanLocked("draft", "draft")).toBe(false);
    expect(isProgramPlanLocked("in_review", "revision_required")).toBe(false);
    expect(isProgramPlanLocked("in_review", "approved_locked")).toBe(true);
    expect(isProgramPlanLocked("locked", "draft")).toBe(true);

    expect(canEditProgramPlan("draft", "draft", true)).toBe(true);
    expect(canEditProgramPlan("draft", "draft", false)).toBe(false);
    expect(canEditProgramPlan("in_review", "approved_locked", true)).toBe(false);
    expect(canEditProgramPlan("locked", "draft", true)).toBe(false);

    expect(canDeleteProgram("draft", "draft", true)).toBe(true);
    expect(canDeleteProgram("draft", "draft", false)).toBe(false);
    expect(canDeleteProgram("in_review", "approved_locked", true)).toBe(false);
    expect(canDeleteProgram("locked", "draft", true)).toBe(false);
  });

  it("enforces submit, review, and reopen transitions accurately", () => {
    expect(canSubmitProgram("draft", "draft", true)).toBe(true);
    expect(canSubmitProgram("in_review", "revision_required", true)).toBe(true);
    expect(canSubmitProgram("in_review", "submitted", true)).toBe(false);
    expect(canSubmitProgram("in_review", "approved_locked", true)).toBe(false);
    expect(canSubmitProgram("locked", "draft", true)).toBe(false);

    expect(canReviewProgram("draft", "submitted", true)).toBe(true);
    expect(canReviewProgram("in_review", "submitted", true)).toBe(true);
    expect(canReviewProgram("in_review", "submitted", false)).toBe(false);
    expect(canReviewProgram("in_review", "draft", true)).toBe(false);
    expect(canReviewProgram("locked", "submitted", true)).toBe(false);

    expect(canReopenProgram("in_review", "approved_locked", true)).toBe(true);
    expect(canReopenProgram("locked", "approved_locked", true)).toBe(false);
    expect(canReopenProgram("in_review", "approved_locked", false)).toBe(false);
  });

  it("allows locking planning year only when HC Head and all programs are approved_locked", () => {
    expect(canLockPlanningYear("draft", [], true).allowed).toBe(false);
    expect(
      canLockPlanningYear("in_review", ["approved_locked", "submitted"], true)
        .allowed
    ).toBe(false);
    expect(
      canLockPlanningYear("in_review", ["approved_locked"], false).allowed
    ).toBe(false);
    expect(
      canLockPlanningYear("locked", ["approved_locked"], true).allowed
    ).toBe(false);
    expect(
      canLockPlanningYear(
        "in_review",
        ["approved_locked", "approved_locked"],
        true
      ).allowed
    ).toBe(true);

    expect(canUnlockPlanningYear("locked", true)).toBe(true);
    expect(canUnlockPlanningYear("locked", false)).toBe(false);
    expect(canUnlockPlanningYear("in_review", true)).toBe(false);
    expect(canUnlockPlanningYear("closed", true)).toBe(false);
  });

  it("sums activity budget plans accurately", () => {
    expect(
      sumActivityBudgets([
        { budget_plan: 15_000_000 },
        { budget_plan: 25_500_000 },
        { budget_plan: 0 },
      ])
    ).toBe(40_500_000);
  });
});

describe("HC Planning Zod validators", () => {
  it("validates planning year creation and KPI thresholds", () => {
    const yearOk = createPlanningYearSchema.safeParse({
      year: 2027,
      title: "HC Annual Work Plan 2027",
      strategySummary: "Fokus penguatan kapabilitas dan produktivitas.",
    });
    expect(yearOk.success).toBe(true);

    const threshDefault = updateKpiThresholdsSchema.safeParse({
      planningYearId: VALID_UUID_1,
      onTrackMinPct: 100,
      atRiskMinPct: 70,
    });
    expect(threshDefault.success).toBe(true);

    const threshFlexible = updateKpiThresholdsSchema.safeParse({
      planningYearId: VALID_UUID_1,
      onTrackMinPct: 90,
      atRiskMinPct: 70,
    });
    expect(threshFlexible.success).toBe(true);

    const threshInvalid = updateKpiThresholdsSchema.safeParse({
      planningYearId: VALID_UUID_1,
      onTrackMinPct: 70,
      atRiskMinPct: 70,
    });
    expect(threshInvalid.success).toBe(false);
  });

  it("validates objectives, workstreams, and programs with date ordering", () => {
    expect(
      createObjectiveSchema.safeParse({
        planningYearId: VALID_UUID_1,
        code: "obj-01",
        title: "Penguatan Talenta",
        priority: "high",
      }).success
    ).toBe(true);

    expect(
      createWorkstreamSchema.safeParse({
        planningYearId: VALID_UUID_1,
        objectiveId: VALID_UUID_2,
        name: "Organization Development",
      }).success
    ).toBe(true);

    const badDateProgram = createProgramSchema.safeParse({
      planningYearId: VALID_UUID_1,
      workstreamId: VALID_UUID_2,
      title: "Program Kompetensi",
      startDate: "2027-06-01",
      endDate: "2027-05-01",
    });
    expect(badDateProgram.success).toBe(false);

    const goodProgram = createProgramSchema.parse({
      planningYearId: VALID_UUID_1,
      workstreamId: VALID_UUID_2,
      code: "prg-01",
      title: "Program Kompetensi",
      deliverables: ["  Kamus Kompetensi ", "", "Matriks Level"],
      startDate: "2027-01-01",
      endDate: "2027-12-31",
    });
    expect(goodProgram.code).toBe("PRG-01");
    expect(goodProgram.deliverables).toEqual([
      "Kamus Kompetensi",
      "Matriks Level",
    ]);
  });

  it("validates monthly and annual KPIs including duplicate month detection", () => {
    const monthlyOk = createProgramKpiSchema.safeParse({
      programId: VALID_UUID_1,
      name: "Pemenuhan Posisi Kritis",
      trackingFrequency: "monthly",
      unit: "%",
      targetValue: 100,
      monthlyTargets: Array.from({ length: 12 }, (_, idx) => ({
        month: idx + 1,
        targetValue: 100,
      })),
    });
    expect(monthlyOk.success).toBe(true);

    const monthlyDup = createProgramKpiSchema.safeParse({
      programId: VALID_UUID_1,
      name: "Pemenuhan Posisi Kritis",
      trackingFrequency: "monthly",
      unit: "%",
      targetValue: 100,
      monthlyTargets: [
        { month: 1, targetValue: 10 },
        { month: 1, targetValue: 20 },
      ],
    });
    expect(monthlyDup.success).toBe(false);

    const annualOk = createProgramKpiSchema.safeParse({
      programId: VALID_UUID_1,
      name: "Employee Engagement Index",
      trackingFrequency: "annual",
      unit: "poin",
      targetValue: 85,
    });
    expect(annualOk.success).toBe(true);
  });

  it("validates activities, review notes, and audit unlock reasons", () => {
    const badAct = createActivitySchema.safeParse({
      programId: VALID_UUID_1,
      title: "Workshop",
      startDate: "2027-04-10",
      dueDate: "2027-04-01",
      weight: 1,
      budgetPlan: 1000000,
    });
    expect(badAct.success).toBe(false);

    const goodAct = createActivitySchema.safeParse({
      programId: VALID_UUID_1,
      title: "Workshop Kamus Kompetensi",
      picProfileId: VALID_UUID_2,
      startDate: "2027-02-01",
      dueDate: "2027-03-15",
      weight: 2,
      budgetPlan: 12_500_000,
    });
    expect(goodAct.success).toBe(true);

    // Revise requires reviewNote
    expect(
      reviewProgramSchema.safeParse({
        programId: VALID_UUID_1,
        decision: "revise",
        reviewNote: "",
      }).success
    ).toBe(false);

    expect(
      reviewProgramSchema.safeParse({
        programId: VALID_UUID_1,
        decision: "revise",
        reviewNote: "Lengkapi target bulanan Q2.",
      }).success
    ).toBe(true);

    // Approve allows empty reviewNote
    expect(
      reviewProgramSchema.safeParse({
        programId: VALID_UUID_1,
        decision: "approve",
      }).success
    ).toBe(true);

    // Unlock & reopen require mandatory audit reason
    expect(
      unlockPlanningYearSchema.safeParse({
        planningYearId: VALID_UUID_1,
        reason: "ok",
      }).success
    ).toBe(false);

    expect(
      unlockPlanningYearSchema.safeParse({
        planningYearId: VALID_UUID_1,
        reason: "Penyesuaian anggaran Q3 atas arahan Direksi",
      }).success
    ).toBe(true);

    expect(
      reopenProgramSchema.safeParse({
        programId: VALID_UUID_1,
        reason: "Perubahan jadwal pelatihan Q2",
      }).success
    ).toBe(true);
  });

  it("marks /hc/planning and /hc/settings as implemented in module registry", () => {
    const hcModule = getModuleDefinition("hc-planning");
    const headUser: AuthenticatedUser = {
      id: VALID_UUID_1,
      email: "head@reethau.com",
      fullName: "HC Head",
      role: "user",
      hcRole: "hc_head",
    };

    const items = hcModule
      .getNavGroups(headUser)
      .flatMap((g) => g.items);

    const planningItem = items.find((i) => i.href === "/hc/planning");
    const settingsItem = items.find((i) => i.href === "/hc/settings");

    expect(planningItem?.implemented).toBe(true);
    expect(settingsItem?.implemented).toBe(true);
  });
});
