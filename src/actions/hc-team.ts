"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthError, requireHcHead } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import type { ActionResult } from "@/types/action";

const hcRoleEnum = z.enum(["hc_head", "hc_supervisor", "hc_pic"], {
  error: "Role HC tidak valid.",
});

const createHcTeamAccountSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  email: z.string().trim().email("Format email tidak valid."),
  password: z.string().min(6, "Kata sandi minimal 6 karakter."),
  hcRole: hcRoleEnum,
});

const assignExistingHcMemberSchema = z.object({
  profileId: z.string().uuid("ID pengguna tidak valid."),
  hcRole: hcRoleEnum,
});

const updateHcMemberRoleSchema = z.object({
  profileId: z.string().uuid("ID pengguna tidak valid."),
  hcRole: hcRoleEnum,
});

const removeHcMemberSchema = z.object({
  profileId: z.string().uuid("ID pengguna tidak valid."),
});

function revalidateHcTeamPaths() {
  revalidatePath("/hc/team");
  revalidatePath("/hc/planning");
  revalidatePath("/hc/monthly-planning");
  revalidatePath("/hc/activities");
  revalidatePath("/users");
}

async function hasOtherActiveHcHead(
  excludeProfileId?: string
): Promise<boolean> {
  const adminClient = createAdminClient();
  let query = adminClient
    .from("hc_members")
    .select("profile_id")
    .eq("hc_role", "hc_head")
    .eq("is_active", true)
    .limit(1);

  if (excludeProfileId) {
    query = query.neq("profile_id", excludeProfileId);
  }

  const { data } = await query.maybeSingle();
  return Boolean(data);
}

/**
 * Creates a dedicated internal Human Capital account (Auth + profile + hc_members).
 */
export async function createHcTeamAccountAction(
  input: z.infer<typeof createHcTeamAccountSchema>
): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requireHcHead();
    const parsed = createHcTeamAccountSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message ??
          "Data anggota tim HC tidak valid.",
      };
    }

    if (parsed.data.hcRole === "hc_head" && (await hasOtherActiveHcHead())) {
      return {
        success: false,
        error:
          "Head of Human Capital (HC Head) hanya boleh dijabat oleh 1 akun aktif. Ubah atau cabut role HC Head sebelumnya terlebih dahulu.",
      };
    }

    const adminClient = createAdminClient();
    const { data: created, error: createError } =
      await adminClient.auth.admin.createUser({
        email: parsed.data.email,
        password: parsed.data.password,
        email_confirm: true,
        user_metadata: { full_name: parsed.data.fullName },
      });

    if (createError || !created.user) {
      const alreadyExists = createError?.message
        ?.toLowerCase()
        .includes("already");
      return {
        success: false,
        error: alreadyExists
          ? "Email tersebut sudah terdaftar. Gunakan tab 'Tautkan Akun Eksisting' untuk menambahkannya ke Tim HC."
          : "Gagal membuat akun tim HC baru.",
      };
    }

    const { error: profileError } = await adminClient.from("profiles").upsert(
      {
        id: created.user.id,
        full_name: parsed.data.fullName,
        role: "user",
      },
      { onConflict: "id" }
    );

    if (profileError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      return {
        success: false,
        error: mapPostgresError(profileError, "Gagal menyimpan profil tim HC."),
      };
    }

    const { error: hcError } = await adminClient.from("hc_members").upsert(
      {
        profile_id: created.user.id,
        hc_role: parsed.data.hcRole,
        is_active: true,
        created_by: actor.id,
      },
      { onConflict: "profile_id" }
    );

    if (hcError) {
      await adminClient.auth.admin.deleteUser(created.user.id);
      return {
        success: false,
        error: mapPostgresError(
          hcError,
          "Gagal mendaftarkan anggota ke Tim Internal HC."
        ),
      };
    }

    revalidateHcTeamPaths();
    return {
      success: true,
      message: `Akun tim HC ${parsed.data.fullName} berhasil dibuat.`,
      data: { id: created.user.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat membuat akun tim HC.",
    };
  }
}

/**
 * Links an existing company user account into the internal HC team.
 */
export async function assignExistingHcMemberAction(
  input: z.infer<typeof assignExistingHcMemberSchema>
): Promise<ActionResult> {
  try {
    const actor = await requireHcHead();
    const parsed = assignExistingHcMemberSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data penugasan tidak valid.",
      };
    }

    if (
      parsed.data.hcRole === "hc_head" &&
      (await hasOtherActiveHcHead(parsed.data.profileId))
    ) {
      return {
        success: false,
        error:
          "Head of Human Capital (HC Head) hanya boleh dijabat oleh 1 akun aktif. Ubah atau cabut role HC Head sebelumnya terlebih dahulu.",
      };
    }

    const adminClient = createAdminClient();
    const { error } = await adminClient.from("hc_members").upsert(
      {
        profile_id: parsed.data.profileId,
        hc_role: parsed.data.hcRole,
        is_active: true,
        created_by: actor.id,
      },
      { onConflict: "profile_id" }
    );

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal menambahkan anggota ke Tim HC."),
      };
    }

    revalidateHcTeamPaths();
    return {
      success: true,
      message: "Anggota berhasil ditambahkan ke Tim Internal HC.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat menambahkan anggota Tim HC.",
    };
  }
}

/**
 * Updates an internal HC member's HC role (HC Head / HC Supervisor / HC PIC).
 */
export async function updateHcMemberRoleAction(
  input: z.infer<typeof updateHcMemberRoleSchema>
): Promise<ActionResult> {
  try {
    await requireHcHead();
    const parsed = updateHcMemberRoleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message ?? "Data perubahan role tidak valid.",
      };
    }

    if (
      parsed.data.hcRole === "hc_head" &&
      (await hasOtherActiveHcHead(parsed.data.profileId))
    ) {
      return {
        success: false,
        error:
          "Head of Human Capital (HC Head) hanya boleh dijabat oleh 1 akun aktif. Ubah atau cabut role HC Head sebelumnya terlebih dahulu.",
      };
    }

    const adminClient = createAdminClient();
    const { error } = await adminClient
      .from("hc_members")
      .update({ hc_role: parsed.data.hcRole, is_active: true })
      .eq("profile_id", parsed.data.profileId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui role anggota Tim HC."),
      };
    }

    revalidateHcTeamPaths();
    return {
      success: true,
      message: "Role anggota Tim Internal HC berhasil diperbarui.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat memperbarui role Tim HC.",
    };
  }
}

/**
 * Revokes an account's membership from the internal HC team.
 */
export async function removeHcMemberAction(
  input: z.infer<typeof removeHcMemberSchema>
): Promise<ActionResult> {
  try {
    const actor = await requireHcHead();
    const parsed = removeHcMemberSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID anggota tidak valid." };
    }

    if (parsed.data.profileId === actor.id) {
      return {
        success: false,
        error: "Anda tidak dapat mencabut akses HC milik akun Anda sendiri.",
      };
    }

    const adminClient = createAdminClient();
    const { error } = await adminClient
      .from("hc_members")
      .delete()
      .eq("profile_id", parsed.data.profileId);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal mencabut akses anggota Tim HC."),
      };
    }

    revalidateHcTeamPaths();
    return {
      success: true,
      message: "Akses anggota Tim Internal HC berhasil dicabut.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mencabut akses Tim HC.",
    };
  }
}
