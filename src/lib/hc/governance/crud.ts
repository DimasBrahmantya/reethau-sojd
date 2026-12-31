import "server-only";

import { z } from "zod";
import { AuthError, requireHcValidator } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import type { AuthenticatedUser } from "@/types/domain";
import type { ActionResult } from "@/types/action";

type Row = Record<string, unknown>;

/** Throw from `prepare` / `after` to surface a user-facing validation message. */
export class GovernanceError extends Error {}

interface SaveOptions<S extends z.ZodType<Row>> {
  table: string;
  schema: S;
  input: unknown;
  id: string | null;
  entityLabel: string;
  /** Runs after validation; returns extra columns (derived values, actor ids). */
  prepare?: (
    data: z.infer<S>,
    ctx: { actor: AuthenticatedUser; id: string | null }
  ) => Promise<Row> | Row;
  /** Runs after a successful write. */
  after?: (row: Row, ctx: { actor: AuthenticatedUser }) => Promise<void>;
  /** Columns only written on insert (e.g. created_by). */
  insertOnly?: (actor: AuthenticatedUser) => Row;
  revalidate: () => void;
}

export async function saveGovernanceRecord<S extends z.ZodType<Row>>(
  opts: SaveOptions<S>
): Promise<ActionResult> {
  try {
    const actor = await requireHcValidator();
    const parsed = opts.schema.safeParse(opts.input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data tidak valid.",
      };
    }

    const extra = opts.prepare
      ? await opts.prepare(parsed.data, { actor, id: opts.id })
      : {};
    const values: Row = { ...parsed.data, ...extra };

    const admin = createAdminClient();
    const query = opts.id
      ? admin.from(opts.table).update(values).eq("id", opts.id)
      : admin
          .from(opts.table)
          .insert({ ...values, ...(opts.insertOnly?.(actor) ?? {}) });

    const { data, error } = await query.select().single();
    if (error || !data) {
      return {
        success: false,
        error: mapPostgresError(error, `Gagal menyimpan ${opts.entityLabel}.`),
      };
    }

    if (opts.after) await opts.after(data as Row, { actor });
    opts.revalidate();
    return {
      success: true,
      message: `${opts.entityLabel} berhasil disimpan.`,
    };
  } catch (err) {
    if (err instanceof AuthError || err instanceof GovernanceError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: `Terjadi kesalahan saat menyimpan ${opts.entityLabel}.`,
    };
  }
}

export async function deleteGovernanceRecord(opts: {
  table: string;
  id: string;
  entityLabel: string;
  revalidate: () => void;
}): Promise<ActionResult> {
  try {
    await requireHcValidator();
    if (!z.string().uuid().safeParse(opts.id).success) {
      return { success: false, error: "ID tidak valid." };
    }
    const { error } = await createAdminClient()
      .from(opts.table)
      .delete()
      .eq("id", opts.id);
    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, `Gagal menghapus ${opts.entityLabel}.`),
      };
    }
    opts.revalidate();
    return { success: true, message: `${opts.entityLabel} berhasil dihapus.` };
  } catch (err) {
    if (err instanceof AuthError) return { success: false, error: err.message };
    return {
      success: false,
      error: `Terjadi kesalahan saat menghapus ${opts.entityLabel}.`,
    };
  }
}

/** Zod helpers shared by governance schemas. Form values arrive as string | number | null. */
export const zText = (label: string, max = 500) =>
  z
    .string({ error: `${label} wajib diisi.` })
    .trim()
    .min(1, `${label} wajib diisi.`)
    .max(max, `${label} maksimal ${max} karakter.`);

export const zOptText = (max = 4000) =>
  z.string().trim().max(max).nullable().optional().transform((v) => v || null);

export const zUuid = (label: string) =>
  z.string({ error: `${label} wajib dipilih.` }).uuid(`${label} tidak valid.`);

export const zOptUuid = () =>
  z.string().uuid().nullable().optional().transform((v) => v ?? null);

export const zDate = (label: string) =>
  z
    .string({ error: `${label} wajib diisi.` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} tidak valid.`);

export const zOptDate = () =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const zMonth = (label = "Periode") =>
  z
    .string({ error: `${label} wajib diisi.` })
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, `${label} harus berformat YYYY-MM.`);

export const zOptNumber = () =>
  z.number().finite().nullable().optional().transform((v) => v ?? null);
