import { z } from "zod";

export const exportFormatSchema = z.enum(["pdf", "docx", "xlsx"]);
export const exportDocumentTypeSchema = z.enum(["so", "jd", "bundle"]);
export const exportRankdirSchema = z.enum(["TB", "LR"]);

export const exportRequestSchema = z.object({
  type: exportDocumentTypeSchema,
  format: exportFormatSchema,
  positionId: z
    .string()
    .uuid("ID jabatan tidak valid.")
    .or(z.literal("all"))
    .optional(),
  showHolders: z.boolean().default(true),
  includeSignatures: z.boolean().default(true),
  rankdir: exportRankdirSchema.default("TB"),
});

export type ExportRequestInput = z.infer<typeof exportRequestSchema>;

const hexColorRegex = /^#[0-9A-Fa-f]{6}$/;

export const updateCompanySettingsSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, "Nama perusahaan minimal 2 karakter.")
    .max(160, "Nama perusahaan maksimal 160 karakter."),
  address: z
    .string()
    .trim()
    .max(300, "Alamat maksimal 300 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  primaryColor: z
    .string()
    .trim()
    .regex(hexColorRegex, "Warna utama harus berupa kode hex valid (contoh: #007643)."),
  preparedBy: z
    .string()
    .trim()
    .max(120, "Nama penanda tangan maksimal 120 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  reviewedBy: z
    .string()
    .trim()
    .max(120, "Nama penanda tangan maksimal 120 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  approvedBy: z
    .string()
    .trim()
    .max(120, "Nama penanda tangan maksimal 120 karakter.")
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export type UpdateCompanySettingsInput = z.input<
  typeof updateCompanySettingsSchema
>;
