import { z } from "zod";

export const createChangeRequestSchema = z.object({
  requestType: z.enum(["so", "jd"], {
    message: "Pilih jenis pengajuan (Bagan SO atau Job Description).",
  }),
  title: z
    .string()
    .trim()
    .min(4, "Judul pengajuan minimal 4 karakter.")
    .max(160, "Judul pengajuan maksimal 160 karakter."),
  departmentId: z
    .string()
    .uuid("Unit organisasi tidak valid.")
    .nullable()
    .optional(),
  positionId: z
    .string()
    .uuid("Jabatan tidak valid.")
    .nullable()
    .optional(),
  description: z
    .string()
    .trim()
    .min(10, "Uraian usulan perubahan minimal 10 karakter.")
    .max(4000, "Uraian usulan maksimal 4000 karakter."),
  reason: z
    .string()
    .trim()
    .max(2000, "Alasan perubahan maksimal 2000 karakter.")
    .nullable()
    .optional(),
});

export const reviewChangeRequestSchema = z
  .object({
    id: z.string().uuid("ID pengajuan tidak valid."),
    decision: z.enum(["approved", "rejected"], {
      message: "Keputusan approval tidak valid.",
    }),
    reviewNote: z
      .string()
      .trim()
      .max(2000, "Catatan peninjauan maksimal 2000 karakter.")
      .nullable()
      .optional(),
  })
  .refine(
    (data) =>
      data.decision !== "rejected" ||
      (typeof data.reviewNote === "string" && data.reviewNote.trim().length >= 3),
    {
      message: "Harap isi catatan alasan penolakan minimal 3 karakter.",
      path: ["reviewNote"],
    }
  );

export const cancelChangeRequestSchema = z.object({
  id: z.string().uuid("ID pengajuan tidak valid."),
});

export type CreateChangeRequestInput = z.infer<typeof createChangeRequestSchema>;
export type ReviewChangeRequestInput = z.infer<typeof reviewChangeRequestSchema>;
export type CancelChangeRequestInput = z.infer<typeof cancelChangeRequestSchema>;
