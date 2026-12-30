"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { AuthError, requireSession } from "@/lib/auth/guard";
import { hasHcAccess } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import {
  loginSchema,
  updateOwnProfileSchema,
  type UpdateOwnProfileInput,
} from "@/lib/validators/auth";
import { mapPostgresError } from "@/lib/utils/postgres-errors";
import type { ActionResult } from "@/types/action";

export async function loginAction(
  _prevState: ActionResult | null,
  formData: FormData
): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return {
      success: false,
      error: "Periksa kembali email dan kata sandi Anda.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }

  const supabase = await createClient();
  const { data: signInData, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !signInData.user) {
    return {
      success: false,
      error: "Email atau kata sandi salah. Silakan coba lagi.",
    };
  }

  const [profileRes, hcMemberRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("role")
      .eq("id", signInData.user.id)
      .single(),
    supabase
      .from("hc_members")
      .select("hc_role")
      .eq("profile_id", signInData.user.id)
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  const destination = hasHcAccess(
    profileRes.data?.role,
    hcMemberRes.data?.hc_role
  )
    ? "/portal"
    : "/";

  revalidatePath("/", "layout");
  redirect(destination);
}

export async function logoutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

export async function updateOwnProfileAction(
  input: UpdateOwnProfileInput
): Promise<ActionResult> {
  try {
    const user = await requireSession();
    const parsed = updateOwnProfileSchema.safeParse(input);

    if (!parsed.success) {
      return {
        success: false,
        error: "Nama lengkap tidak valid.",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: parsed.data.fullName })
      .eq("id", user.id);

    if (error) {
      return {
        success: false,
        error: mapPostgresError(error, "Gagal memperbarui profil."),
      };
    }

    revalidatePath("/", "layout");
    revalidatePath("/profile");
    return {
      success: true,
      message: "Profil berhasil diperbarui.",
    };
  } catch (err) {
    if (err instanceof AuthError) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Terjadi kesalahan saat memperbarui profil." };
  }
}
