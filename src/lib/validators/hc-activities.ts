import { z } from "zod";

const uuidSchema = z.string().uuid("ID tidak valid.");

export const submitActivityProgressSchema = z.object({
  activityId: uuidSchema,
  reportedProgressPct: z.coerce
    .number()
    .finite("Persentase progres tidak valid.")
    .min(0, "Persentase progres minimal 0%.")
    .max(100, "Persentase progres maksimal 100%."),
  reportedBudgetActual: z.coerce
    .number()
    .finite("Realisasi anggaran tidak valid.")
    .min(0, "Realisasi anggaran tidak boleh negatif."),
  progressNote: z
    .string()
    .trim()
    .min(3, "Catatan pelaksanaan minimal 3 karakter.")
    .max(4000, "Catatan pelaksanaan maksimal 4.000 karakter."),
});

export type SubmitActivityProgressInput = z.infer<
  typeof submitActivityProgressSchema
>;

export const validationKpiUpdateItemSchema = z.object({
  kpiId: uuidSchema,
  month: z.coerce.number().int().min(1).max(12),
  actualValue: z.coerce
    .number()
    .finite("Nilai realisasi KPI tidak valid.")
    .min(0, "Nilai realisasi KPI tidak boleh negatif."),
});

export const validateActivityUpdateSchema = z
  .object({
    updateId: uuidSchema,
    decision: z.enum(["approved", "returned"], {
      error: "Keputusan validasi tidak valid.",
    }),
    validationNote: z
      .string()
      .trim()
      .max(2000, "Catatan validasi maksimal 2.000 karakter.")
      .optional()
      .transform((v) => (v && v.length > 0 ? v : null)),
    planningYearId: uuidSchema.optional(),
    kpiUpdates: z.array(validationKpiUpdateItemSchema).max(20).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision === "returned" &&
      (!data.validationNote || data.validationNote.length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["validationNote"],
        message:
          "Catatan koreksi wajib diisi (minimal 3 karakter) saat mengembalikan progres aktivitas.",
      });
    }
  });

export type ValidateActivityUpdateInput = z.infer<
  typeof validateActivityUpdateSchema
>;