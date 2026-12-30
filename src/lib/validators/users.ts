import { z } from "zod";

import { USER_ROLES } from "@/lib/auth/roles";

export const userRoleSchema = z.enum(USER_ROLES);

export const createUserSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email wajib diisi.")
    .email("Format email tidak valid."),
  fullName: z
    .string()
    .trim()
    .min(2, "Nama lengkap minimal 2 karakter.")
    .max(120, "Nama lengkap maksimal 120 karakter."),
  password: z
    .string()
    .min(6, "Kata sandi minimal 6 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter."),
  role: userRoleSchema,
});

export const updateUserRoleSchema = z.object({
  userId: z.string().uuid("ID pengguna tidak valid."),
  role: userRoleSchema,
});

export const resetUserPasswordSchema = z.object({
  userId: z.string().uuid("ID pengguna tidak valid."),
  newPassword: z
    .string()
    .min(6, "Kata sandi baru minimal 6 karakter.")
    .max(128, "Kata sandi baru maksimal 128 karakter."),
});

export const deleteUserSchema = z.object({
  userId: z.string().uuid("ID pengguna tidak valid."),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type ResetUserPasswordInput = z.infer<typeof resetUserPasswordSchema>;
export type DeleteUserInput = z.infer<typeof deleteUserSchema>;
