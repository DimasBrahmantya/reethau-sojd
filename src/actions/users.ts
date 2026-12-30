"use server";

import { revalidatePath } from "next/cache";
import { AuthError, requireSuperadmin } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  createUserSchema,
  deleteUserSchema,
  resetUserPasswordSchema,
  updateUserHcRoleSchema,
  updateUserRoleSchema,
  type CreateUserInput,
  type DeleteUserInput,
  type ResetUserPasswordInput,
  type UpdateUserHcRoleInput,
  type UpdateUserRoleInput,
} from "@/lib/validators/users";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import type { ActionResult } from "@/types/action";

async function countSuperadmins(): Promise<number> {
  const adminClient = createAdminClient();
  const { count, error } = await adminClient
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("role", "superadmin");

  if (error) {
    throw new Error("Gagal memeriksa jumlah Superadmin.");
  }

  return count ?? 0;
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

export async function createUserAction(
  input: CreateUserInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const currentAdmin = await requireSuperadmin();

    const parsed = createUserSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data akun tidak valid. Periksa kembali semua kolom.",
        fieldErrors: parsed.error.flatten().fieldErrors,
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
          ? "Email tersebut sudah terdaftar."
          : "Gagal membuat akun pengguna baru.",
      };
    }

    const { error: profileError } = await adminClient.from("profiles").upsert(
      {
        id: created.user.id,
        full_name: parsed.data.fullName,
        role: parsed.data.role,
      },
      { onConflict: "id" }
    );

    if (profileError) {
      // Roll back auth user if profile upsert fails
      await adminClient.auth.admin.deleteUser(created.user.id);
      return {
        success: false,
        error: mapPostgresError(profileError, "Gagal menyimpan profil pengguna."),
      };
    }

    if (parsed.data.hcRole && parsed.data.hcRole !== "none") {
      const { error: hcError } = await adminClient.from("hc_members").upsert(
        {
          profile_id: created.user.id,
          hc_role: parsed.data.hcRole,
          is_active: true,
          created_by: currentAdmin.id,
        },
        { onConflict: "profile_id" }
      );

      if (hcError) {
        await adminClient.auth.admin.deleteUser(created.user.id);
        return {
          success: false,
          error: mapPostgresError(
            hcError,
            "Gagal menyimpan hak akses modul HC untuk pengguna baru."
          ),
        };
      }
    }

    revalidatePath("/users");
    return {
      success: true,
      message: `Akun ${parsed.data.email} berhasil dibuat.`,
      data: { id: created.user.id },
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat membuat akun." };
  }
}

export async function updateUserRoleAction(
  input: UpdateUserRoleInput
): Promise<ActionResult> {
  try {
    const currentAdmin = await requireSuperadmin();

    const parsed = updateUserRoleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data perubahan role tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    if (parsed.data.userId === currentAdmin.id) {
      return {
        success: false,
        error: "Anda tidak dapat mengubah role akun Anda sendiri.",
      };
    }

    const adminClient = createAdminClient();
    const { data: targetProfile, error: targetError } = await adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", parsed.data.userId)
      .single();

    if (targetError || !targetProfile) {
      return { success: false, error: "Pengguna tidak ditemukan." };
    }

    if (
      targetProfile.role === "superadmin" &&
      parsed.data.role !== "superadmin"
    ) {
      const superadminCount = await countSuperadmins();
      if (superadminCount <= 1) {
        return {
          success: false,
          error: "Superadmin terakhir tidak dapat diturunkan ke role lain.",
        };
      }
    }

    const { error: updateError } = await adminClient
      .from("profiles")
      .update({ role: parsed.data.role })
      .eq("id", parsed.data.userId);

    if (updateError) {
      return {
        success: false,
        error: mapPostgresError(updateError, "Gagal memperbarui role pengguna."),
      };
    }

    revalidatePath("/users");
    return {
      success: true,
      message: "Role pengguna berhasil diperbarui.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat mengubah role." };
  }
}

export async function updateUserHcRoleAction(
  input: UpdateUserHcRoleInput
): Promise<ActionResult> {
  try {
    const currentAdmin = await requireSuperadmin();

    const parsed = updateUserHcRoleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Data akses modul HC tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const adminClient = createAdminClient();
    const { data: targetProfile, error: targetError } = await adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", parsed.data.userId)
      .single();

    if (targetError || !targetProfile) {
      return { success: false, error: "Pengguna tidak ditemukan." };
    }

    if (parsed.data.hcRole === "none") {
      const { error: deleteError } = await adminClient
        .from("hc_members")
        .delete()
        .eq("profile_id", parsed.data.userId);

      if (deleteError) {
        return {
          success: false,
          error: mapPostgresError(
            deleteError,
            "Gagal mencabut akses modul HC pengguna."
          ),
        };
      }
    } else {
      if (
        parsed.data.hcRole === "hc_head" &&
        (await hasOtherActiveHcHead(parsed.data.userId))
      ) {
        return {
          success: false,
          error:
            "Head of Human Capital (HC Head) hanya boleh dijabat oleh 1 akun aktif. Ubah atau cabut role HC Head sebelumnya terlebih dahulu.",
        };
      }

      const { error: upsertError } = await adminClient
        .from("hc_members")
        .upsert(
          {
            profile_id: parsed.data.userId,
            hc_role: parsed.data.hcRole,
            is_active: true,
            created_by: currentAdmin.id,
          },
          { onConflict: "profile_id" }
        );

      if (upsertError) {
        return {
          success: false,
          error: mapPostgresError(
            upsertError,
            "Gagal memperbarui akses modul HC pengguna."
          ),
        };
      }
    }

    revalidatePath("/users");
    revalidatePath("/hc");
    revalidatePath("/", "layout");
    return {
      success: true,
      message:
        parsed.data.hcRole === "none"
          ? "Akses modul HC pengguna berhasil dicabut."
          : "Akses modul HC pengguna berhasil diperbarui.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mengubah akses modul HC.",
    };
  }
}

export async function resetUserPasswordAction(
  input: ResetUserPasswordInput
): Promise<ActionResult> {
  try {
    await requireSuperadmin();

    const parsed = resetUserPasswordSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: "Kata sandi baru tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const adminClient = createAdminClient();
    const { error } = await adminClient.auth.admin.updateUserById(
      parsed.data.userId,
      { password: parsed.data.newPassword }
    );

    if (error) {
      return {
        success: false,
        error: "Gagal mengatur ulang kata sandi pengguna.",
      };
    }

    return {
      success: true,
      message: "Kata sandi pengguna berhasil diperbarui.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return {
      success: false,
      error: "Terjadi kesalahan saat mengatur ulang kata sandi.",
    };
  }
}

export async function deleteUserAction(
  input: DeleteUserInput
): Promise<ActionResult> {
  try {
    const currentAdmin = await requireSuperadmin();

    const parsed = deleteUserSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: "ID pengguna tidak valid." };
    }

    if (parsed.data.userId === currentAdmin.id) {
      return {
        success: false,
        error: "Anda tidak dapat menghapus akun Anda sendiri.",
      };
    }

    const adminClient = createAdminClient();
    const { data: targetProfile, error: targetError } = await adminClient
      .from("profiles")
      .select("id, role")
      .eq("id", parsed.data.userId)
      .single();

    if (targetError || !targetProfile) {
      return { success: false, error: "Pengguna tidak ditemukan." };
    }

    if (targetProfile.role === "superadmin") {
      const superadminCount = await countSuperadmins();
      if (superadminCount <= 1) {
        return {
          success: false,
          error: "Superadmin terakhir tidak dapat dihapus.",
        };
      }
    }

    const { error: deleteError } = await adminClient.auth.admin.deleteUser(
      parsed.data.userId
    );

    if (deleteError) {
      return {
        success: false,
        error: "Gagal menghapus akun pengguna.",
      };
    }

    revalidatePath("/users");
    return {
      success: true,
      message: "Akun pengguna berhasil dihapus.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat menghapus akun." };
  }
}
