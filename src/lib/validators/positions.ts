import { z } from "zod";

const optionalUuidSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || z.string().uuid().safeParse(val).success, {
    message: "ID atasan tidak valid.",
  });

const optionalLevelSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined || val === "") return null;
    const parsed = Number(val);
    return Number.isNaN(parsed) ? NaN : Math.trunc(parsed);
  })
  .refine(
    (val) =>
      val === null || (!Number.isNaN(val) && val >= 1 && val <= 99),
    { message: "Level harus berupa angka 1 sampai 99." }
  );

const sortOrderSchema = z
  .union([z.number(), z.string(), z.null(), z.undefined()])
  .transform((val) => {
    if (val === null || val === undefined || val === "") return 0;
    const parsed = Number(val);
    return Number.isNaN(parsed) ? NaN : Math.trunc(parsed);
  })
  .refine(
    (val) => !Number.isNaN(val) && val >= 0 && val <= 9999,
    { message: "Urutan harus berupa angka 0 sampai 9999." }
  );

export const createPositionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Nama jabatan minimal 2 karakter.")
    .max(150, "Nama jabatan maksimal 150 karakter."),
  departmentId: z.string().uuid("Divisi wajib dipilih."),
  parentPositionId: optionalUuidSchema,
  level: optionalLevelSchema,
  sortOrder: sortOrderSchema,
  holderNames: z
    .array(
      z
        .string()
        .trim()
        .min(2, "Nama pemegang minimal 2 karakter.")
        .max(120, "Nama pemegang maksimal 120 karakter.")
    )
    .optional(),
});

export const updatePositionSchema = z.object({
  id: z.string().uuid("ID jabatan tidak valid."),
  name: z
    .string()
    .trim()
    .min(2, "Nama jabatan minimal 2 karakter.")
    .max(150, "Nama jabatan maksimal 150 karakter."),
  departmentId: z.string().uuid("Divisi wajib dipilih."),
  parentPositionId: optionalUuidSchema,
  level: optionalLevelSchema,
  sortOrder: sortOrderSchema,
});

export const deletePositionSchema = z.object({
  id: z.string().uuid("ID jabatan tidak valid."),
});

export const createEmployeeSchema = z.object({
  positionId: z.string().uuid("Jabatan wajib dipilih."),
  fullName: z
    .string()
    .trim()
    .min(2, "Nama pemegang jabatan minimal 2 karakter.")
    .max(120, "Nama pemegang jabatan maksimal 120 karakter."),
});

export const updateEmployeeSchema = z.object({
  id: z.string().uuid("ID pemegang jabatan tidak valid."),
  positionId: z.string().uuid("Jabatan wajib dipilih."),
  fullName: z
    .string()
    .trim()
    .min(2, "Nama pemegang jabatan minimal 2 karakter.")
    .max(120, "Nama pemegang jabatan maksimal 120 karakter."),
});

export const deleteEmployeeSchema = z.object({
  id: z.string().uuid("ID pemegang jabatan tidak valid."),
});

export const reparentPositionSchema = z.object({
  id: z.string().uuid("ID jabatan tidak valid."),
  parentPositionId: optionalUuidSchema,
});

export const swapPositionOrderSchema = z.object({
  sourceId: z.string().uuid("ID jabatan sumber tidak valid."),
  targetId: z.string().uuid("ID jabatan tujuan tidak valid."),
});

export type CreatePositionInput = z.input<typeof createPositionSchema>;
export type UpdatePositionInput = z.input<typeof updatePositionSchema>;
export type DeletePositionInput = z.input<typeof deletePositionSchema>;
export type CreateEmployeeInput = z.input<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.input<typeof updateEmployeeSchema>;
export type DeleteEmployeeInput = z.input<typeof deleteEmployeeSchema>;
export type ReparentPositionInput = z.input<typeof reparentPositionSchema>;
export type SwapPositionOrderInput = z.input<typeof swapPositionOrderSchema>;
