import { describe, expect, it } from "vitest";
import {
  buildDefaultMonthlyPlanTitle,
  canReopenMonthlyPlan,
  canReviewMonthlyPlan,
  canSubmitMonthlyPlan,
  getMonthDateBounds,
  isMonthlyPlanEditable,
} from "@/lib/hc/monthly-planning-rules";
import {
  createMonthlyActivitySchema,
  reviewMonthlyPlanSchema,
  upsertMonthlyPlanSchema,
} from "@/lib/validators/hc-monthly-planning";
import { validateActivityUpdateSchema } from "@/lib/validators/hc-activities";
import { mapPostgresError } from "@/lib/utils/postgres-errors";

describe("HC Monthly Planning rules", () => {
  it("allows editing only for validators when plan is draft or revision_required", () => {
    expect(isMonthlyPlanEditable("draft", true)).toBe(true);
    expect(isMonthlyPlanEditable("revision_required", true)).toBe(true);
    expect(isMonthlyPlanEditable("submitted", true)).toBe(false);
    expect(isMonthlyPlanEditable("published", true)).toBe(false);
    expect(isMonthlyPlanEditable("draft", false)).toBe(false);
  });

  it("enforces all prerequisites before submitting Monthly Work Plan", () => {
    expect(
      canSubmitMonthlyPlan({
        status: "draft",
        isValidator: true,
        selectedProgramCount: 0,
        activityCount: 1,
        kpiBudgetConfirmed: true,
      }).allowed
    ).toBe(false);

    expect(
      canSubmitMonthlyPlan({
        status: "draft",
        isValidator: true,
        selectedProgramCount: 1,
        activityCount: 0,
        kpiBudgetConfirmed: true,
      }).allowed
    ).toBe(false);

    expect(
      canSubmitMonthlyPlan({
        status: "draft",
        isValidator: true,
        selectedProgramCount: 1,
        activityCount: 2,
        kpiBudgetConfirmed: false,
      }).allowed
    ).toBe(false);

    expect(
      canSubmitMonthlyPlan({
        status: "draft",
        isValidator: true,
        selectedProgramCount: 1,
        activityCount: 2,
        kpiBudgetConfirmed: true,
      }).allowed
    ).toBe(true);

    expect(
      canSubmitMonthlyPlan({
        status: "revision_required",
        isValidator: true,
        selectedProgramCount: 1,
        activityCount: 1,
        kpiBudgetConfirmed: true,
      }).allowed
    ).toBe(true);
  });

  it("restricts review and reopen to HC Head only", () => {
    expect(canReviewMonthlyPlan("submitted", true)).toBe(true);
    expect(canReviewMonthlyPlan("submitted", false)).toBe(false);
    expect(canReviewMonthlyPlan("draft", true)).toBe(false);

    expect(canReopenMonthlyPlan("published", true)).toBe(true);
    expect(canReopenMonthlyPlan("published", false)).toBe(false);
    expect(canReopenMonthlyPlan("submitted", true)).toBe(false);
  });

  it("computes valid month date bounds and default title", () => {
    expect(getMonthDateBounds(2026, 2)).toEqual({
      startDate: "2026-02-01",
      endDate: "2026-02-28",
    });
    expect(getMonthDateBounds(2026, 12)).toEqual({
      startDate: "2026-12-01",
      endDate: "2026-12-31",
    });
    expect(buildDefaultMonthlyPlanTitle(2026, 3)).toBe(
      "HC Monthly Work Plan — Maret 2026"
    );
  });
});

describe("HC Monthly Planning & Validation schemas", () => {
  const validUuid = "11111111-1111-4111-8111-111111111111";

  it("validates upsertMonthlyPlanSchema", () => {
    const parsed = upsertMonthlyPlanSchema.safeParse({
      planningYearId: validUuid,
      month: 4,
      title: "HC Monthly Work Plan — April 2026",
      monthlyPriorities: ["Rekrutmen Engineer", "Training HSE"],
      kpiBudgetConfirmed: true,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects monthly activity when dueDate is earlier than startDate", () => {
    const parsed = createMonthlyActivitySchema.safeParse({
      monthlyPlanId: validUuid,
      programId: validUuid,
      title: "Pelatihan Leadership",
      picProfileId: validUuid,
      startDate: "2026-04-20",
      dueDate: "2026-04-10",
      weight: 1,
      budgetPlan: 5000000,
    });
    expect(parsed.success).toBe(false);
  });

  it("requires reviewNote when requesting revision on Monthly Plan", () => {
    expect(
      reviewMonthlyPlanSchema.safeParse({
        monthlyPlanId: validUuid,
        decision: "revision_required",
        reviewNote: "",
      }).success
    ).toBe(false);

    expect(
      reviewMonthlyPlanSchema.safeParse({
        monthlyPlanId: validUuid,
        decision: "published",
        reviewNote: "",
      }).success
    ).toBe(true);
  });

  it("accepts optional inline kpiUpdates on validateActivityUpdateSchema", () => {
    const parsed = validateActivityUpdateSchema.safeParse({
      updateId: validUuid,
      decision: "approved",
      planningYearId: validUuid,
      kpiUpdates: [{ kpiId: validUuid, month: 4, actualValue: 85 }],
    });
    expect(parsed.success).toBe(true);
  });

  it("maps single active HC Head unique index error cleanly", () => {
    const msg = mapPostgresError({
      code: "23505",
      constraint: "uq_hc_members_single_active_head",
    });
    expect(msg).toContain("Head of Human Capital");
    expect(msg).toContain("1 akun aktif");
  });
});
