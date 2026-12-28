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

const jobDescriptionPayloadSchema = z.object({
  jobPurpose: z
    .string()
    .trim()
    .min(10, "Tujuan jabatan minimal 10 karakter.")
    .max(4000, "Tujuan jabatan terlalu panjang."),
  responsibilities: cleanedStringArray.refine((arr) => arr.length > 0, {
    message: "Minimal satu tugas dan tanggung jawab harus diisi.",
  }),
  authorities: cleanedStringArray.refine((arr) => arr.length > 0, {
    message: "Minimal satu wewenang harus diisi.",
  }),
  qualifications: cleanedStringArray.refine((arr) => arr.length > 0, {
    message: "Minimal satu kualifikasi jabatan harus diisi.",
  }),
  workRelationships: z.object({
    internal: cleanedStringArray,
    external: cleanedStringArray,
  }),
  performanceIndicators: cleanedStringArray
    .optional()
    .nullable()
    .transform((arr) => (arr && arr.length > 0 ? arr : null)),
  documentCode: optionalShortText,
  effectiveDate: optionalDateSchema,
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
