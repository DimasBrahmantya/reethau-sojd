import { describe, expect, it } from "vitest";
import {
  calculateAchievementPct,
  classifyKpiStatus,
  deriveOverallReviewStatus,
  evaluateAnnualKpi,
  evaluateKpiForMonth,
  evaluateMonthlyKpi,
  getQuarterFromMonth,
  getQuarterMonths,
  isCorrectiveActionOverdue,
  normalizeKpiThresholds,
  summarizeKpiStatuses,
} from "@/lib/hc/kpi-status";

describe("KPI threshold normalization & classification", () => {
  it("uses default thresholds (100% On Track, 70% At Risk) when omitted", () => {
    expect(normalizeKpiThresholds()).toEqual({
      onTrackMinPct: 100,
      atRiskMinPct: 70,
    });

    expect(classifyKpiStatus(100)).toBe("on_track");
    expect(classifyKpiStatus(115)).toBe("on_track");
    expect(classifyKpiStatus(99.99)).toBe("at_risk");
    expect(classifyKpiStatus(70)).toBe("at_risk");
    expect(classifyKpiStatus(69.99)).toBe("critical");
    expect(classifyKpiStatus(0)).toBe("critical");
  });

  it("supports custom thresholds from hc_planning_years (e.g. > 90% On Track)", () => {
    const custom = { onTrackMinPct: 90.01, atRiskMinPct: 70 };
    expect(classifyKpiStatus(90.01, custom)).toBe("on_track");
    expect(classifyKpiStatus(95, custom)).toBe("on_track");
    expect(classifyKpiStatus(90, custom)).toBe("at_risk");
    expect(classifyKpiStatus(70, custom)).toBe("at_risk");
    expect(classifyKpiStatus(69.99, custom)).toBe("critical");

    const custom90 = { onTrackMinPct: 90, atRiskMinPct: 65 };
    expect(classifyKpiStatus(90, custom90)).toBe("on_track");
    expect(classifyKpiStatus(89.99, custom90)).toBe("at_risk");
    expect(classifyKpiStatus(65, custom90)).toBe("at_risk");
    expect(classifyKpiStatus(64.99, custom90)).toBe("critical");
  });

  it("falls back safely on invalid threshold inputs", () => {
    expect(
      normalizeKpiThresholds({ onTrackMinPct: 150, atRiskMinPct: -5 })
    ).toEqual({
      onTrackMinPct: 100,
      atRiskMinPct: 70,
    });
    expect(
      normalizeKpiThresholds({ onTrackMinPct: 80, atRiskMinPct: 85 })
    ).toEqual({
      onTrackMinPct: 80,
      atRiskMinPct: 70,
    });
  });
});

describe("calculateAchievementPct", () => {
  it("computes standard percentages rounded to 2 decimal places", () => {
    expect(calculateAchievementPct(50, 100)).toBe(50);
    expect(calculateAchievementPct(2, 3)).toBe(66.67);
    expect(calculateAchievementPct(125, 100)).toBe(125);
  });

  it("handles zero target, negative values, and DB numeric(6,2) upper bound", () => {
    expect(calculateAchievementPct(0, 0)).toBe(100);
    expect(calculateAchievementPct(10, 0)).toBe(100);
    expect(calculateAchievementPct(-5, 100)).toBe(0);
    expect(calculateAchievementPct(50000, 1)).toBe(999.99);
    expect(calculateAchievementPct(Number.NaN, 100)).toBe(0);
  });
});

describe("evaluateMonthlyKpi", () => {
  it("evaluates monthly target vs actual with deviation and status", () => {
    const onTrack = evaluateMonthlyKpi({
      month: 4,
      targetValue: 20,
      actualValue: 20,
    });
    expect(onTrack).toEqual({
      trackingFrequency: "monthly",
      month: 4,
      targetValue: 20,
      actualValue: 20,
      achievementPct: 100,
      deviationValue: 0,
      deviationPct: 0,
      status: "on_track",
    });

    const atRisk = evaluateMonthlyKpi({
      month: 4,
      targetValue: 20,
      actualValue: 16,
    });
    expect(atRisk.achievementPct).toBe(80);
    expect(atRisk.deviationValue).toBe(-4);
    expect(atRisk.deviationPct).toBe(-20);
    expect(atRisk.status).toBe("at_risk");

    const critical = evaluateMonthlyKpi({
      month: 4,
      targetValue: 20,
      actualValue: 12,
    });
    expect(critical.achievementPct).toBe(60);
    expect(critical.deviationValue).toBe(-8);
    expect(critical.status).toBe("critical");
  });

  it("respects custom planning year thresholds for monthly KPIs", () => {
    const result = evaluateMonthlyKpi({
      month: 6,
      targetValue: 100,
      actualValue: 92,
      thresholds: { onTrackMinPct: 90, atRiskMinPct: 70 },
    });
    expect(result.achievementPct).toBe(92);
    expect(result.status).toBe("on_track");
  });
});

describe("evaluateAnnualKpi (YTD pro-rata vs annual target)", () => {
  it("evaluates mid-year YTD actual against pro-rata target to avoid early-year bias", () => {
    // Annual target 120, reviewed in Month 3 -> pro-rata target = 30.
    // YTD actual = 30 -> 100% pro-rata (on_track), 25% of full annual target.
    const q1 = evaluateAnnualKpi({
      month: 3,
      annualTargetValue: 120,
      ytdActualValue: 30,
    });
    expect(q1.proRataTargetValue).toBe(30);
    expect(q1.proRataAchievementPct).toBe(100);
    expect(q1.annualAchievementPct).toBe(25);
    expect(q1.achievementPct).toBe(100);
    expect(q1.proRataDeviationValue).toBe(0);
    expect(q1.annualRemainingValue).toBe(90);
    expect(q1.status).toBe("on_track");
  });

  it("flags At Risk and Critical based on YTD pro-rata achievement", () => {
    // Month 6 -> pro-rata target = 60.
    const atRisk = evaluateAnnualKpi({
      month: 6,
      annualTargetValue: 120,
      ytdActualValue: 48, // 80% of 60
    });
    expect(atRisk.proRataTargetValue).toBe(60);
    expect(atRisk.proRataAchievementPct).toBe(80);
    expect(atRisk.annualAchievementPct).toBe(40);
    expect(atRisk.proRataDeviationValue).toBe(-12);
    expect(atRisk.status).toBe("at_risk");

    const critical = evaluateAnnualKpi({
      month: 6,
      annualTargetValue: 120,
      ytdActualValue: 30, // 50% of 60
    });
    expect(critical.proRataAchievementPct).toBe(50);
    expect(critical.status).toBe("critical");
  });

  it("converges pro-rata target with annual target in Month 12", () => {
    const dec = evaluateAnnualKpi({
      month: 12,
      annualTargetValue: 100,
      ytdActualValue: 95,
      thresholds: { onTrackMinPct: 90, atRiskMinPct: 70 },
    });
    expect(dec.proRataTargetValue).toBe(100);
    expect(dec.proRataAchievementPct).toBe(95);
    expect(dec.annualAchievementPct).toBe(95);
    expect(dec.annualRemainingValue).toBe(5);
    expect(dec.status).toBe("on_track");
  });
});

describe("evaluateKpiForMonth & aggregation helpers", () => {
  it("dispatches correctly between monthly and annual frequencies", () => {
    const monthly = evaluateKpiForMonth({
      trackingFrequency: "monthly",
      month: 3,
      targetValue: 10,
      actualValue: 8,
    });
    expect(monthly.trackingFrequency).toBe("monthly");
    expect(monthly.achievementPct).toBe(80);
    expect(monthly.status).toBe("at_risk");

    const annual = evaluateKpiForMonth({
      trackingFrequency: "annual",
      month: 6,
      targetValue: 120,
      actualValue: 60,
    });
    expect(annual.trackingFrequency).toBe("annual");
    expect(annual.achievementPct).toBe(100);
    expect(annual.status).toBe("on_track");
  });

  it("derives overall review status and summarizes KPI counts", () => {
    expect(deriveOverallReviewStatus([])).toBe("on_track");
    expect(deriveOverallReviewStatus(["on_track", "on_track"])).toBe("on_track");
    expect(deriveOverallReviewStatus(["on_track", "at_risk"])).toBe("at_risk");
    expect(deriveOverallReviewStatus(["on_track", "at_risk", "critical"])).toBe(
      "critical"
    );

    expect(
      summarizeKpiStatuses(["on_track", "on_track", "at_risk", "critical"])
    ).toEqual({
      total: 4,
      onTrack: 2,
      atRisk: 1,
      critical: 1,
    });
  });

  it("detects overdue corrective actions and maps quarters accurately", () => {
    expect(isCorrectiveActionOverdue("2026-03-10", "open", "2026-03-15")).toBe(
      true
    );
    expect(
      isCorrectiveActionOverdue("2026-03-15", "in_progress", "2026-03-15")
    ).toBe(false);
    expect(
      isCorrectiveActionOverdue("2026-03-10", "closed", "2026-03-15")
    ).toBe(false);

    expect(getQuarterMonths(1)).toEqual([1, 2, 3]);
    expect(getQuarterMonths(4)).toEqual([10, 11, 12]);
    expect(getQuarterFromMonth(1)).toBe(1);
    expect(getQuarterFromMonth(5)).toBe(2);
    expect(getQuarterFromMonth(9)).toBe(3);
    expect(getQuarterFromMonth(12)).toBe(4);
  });
});