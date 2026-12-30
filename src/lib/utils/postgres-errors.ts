export interface PostgresErrorLike {
  code?: string;
  message?: string;
  details?: string;
  constraint?: string;
}

/**
 * Maps PostgreSQL error codes into clear Indonesian user-facing messages.
 */
export function mapPostgresError(
  error: PostgresErrorLike | null | undefined,
  fallbackMessage = "Terjadi kesalahan saat memproses data."
): string {
  if (!error) return fallbackMessage;

  if (error.message?.includes("position hierarchy cycle")) {
    return "Relasi atasan tidak valid karena membentuk siklus hierarki.";
  }

  if (
    error.constraint === "uq_hc_members_single_active_head" ||
    error.message?.includes("uq_hc_members_single_active_head")
  ) {
    return "Head of Human Capital (HC Head) hanya boleh dijabat oleh 1 akun aktif. Ubah atau cabut role HC Head sebelumnya terlebih dahulu.";
  }

  switch (error.code) {
    case "23503":
      return "Data tidak dapat dihapus karena masih digunakan oleh data lain.";
    case "23505":
      return "Data yang sama sudah terdaftar. Periksa kembali input Anda.";
    case "23514":
      return "Data tidak memenuhi aturan validasi yang berlaku.";
    case "42501":
      return "Anda tidak memiliki izin untuk melakukan tindakan ini.";
    default:
      return fallbackMessage;
  }
}
