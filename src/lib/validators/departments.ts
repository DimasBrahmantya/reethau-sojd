import { z } from "zod";

const optionalParentUuidSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || z.string().uuid().safeParse(val).success, {
    message: "ID unit induk tidak valid.",
  });

export const unitTypeSchema = z
  .enum(["direktorat", "divisi", "departemen"])
  .optional()
  .default("divisi");

export const createDepartmentSchema = z.object({
  code: z
    .string()
    .trim()
    .max(20, "Kode unit maksimal 20 karakter.")
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val.toUpperCase() : null))
    .refine((val) => val === null || /^[A-Z0-9_-]+$/.test(val), {
      message: "Kode unit hanya boleh huruf, angka, '-' atau '_'.",
    }),
  name: z
    .string()
    .trim()
    .min(2, "Nama unit minimal 2 karakter.")
    .max(120, "Nama unit maksimal 120 karakter."),
  unitType: unitTypeSchema,
  parentId: optionalParentUuidSchema,
  description: z
    .string()
    .trim()
    .max(500, "Deskripsi unit maksimal 500 karakter.")
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
});

export const updateDepartmentSchema = createDepartmentSchema.extend({
  id: z.string().uuid("ID unit tidak valid."),
});

export const deleteDepartmentSchema = z.object({
  id: z.string().uuid("ID unit tidak valid."),
});

export type CreateDepartmentInput = z.input<typeof createDepartmentSchema>;
export type UpdateDepartmentInput = z.input<typeof updateDepartmentSchema>;
export type DeleteDepartmentInput = z.input<typeof deleteDepartmentSchema>;
