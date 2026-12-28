import { z } from "zod";

export const createDepartmentSchema = z.object({
  code: z
    .string()
    .trim()
    .max(20, "Kode divisi maksimal 20 karakter.")
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val.toUpperCase() : null))
    .refine((val) => val === null || /^[A-Z0-9_-]+$/.test(val), {
      message: "Kode divisi hanya boleh huruf, angka, '-' atau '_'.",
    }),
  name: z
    .string()
    .trim()
    .min(2, "Nama divisi minimal 2 karakter.")
    .max(120, "Nama divisi maksimal 120 karakter."),
  description: z
    .string()
    .trim()
    .max(500, "Deskripsi divisi maksimal 500 karakter.")
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

export const updateDepartmentSchema = createDepartmentSchema.extend({
  id: z.string().uuid("ID divisi tidak valid."),
});

export const deleteDepartmentSchema = z.object({
  id: z.string().uuid("ID divisi tidak valid."),
});

export type CreateDepartmentInput = z.input<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.input<typeof updateDepartmentSchema>;
export type DeleteDepartmentInput = z.input<typeof deleteDepartmentSchema>;
