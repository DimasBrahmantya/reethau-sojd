import { z } from "zod";

const uuidSchema = z.string().uuid("ID tidak valid.");
const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD.");

const optionalNoteSchema = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} karakter.`)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

export const upsertMonthlyPlanSchema = z.object({
  planningYearId: uuidSchema,
  month: z.coerce.number().int().min(1).max(12),
  title: z
    .string()
    .trim()
    .min(3, "Judul Monthly Work Plan minimal 3 karakter.")
    .max(200, "Judul maksimal 200 karakter."),
  previousMonthNotes: optionalNoteSchema(4000),
  monthlyPriorities: z
    .array(z.string().trim().min(1).max(240))
    .max(20, "Maksimal 20 prioritas bulanan.")
    .default([]),
  kpiBudgetConfirmed: z.boolean().default(false),
  kpiBudgetNotes: optionalNoteSchema(3000),
});

export type UpsertMonthlyPlanInput = z.infer<typeof upsertMonthlyPlanSchema>;

export const upsertMonthlyPlanProgramSchema = z.object({
  monthlyPlanId: uuidSchema,
  programId: uuidSchema,
  milestones: z
    .array(z.string().trim().min(1).max(240))
    .max(20, "Maksimal 20 milestone per program.")
    .default([]),
  budgetAllocation: z.coerce
    .number()
    .finite("Alokasi budget tidak valid.")
    .min(0, "Alokasi budget tidak boleh negatif.")
    .default(0),
  kpiFocusNotes: optionalNoteSchema(2000),
});

export type UpsertMonthlyPlanProgramInput = z.infer<
  typeof upsertMonthlyPlanProgramSchema
>;

export const removeMonthlyPlanProgramSchema = z.object({
  monthlyPlanId: uuidSchema,
  programId: uuidSchema,
});

export type RemoveMonthlyPlanProgramInput = z.infer<
  typeof removeMonthlyPlanProgramSchema
>;

export const createMonthlyActivitySchema = z
  .object({
    monthlyPlanId: uuidSchema,
    programId: uuidSchema,
    title: z
      .string()
      .trim()
      .min(3, "Judul aktivitas minimal 3 karakter.")
      .max(200, "Judul aktivitas maksimal 200 karakter."),
    description: optionalNoteSchema(2000),
    picProfileId: uuidSchema,
    startDate: isoDateSchema,
    dueDate: isoDateSchema,
    weight: z.coerce
      .number()
      .finite("Bobot tidak valid.")
      .gt(0, "Bobot harus lebih besar dari 0.")
      .max(100, "Bobot maksimal 100.")
      .default(1),
    budgetPlan: z.coerce
      .number()
      .finite("Rencana anggaran tidak valid.")
      .min(0, "Rencana anggaran tidak boleh negatif.")
      .default(0),
  })
  .superRefine((data, ctx) => {
    if (data.dueDate < data.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dueDate"],
        message: "Due date tidak boleh lebih awal dari tanggal mulai.",
      });
    }
  });

export type CreateMonthlyActivityInput = z.infer<
  typeof createMonthlyActivitySchema
>;

export const assignExistingActivityToMonthlyPlanSchema = z.object({
  monthlyPlanId: uuidSchema,
  activityId: uuidSchema,
  picProfileId: uuidSchema,
  dueDate: isoDateSchema,
  budgetPlan: z.coerce
    .number()
    .finite("Rencana anggaran tidak valid.")
    .min(0, "Rencana anggaran tidak boleh negatif."),
});

export type AssignExistingActivityToMonthlyPlanInput = z.infer<
  typeof assignExistingActivityToMonthlyPlanSchema
>;

export const unlinkMonthlyActivitySchema = z.object({
  monthlyPlanId: uuidSchema,
  activityId: uuidSchema,
});

export type UnlinkMonthlyActivityInput = z.infer<
  typeof unlinkMonthlyActivitySchema
>;

export const submitMonthlyPlanSchema = z.object({
  monthlyPlanId: uuidSchema,
});

export type SubmitMonthlyPlanInput = z.infer<typeof submitMonthlyPlanSchema>;

export const reviewMonthlyPlanSchema = z
  .object({
    monthlyPlanId: uuidSchema,
    decision: z.enum(["published", "revision_required"], {
      error: "Keputusan review tidak valid.",
    }),
    reviewNote: optionalNoteSchema(2000),
  })
  .superRefine((data, ctx) => {
    if (
      data.decision === "revision_required" &&
      (!data.reviewNote || data.reviewNote.length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reviewNote"],
        message:
          "Catatan revisi wajib diisi (minimal 3 karakter) saat mengembalikan Monthly Plan.",
      });
    }
  });

export type ReviewMonthlyPlanInput = z.infer<typeof reviewMonthlyPlanSchema>;

export const reopenMonthlyPlanSchema = z.object({
  monthlyPlanId: uuidSchema,
  reason: z
    .string()
    .trim()
    .min(5, "Alasan pembukaan kembali minimal 5 karakter.")
    .max(2000, "Alasan maksimal 2.000 karakter."),
});

export type ReopenMonthlyPlanInput = z.infer<typeof reopenMonthlyPlanSchema>;
