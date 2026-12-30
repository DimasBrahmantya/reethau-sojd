import { z } from "zod";

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const optionalUuidSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || z.string().uuid().safeParse(val).success, {
    message: "ID referensi tidak valid.",
  });

const optionalCodeSchema = (maxLen = 20) =>
  z
    .string()
    .trim()
    .max(maxLen, `Kode maksimal ${maxLen} karakter.`)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val.toUpperCase() : null))
    .refine((val) => val === null || /^[A-Z0-9._-]+$/.test(val), {
      message: "Kode hanya boleh huruf, angka, titik, '-' atau '_'.",
    });

const optionalTextSchema = (maxLen: number, label: string) =>
  z
    .string()
    .trim()
    .max(maxLen, `${label} maksimal ${maxLen} karakter.`)
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null));

const isoDateSchema = (label: string) =>
  z
    .string()
    .trim()
    .regex(ISO_DATE_REGEX, `${label} harus berformat YYYY-MM-DD.`);

// ============================================================================
// Planning Year
// ============================================================================

export const createPlanningYearSchema = z.object({
  year: z.coerce
    .number()
    .int("Tahun harus berupa bilangan bulat.")
    .min(2020, "Tahun minimal 2020.")
    .max(2100, "Tahun maksimal 2100."),
  title: z
    .string()
    .trim()
    .min(3, "Judul perencanaan minimal 3 karakter.")
    .max(160, "Judul perencanaan maksimal 160 karakter."),
  strategySummary: optionalTextSchema(4000, "Ringkasan strategi HC"),
});

export const updatePlanningYearSchema = z.object({
  id: z.string().uuid("ID tahun perencanaan tidak valid."),
  title: z
    .string()
    .trim()
    .min(3, "Judul perencanaan minimal 3 karakter.")
    .max(160, "Judul perencanaan maksimal 160 karakter."),
  strategySummary: optionalTextSchema(4000, "Ringkasan strategi HC"),
});

export const deletePlanningYearSchema = z.object({
  id: z.string().uuid("ID tahun perencanaan tidak valid."),
});

export const lockPlanningYearSchema = z.object({
  planningYearId: z.string().uuid("ID tahun perencanaan tidak valid."),
});

export const unlockPlanningYearSchema = z.object({
  planningYearId: z.string().uuid("ID tahun perencanaan tidak valid."),
  reason: z
    .string()
    .trim()
    .min(5, "Alasan pembukaan kunci minimal 5 karakter.")
    .max(500, "Alasan pembukaan kunci maksimal 500 karakter."),
});

export const updateKpiThresholdsSchema = z
  .object({
    planningYearId: z.string().uuid("ID tahun perencanaan tidak valid."),
    onTrackMinPct: z.coerce
      .number()
      .finite("Batas On Track tidak valid.")
      .gt(0, "Batas On Track harus lebih besar dari 0%.")
      .max(100, "Batas On Track maksimal 100%."),
    atRiskMinPct: z.coerce
      .number()
      .finite("Batas At Risk tidak valid.")
      .min(0, "Batas At Risk minimal 0%.")
      .lt(100, "Batas At Risk harus kurang dari 100%."),
  })
  .refine((data) => data.atRiskMinPct < data.onTrackMinPct, {
    message: "Batas At Risk harus lebih kecil dari batas On Track.",
    path: ["atRiskMinPct"],
  });

// ============================================================================
// Objectives
// ============================================================================

export const objectivePrioritySchema = z.enum(["high", "medium", "low"]);

export const createObjectiveSchema = z.object({
  planningYearId: z.string().uuid("ID tahun perencanaan tidak valid."),
  code: optionalCodeSchema(20),
  title: z
    .string()
    .trim()
    .min(3, "Judul objective minimal 3 karakter.")
    .max(160, "Judul objective maksimal 160 karakter."),
  description: optionalTextSchema(1000, "Deskripsi objective"),
  priority: objectivePrioritySchema.default("medium"),
  sortOrder: z.coerce
    .number()
    .int("Urutan harus bilangan bulat.")
    .min(0, "Urutan minimal 0.")
    .max(9999, "Urutan maksimal 9999.")
    .optional()
    .default(10),
});

export const updateObjectiveSchema = createObjectiveSchema
  .omit({ planningYearId: true })
  .extend({
    id: z.string().uuid("ID objective tidak valid."),
  });

export const deleteObjectiveSchema = z.object({
  id: z.string().uuid("ID objective tidak valid."),
});

// ============================================================================
// Workstreams
// ============================================================================

export const createWorkstreamSchema = z.object({
  planningYearId: z.string().uuid("ID tahun perencanaan tidak valid."),
  objectiveId: optionalUuidSchema,
  code: optionalCodeSchema(20),
  name: z
    .string()
    .trim()
    .min(2, "Nama workstream minimal 2 karakter.")
    .max(140, "Nama workstream maksimal 140 karakter."),
  description: optionalTextSchema(1000, "Deskripsi workstream"),
  sortOrder: z.coerce
    .number()
    .int("Urutan harus bilangan bulat.")
    .min(0, "Urutan minimal 0.")
    .max(9999, "Urutan maksimal 9999.")
    .optional()
    .default(10),
});

export const updateWorkstreamSchema = createWorkstreamSchema
  .omit({ planningYearId: true })
  .extend({
    id: z.string().uuid("ID workstream tidak valid."),
  });

export const deleteWorkstreamSchema = z.object({
  id: z.string().uuid("ID workstream tidak valid."),
});

// ============================================================================
// Programs
// ============================================================================

const deliverablesSchema = z
  .array(z.string().trim().max(240, "Setiap deliverable maksimal 240 karakter."))
  .max(30, "Maksimal 30 deliverables per program.")
  .optional()
  .default([])
  .transform((items) => items.filter((item) => item.length > 0));

const programBaseFields = {
  workstreamId: z.string().uuid("Workstream wajib dipilih."),
  code: optionalCodeSchema(24),
  title: z
    .string()
    .trim()
    .min(3, "Judul program minimal 3 karakter.")
    .max(180, "Judul program maksimal 180 karakter."),
  description: optionalTextSchema(2000, "Deskripsi program"),
  deliverables: deliverablesSchema,
  startDate: isoDateSchema("Tanggal mulai"),
  endDate: isoDateSchema("Tanggal selesai"),
};

export const createProgramSchema = z
  .object({
    planningYearId: z.string().uuid("ID tahun perencanaan tidak valid."),
    ...programBaseFields,
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "Tanggal selesai tidak boleh lebih awal dari tanggal mulai.",
    path: ["endDate"],
  });

export const updateProgramSchema = z
  .object({
    id: z.string().uuid("ID program tidak valid."),
    ...programBaseFields,
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: "Tanggal selesai tidak boleh lebih awal dari tanggal mulai.",
    path: ["endDate"],
  });

export const deleteProgramSchema = z.object({
  id: z.string().uuid("ID program tidak valid."),
});

export const submitProgramSchema = z.object({
  programId: z.string().uuid("ID program tidak valid."),
});

export const reviewProgramSchema = z
  .object({
    programId: z.string().uuid("ID program tidak valid."),
    decision: z.enum(["approve", "revise"]),
    reviewNote: optionalTextSchema(1000, "Catatan review"),
  })
  .refine(
    (data) =>
      data.decision === "approve" ||
      (typeof data.reviewNote === "string" && data.reviewNote.trim().length >= 3),
    {
      message: "Catatan revisi wajib diisi (minimal 3 karakter) saat mengembalikan program.",
      path: ["reviewNote"],
    }
  );

export const reopenProgramSchema = z.object({
  programId: z.string().uuid("ID program tidak valid."),
  reason: z
    .string()
    .trim()
    .min(5, "Alasan pembukaan revisi program minimal 5 karakter.")
    .max(500, "Alasan pembukaan revisi program maksimal 500 karakter."),
});

// ============================================================================
// Program KPIs
// ============================================================================

export const kpiFrequencySchema = z.enum(["monthly", "annual"]);

export const monthlyTargetEntrySchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  targetValue: z.coerce
    .number()
    .finite("Target bulanan tidak valid.")
    .min(0, "Target bulanan tidak boleh negatif."),
});

const kpiBaseObject = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama KPI minimal 2 karakter.")
    .max(180, "Nama KPI maksimal 180 karakter."),
  trackingFrequency: kpiFrequencySchema,
  unit: z
    .string()
    .trim()
    .min(1, "Satuan KPI wajib diisi.")
    .max(30, "Satuan KPI maksimal 30 karakter.")
    .default("%"),
  targetValue: z.coerce
    .number()
    .finite("Target tahunan tidak valid.")
    .min(0, "Target tahunan tidak boleh negatif."),
  monthlyTargets: z.array(monthlyTargetEntrySchema).optional().default([]),
});

function validateMonthlyTargets(
  data: {
    trackingFrequency: "monthly" | "annual";
    monthlyTargets: Array<{ month: number; targetValue: number }>;
  },
  ctx: z.RefinementCtx
) {
  if (data.trackingFrequency === "monthly") {
    const seen = new Set<number>();
    for (const entry of data.monthlyTargets) {
      if (seen.has(entry.month)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Bulan ${entry.month} terduplikasi pada target bulanan.`,
          path: ["monthlyTargets"],
        });
        break;
      }
      seen.add(entry.month);
    }
  }
}

export const createProgramKpiSchema = kpiBaseObject
  .extend({
    programId: z.string().uuid("ID program tidak valid."),
  })
  .superRefine(validateMonthlyTargets);

export const updateProgramKpiSchema = kpiBaseObject
  .extend({
    id: z.string().uuid("ID KPI tidak valid."),
  })
  .superRefine(validateMonthlyTargets);

export const deleteProgramKpiSchema = z.object({
  id: z.string().uuid("ID KPI tidak valid."),
});

// ============================================================================
// Activities (Rincian Aktivitas & Budget Plan)
// ============================================================================

const activityBaseFields = {
  title: z
    .string()
    .trim()
    .min(3, "Judul aktivitas minimal 3 karakter.")
    .max(180, "Judul aktivitas maksimal 180 karakter."),
  description: optionalTextSchema(1000, "Deskripsi aktivitas"),
  picProfileId: optionalUuidSchema,
  supervisorProfileId: optionalUuidSchema,
  startDate: isoDateSchema("Tanggal mulai aktivitas"),
  dueDate: isoDateSchema("Tanggal selesai aktivitas"),
  weight: z.coerce
    .number()
    .finite("Bobot tidak valid.")
    .gt(0, "Bobot aktivitas harus lebih besar dari 0.")
    .max(1000, "Bobot aktivitas maksimal 1000.")
    .default(1),
  budgetPlan: z.coerce
    .number()
    .finite("Rencana anggaran tidak valid.")
    .min(0, "Rencana anggaran tidak boleh negatif.")
    .default(0),
};

export const createActivitySchema = z
  .object({
    programId: z.string().uuid("ID program tidak valid."),
    ...activityBaseFields,
  })
  .refine((data) => data.dueDate >= data.startDate, {
    message: "Tenggat aktivitas tidak boleh lebih awal dari tanggal mulai.",
    path: ["dueDate"],
  });

export const updateActivitySchema = z
  .object({
    id: z.string().uuid("ID aktivitas tidak valid."),
    ...activityBaseFields,
  })
  .refine((data) => data.dueDate >= data.startDate, {
    message: "Tenggat aktivitas tidak boleh lebih awal dari tanggal mulai.",
    path: ["dueDate"],
  });

export const deleteActivitySchema = z.object({
  id: z.string().uuid("ID aktivitas tidak valid."),
});

// Exported Input Types
export type CreatePlanningYearInput = z.input<typeof createPlanningYearSchema>;
export type UpdatePlanningYearInput = z.input<typeof updatePlanningYearSchema>;
export type DeletePlanningYearInput = z.input<typeof deletePlanningYearSchema>;
export type LockPlanningYearInput = z.input<typeof lockPlanningYearSchema>;
export type UnlockPlanningYearInput = z.input<typeof unlockPlanningYearSchema>;
export type UpdateKpiThresholdsInput = z.input<typeof updateKpiThresholdsSchema>;

export type CreateObjectiveInput = z.input<typeof createObjectiveSchema>;
export type UpdateObjectiveInput = z.input<typeof updateObjectiveSchema>;
export type DeleteObjectiveInput = z.input<typeof deleteObjectiveSchema>;

export type CreateWorkstreamInput = z.input<typeof createWorkstreamSchema>;
export type UpdateWorkstreamInput = z.input<typeof updateWorkstreamSchema>;
export type DeleteWorkstreamInput = z.input<typeof deleteWorkstreamSchema>;

export type CreateProgramInput = z.input<typeof createProgramSchema>;
export type UpdateProgramInput = z.input<typeof updateProgramSchema>;
export type DeleteProgramInput = z.input<typeof deleteProgramSchema>;
export type SubmitProgramInput = z.input<typeof submitProgramSchema>;
export type ReviewProgramInput = z.input<typeof reviewProgramSchema>;
export type ReopenProgramInput = z.input<typeof reopenProgramSchema>;

export type CreateProgramKpiInput = z.input<typeof createProgramKpiSchema>;
export type UpdateProgramKpiInput = z.input<typeof updateProgramKpiSchema>;
export type DeleteProgramKpiInput = z.input<typeof deleteProgramKpiSchema>;

export type CreateActivityInput = z.input<typeof createActivitySchema>;
export type UpdateActivityInput = z.input<typeof updateActivitySchema>;
export type DeleteActivityInput = z.input<typeof deleteActivitySchema>;
