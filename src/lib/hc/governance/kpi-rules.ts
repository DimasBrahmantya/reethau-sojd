export type KpiDirection = "higher_better" | "lower_better";
export type KpiHealth = "on_track" | "at_risk" | "off_track";
export type KpiTrend = "improving" | "stable" | "worsening" | "na";

export interface KpiComputation {
  gap: number | null;
  achievementPct: number | null;
  status: KpiHealth | null;
}

const ACHIEVEMENT_CAP = 200;

/** Achievement is capped so a zero actual on a lower-is-better KPI does not explode. */
export function computeKpi(
  target: number,
  actual: number | null,
  direction: KpiDirection,
  onTrackThreshold: number,
  atRiskThreshold: number
): KpiComputation {
  if (actual == null) return { gap: null, achievementPct: null, status: null };

  let achievement: number;
  if (direction === "higher_better") {
    achievement = target === 0 ? (actual >= 0 ? 100 : 0) : (actual / target) * 100;
  } else {
    achievement = actual === 0 ? ACHIEVEMENT_CAP : (target / actual) * 100;
  }
  achievement = Math.min(Math.max(achievement, 0), ACHIEVEMENT_CAP);

  const status: KpiHealth =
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

export function computeTrend(
  current: number | null,
  previous: number | null
): KpiTrend {
  if (current == null || previous == null) return "na";
  const delta = current - previous;
  if (delta > 2) return "improving";
  if (delta < -2) return "worsening";
  return "stable";
}

export function previousMonthPeriod(period: string): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export const KPI_HEALTH_TONES = {
  on_track: { label: "On Track", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  at_risk: { label: "At Risk", className: "bg-amber-50 text-amber-700 border-amber-200" },
  off_track: { label: "Off Track", className: "bg-red-50 text-red-700 border-red-200" },
} as const;

export const KPI_TREND_TONES = {
  improving: { label: "Membaik", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  stable: { label: "Stabil", className: "bg-slate-100 text-slate-600 border-slate-200" },
  worsening: { label: "Memburuk", className: "bg-red-50 text-red-700 border-red-200" },
  na: { label: "-", className: "bg-slate-100 text-slate-600 border-slate-200" },
} as const;

export const KPI_PERIOD_OPTIONS = [
  { value: "monthly", label: "Bulanan" },
  { value: "quarterly", label: "Kuartalan" },
  { value: "annually", label: "Tahunan" },
];

export const KPI_DIRECTION_OPTIONS = [
  { value: "higher_better", label: "Semakin tinggi semakin baik" },
  { value: "lower_better", label: "Semakin rendah semakin baik" },
];

export const KPI_DATA_STATUS_TONES = {
  recorded: { label: "Tercatat", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  not_due: { label: "Belum Jatuh Tempo", className: "bg-amber-50 text-amber-700 border-amber-200" },
  no_data: { label: "Data Belum Tersedia", className: "bg-slate-100 text-slate-600 border-slate-200" },
} as const;

export const KPI_DATA_STATUS_OPTIONS = [
  { value: "recorded", label: "Tercatat" },
  { value: "not_due", label: "Belum Jatuh Tempo" },
  { value: "no_data", label: "Data Belum Tersedia" },
];
