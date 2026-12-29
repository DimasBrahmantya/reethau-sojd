import { z } from "zod";

const cleanedStringArray = z
  .array(z.string().trim())
  .transform((items) => items.filter((item) => item.length > 0));

const optionalShortText = z
  .string()
  .trim()
  .max(60, "Maksimal 60 karakter.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const optionalDateSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || /^\d{4}-\d{2}-\d{2}$/.test(val), {
    message: "Format tanggal berlaku tidak valid (YYYY-MM-DD).",
  });

const optionalLongText = z
  .string()
  .trim()
  .max(500, "Maksimal 500 karakter.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const optionalExtraLongText = z
  .string()
  .trim()
  .max(2000, "Maksimal 2000 karakter.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const responsibilityInputSchema = z.union([
  z.string().trim(),
  z
    .object({
      area: z
        .string()
        .trim()
        .max(120, "Area tanggung jawab maksimal 120 karakter.")
        .optional()
        .nullable()
        .transform((v) => (v && v.length > 0 ? v : null)),
      description: z.string().trim(),
      output: z
        .string()
        .trim()
        .max(300, "Output/hasil maksimal 300 karakter.")
        .optional()
        .nullable()
        .transform((v) => (v && v.length > 0 ? v : null)),
    })
    .transform((obj) => {
      if (!obj.area && !obj.output) return obj.description;
      return obj;
    }),
]);

const cleanedResponsibilities = z
  .array(responsibilityInputSchema)
  .transform((items) =>
    items.filter((item) =>
      typeof item === "string"
        ? item.length > 0
        : item.description.length > 0
    )
  );

const workRelationshipInputSchema = z.union([
  z.string().trim(),
  z
    .object({
      party: z.string().trim(),
      purpose: z
        .string()
        .trim()
        .max(250, "Tujuan komunikasi maksimal 250 karakter.")
        .optional()
        .nullable()
        .transform((v) => (v && v.length > 0 ? v : null)),
    })
    .transform((obj) => {
      if (!obj.purpose) return obj.party;
      return obj;
    }),
]);

const cleanedWorkRelationships = z
  .array(workRelationshipInputSchema)
  .transform((items) =>
    items.filter((item) =>
      typeof item === "string" ? item.length > 0 : item.party.length > 0
    )
  );

const mercerIpeProfileSchema = z
  .object({
    positionClass: optionalShortText,
    impact: optionalLongText,
    communication: optionalLongText,
    innovation: optionalLongText,
    knowledge: optionalLongText,
    risk: optionalLongText,
  })
  .optional()
  .nullable()
  .transform((val) => {
    if (!val) return null;
    if (
      !val.positionClass &&
      !val.impact &&
      !val.communication &&
      !val.innovation &&
      !val.knowledge &&
      !val.risk
    ) {
      return null;
    }
    return val;
  });

const performanceIndicatorInputSchema = z.union([
  z.string().trim().transform((val) => ({ indicator: val, metric: null as string | null })),
  z.object({
    indicator: z.string().trim(),
    metric: z
      .string()
      .trim()
      .max(120, "Satuan/metrik maksimal 120 karakter.")
      .optional()
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
  }),
]);

const performanceIndicatorsSchema = z
  .array(performanceIndicatorInputSchema)
  .optional()
  .nullable()
  .transform((items) => {
    if (!items) return null;
    const cleaned = items.filter((item) => item.indicator.length > 0);
    return cleaned.length > 0 ? cleaned : null;
  });

const competenciesSchema = z
  .object({
    core: cleanedStringArray.optional().default([]),
    managerial: cleanedStringArray.optional().default([]),
    technical: cleanedStringArray.optional().default([]),
  })
  .optional()
  .nullable()
  .transform((val) => {
    if (!val) return null;
    if (
      val.core.length === 0 &&
      val.managerial.length === 0 &&
      val.technical.length === 0
    ) {
      return null;
    }
    return val;
  });

const jobDescriptionPayloadSchema = z.object({
  jobPurpose: z
    .string()
    .trim()
    .min(10, "Tujuan jabatan minimal 10 karakter.")
    .max(4000, "Tujuan jabatan terlalu panjang."),
  responsibilities: cleanedResponsibilities.refine((arr) => arr.length > 0, {
    message: "Minimal satu tugas dan tanggung jawab harus diisi.",
  }),
  authorities: cleanedStringArray.refine((arr) => arr.length > 0, {
    message: "Minimal satu wewenang harus diisi.",
  }),
  jobDimensions: cleanedStringArray
    .optional()
    .nullable()
    .transform((arr) => (arr && arr.length > 0 ? arr : null)),
  keyChallenges: cleanedStringArray
    .optional()
    .nullable()
    .transform((arr) => (arr && arr.length > 0 ? arr : null)),
  qualifications: cleanedStringArray.refine((arr) => arr.length > 0, {
    message: "Minimal satu kualifikasi jabatan harus diisi.",
  }),
  competencies: competenciesSchema,
  workRelationships: z.object({
    internal: cleanedWorkRelationships,
    external: cleanedWorkRelationships,
  }),
  performanceIndicators: performanceIndicatorsSchema,
  workingConditions: optionalExtraLongText,
  mercerIpeProfile: mercerIpeProfileSchema,
  documentCode: optionalShortText,
  effectiveDate: optionalDateSchema,
  nextReviewDate: optionalDateSchema,
  changeSummary: optionalLongText,
});

export const createJobDescriptionDraftSchema =
  jobDescriptionPayloadSchema.extend({
    positionId: z.string().uuid("Jabatan wajib dipilih."),
  });

export const updateJobDescriptionDraftSchema =
  jobDescriptionPayloadSchema.extend({
    id: z.string().uuid("ID Job Description tidak valid."),
  });

export const jobDescriptionIdSchema = z.object({
  id: z.string().uuid("ID Job Description tidak valid."),
});

export type CreateJobDescriptionDraftInput = z.input<
  typeof createJobDescriptionDraftSchema
>;
export type UpdateJobDescriptionDraftInput = z.input<
  typeof updateJobDescriptionDraftSchema
>;
export type JobDescriptionIdInput = z.input<typeof jobDescriptionIdSchema>;
