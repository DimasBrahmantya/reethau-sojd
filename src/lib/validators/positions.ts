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

const optionalCodeSchema = z
  .string()
  .trim()
  .max(40, "Kode jabatan maksimal 40 karakter.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val.toUpperCase() : null))
  .refine((val) => val === null || /^[A-Z0-9/_-]+$/.test(val), {
    message: "Kode jabatan hanya boleh huruf, angka, '/', '-', atau '_'.",
  });

const optionalShortFieldSchema = z
  .string()
  .trim()
  .max(60, "Maksimal 60 karakter.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

const nodeTypeSchema = z
  .enum(["structural", "assistant"])
  .optional()
  .default("structural");

export const createPositionSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nama jabatan minimal 2 karakter.")
      .max(150, "Nama jabatan maksimal 150 karakter."),
    code: optionalCodeSchema,
    departmentId: z.string().uuid("Divisi wajib dipilih."),
    parentPositionId: optionalUuidSchema,
    functionalParentId: optionalUuidSchema,
    grade: optionalShortFieldSchema,
    workLocation: optionalShortFieldSchema,
    nodeType: nodeTypeSchema,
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
  })
  .refine(
    (data) =>
      !data.functionalParentId ||
      data.functionalParentId !== data.parentPositionId,
    {
      message: "Atasan koordinasi tidak boleh sama dengan atasan langsung.",
      path: ["functionalParentId"],
    }
  );

export const updatePositionSchema = z
  .object({
    id: z.string().uuid("ID jabatan tidak valid."),
    name: z
      .string()
      .trim()
      .min(2, "Nama jabatan minimal 2 karakter.")
      .max(150, "Nama jabatan maksimal 150 karakter."),
    code: optionalCodeSchema,
    departmentId: z.string().uuid("Divisi wajib dipilih."),
    parentPositionId: optionalUuidSchema,
    functionalParentId: optionalUuidSchema,
    grade: optionalShortFieldSchema,
    workLocation: optionalShortFieldSchema,
    nodeType: nodeTypeSchema,
    level: optionalLevelSchema,
    sortOrder: sortOrderSchema,
  })
  .refine(
    (data) => !data.functionalParentId || data.functionalParentId !== data.id,
    {
      message: "Jabatan tidak boleh berkoordinasi ke dirinya sendiri.",
      path: ["functionalParentId"],
    }
  )
  .refine(
    (data) =>
      !data.functionalParentId ||
      data.functionalParentId !== data.parentPositionId,
    {
      message: "Atasan koordinasi tidak boleh sama dengan atasan langsung.",
      path: ["functionalParentId"],
    }
  );

export const deletePositionSchema = z.object({
  id: z.string().uuid("ID jabatan tidak valid."),
});

const optionalEmployeeCodeSchema = z
  .string()
  .trim()
  .max(40, "ID Karyawan maksimal 40 karakter.")
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val.toUpperCase() : null));

export const createEmployeeSchema = z.object({
  positionId: z.string().uuid("Jabatan wajib dipilih."),
  employeeCode: optionalEmployeeCodeSchema,
  fullName: z
    .string()
    .trim()
    .min(2, "Nama pemegang jabatan minimal 2 karakter.")
    .max(120, "Nama pemegang jabatan maksimal 120 karakter."),
});

export const updateEmployeeSchema = z.object({
  id: z.string().uuid("ID pemegang jabatan tidak valid."),
  positionId: z.string().uuid("Jabatan wajib dipilih."),
  employeeCode: optionalEmployeeCodeSchema,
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

export const reorderPositionsSchema = z.object({
  orderedIds: z
    .array(z.string().uuid("ID jabatan tidak valid."))
    .min(2, "Minimal dua jabatan diperlukan untuk mengubah urutan."),
});

export type CreatePositionInput = z.input<typeof createPositionSchema>;
export type UpdatePositionInput = z.input<typeof updatePositionSchema>;
export type DeletePositionInput = z.input<typeof deletePositionSchema>;
export type CreateEmployeeInput = z.input<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.input<typeof updateEmployeeSchema>;
export type DeleteEmployeeInput = z.input<typeof deleteEmployeeSchema>;
export type ReparentPositionInput = z.input<typeof reparentPositionSchema>;
export type SwapPositionOrderInput = z.input<typeof swapPositionOrderSchema>;
export type ReorderPositionsInput = z.input<typeof reorderPositionsSchema>;
