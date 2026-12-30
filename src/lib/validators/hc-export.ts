import { z } from "zod";

export const hcExportTypeSchema = z.enum([
  "annual_work_plan",
  "monthly_review",
  "quarterly_review",
]);

export const hcExportFormatSchema = z.enum(["pdf", "xlsx"]);

export const hcExportRequestSchema = z
  .object({
    type: hcExportTypeSchema,
    format: hcExportFormatSchema,
    planningYearId: z.string().uuid("ID tahun perencanaan tidak valid."),
    month: z.coerce.number().int().min(1).max(12).optional(),
    quarter: z.coerce.number().int().min(1).max(4).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.type === "monthly_review" && val.month === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["month"],
        message: "Bulan review (1-12) wajib dipilih untuk Laporan Monthly Review.",
      });
    }
    if (val.type === "quarterly_review" && val.quarter === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["quarter"],
        message:
          "Kuartal (1-4) wajib dipilih untuk Laporan Quarterly Strategic Review.",
      });
    }
  });

export type HcExportRequestInput = z.infer<typeof hcExportRequestSchema>;
