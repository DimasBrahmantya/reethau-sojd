import { z } from "zod";

const uuidSchema = z.string().uuid("ID tidak valid.");
const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.");

const optionalNullableText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen, `Maksimal ${maxLen} karakter.`)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

export const upsertKpiMonthlyActualSchema = z.object({
  planningYearId: uuidSchema,
  kpiId: uuidSchema,
  month: z.coerce
    .number()
    .int("Bulan harus berupa angka bulat.")
    .min(1, "Bulan minimal 1.")
    .max(12, "Bulan maksimal 12."),
  targetValue: z.coerce
    .number()
    .min(0, "Target tidak boleh negatif.")
    .max(999999999999, "Nilai target terlalu besar.")
    .optional(),
  actualValue: z.coerce
    .number()
    .min(0, "Realisasi tidak boleh negatif.")
    .max(999999999999, "Nilai realisasi terlalu besar."),
  notes: optionalNullableText(1000),
});

export type UpsertKpiMonthlyActualInput = z.input<
  typeof upsertKpiMonthlyActualSchema
>;

export const upsertMonthlyReviewSchema = z.object({
  planningYearId: uuidSchema,
  month: z.coerce
    .number()
    .int("Bulan harus berupa angka bulat.")
    .min(1, "Bulan minimal 1.")
    .max(12, "Bulan maksimal 12."),
  summary: z
    .string()
    .trim()
    .min(3, "Ringkasan review bulanan minimal 3 karakter.")
    .max(4000, "Ringkasan maksimal 4000 karakter."),
  deviationsNotes: optionalNullableText(4000),
});

export type UpsertMonthlyReviewInput = z.input<typeof upsertMonthlyReviewSchema>;

export const createCorrectiveActionSchema = z.object({
  planningYearId: uuidSchema,
  monthlyReviewId: uuidSchema.optional().nullable(),
  programId: uuidSchema.optional().nullable(),
  kpiId: uuidSchema.optional().nullable(),
  actionType: z.enum(["recovery", "escalation"], {
    message: "Tipe aksi harus recovery atau escalation.",
  }),
  triggerStatus: z.enum(["at_risk", "critical"], {
    message: "Status pemicu harus at_risk atau critical.",
  }),
  issueDescription: z
    .string()
    .trim()
    .min(3, "Deskripsi deviasi/isu minimal 3 karakter.")
    .max(2000, "Deskripsi isu maksimal 2000 karakter."),
  actionPlan: z
    .string()
    .trim()
    .min(3, "Rencana aksi perbaikan minimal 3 karakter.")
    .max(2000, "Rencana aksi maksimal 2000 karakter."),
  ownerProfileId: uuidSchema,
  deadline: isoDateSchema,
});

export type CreateCorrectiveActionInput = z.input<
  typeof createCorrectiveActionSchema
>;

export const updateCorrectiveActionProgressSchema = z.object({
  actionId: uuidSchema,
  status: z.enum(["open", "in_progress", "resolved_pending_check"], {
    message: "Status progres tidak valid.",
  }),
  resolutionNote: optionalNullableText(2000),
});

export type UpdateCorrectiveActionProgressInput = z.input<
  typeof updateCorrectiveActionProgressSchema
>;

export const closeCorrectiveActionSchema = z.object({
  actionId: uuidSchema,
  resolutionNote: z
    .string()
    .trim()
    .min(3, "Catatan penutupan wajib diisi minimal 3 karakter.")
    .max(2000, "Catatan penutupan maksimal 2000 karakter."),
});

export type CloseCorrectiveActionInput = z.input<
  typeof closeCorrectiveActionSchema
>;

export const escalateCorrectiveActionSchema = z.object({
  actionId: uuidSchema,
  escalationNote: z
    .string()
    .trim()
    .min(3, "Catatan alasan eskalasi wajib diisi minimal 3 karakter.")
    .max(2000, "Catatan eskalasi maksimal 2000 karakter."),
});

export type EscalateCorrectiveActionInput = z.input<
  typeof escalateCorrectiveActionSchema
>;

export const upsertQuarterlyReviewSchema = z.object({
  planningYearId: uuidSchema,
  quarter: z.coerce
    .number()
    .int("Kuartal harus berupa angka bulat.")
    .min(1, "Kuartal minimal 1.")
    .max(4, "Kuartal maksimal 4."),
  strategicSummary: z
    .string()
    .trim()
    .min(3, "Evaluasi strategis kuartalan minimal 3 karakter.")
    .max(4000, "Evaluasi strategis maksimal 4000 karakter."),
  priorityUpdates: optionalNullableText(4000),
  nextCycleNotes: optionalNullableText(4000),
});

export type UpsertQuarterlyReviewInput = z.input<
  typeof upsertQuarterlyReviewSchema
>;