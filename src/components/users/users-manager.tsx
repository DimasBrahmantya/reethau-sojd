"use client";

import { useState, useTransition } from "react";
import { AlertTriangle, KeyRound, Loader2, Plus, Trash2, X } from "lucide-react";
import {
  createUserAction,
  deleteUserAction,
  resetUserPasswordAction,
  updateUserHcRoleAction,
  updateUserRoleAction,
} from "@/actions/users";
import { PageTopbar } from "@/components/layout/page-topbar";
import {
  getHcRoleBadgeClass,
  getRoleBadgeClass,
  getRoleLabel,
  HC_ROLE_DESCRIPTIONS,
  HC_ROLE_LABELS,
  HC_ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  USER_ROLES,
} from "@/lib/auth/roles";
import type { ManagedUser } from "@/lib/queries/users";
import type { HcRoleOption } from "@/lib/validators/users";
import type { UserRole } from "@/types/database";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface UsersManagerProps {
  users: ManagedUser[];
  currentUserId: string;
}

export function UsersManager({ users, currentUserId }: UsersManagerProps) {
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const [createOpen, setCreateOpen] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newFullName, setNewFullName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("user");
  const [newHcRole, setNewHcRole] = useState<HcRoleOption>("none");

  const [resetTarget, setResetTarget] = useState<ManagedUser | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<ManagedUser | null>(null);

  const superadminCount = users.filter((u) => u.role === "superadmin").length;

  function handleCreateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const result = await createUserAction({
        email: newEmail,
        fullName: newFullName,
        password: newPassword,
        role: newRole,
        hcRole: newRole === "superadmin" ? "none" : newHcRole,
      });

      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Akun berhasil dibuat.",
        });
        setCreateOpen(false);
        setNewEmail("");
        setNewFullName("");
        setNewPassword("");
        setNewRole("user");
        setNewHcRole("none");
      } else {
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleRoleChange(userId: string, role: UserRole) {
    setFeedback(null);
    startTransition(async () => {
      const result = await updateUserRoleAction({ userId, role });
      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Role diperbarui.",
        });
      } else {
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleHcRoleChange(userId: string, hcRole: HcRoleOption) {
    setFeedback(null);
    startTransition(async () => {
      const result = await updateUserHcRoleAction({ userId, hcRole });
      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Akses modul HC diperbarui.",
        });
      } else {
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleResetPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resetTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await resetUserPasswordAction({
        userId: resetTarget.id,
        newPassword: resetPasswordValue,
      });

      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Kata sandi diperbarui.",
        });
        setResetTarget(null);
        setResetPasswordValue("");
      } else {
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await deleteUserAction({ userId: deleteTarget.id });
      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Akun dihapus.",
        });
        setDeleteTarget(null);
      } else {
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Manajemen User & Role (Khusus Superadmin)"
        subtitle="Kelola akun pengguna dan hak akses: Superadmin, Admin OD, Leader Approval (SO/JD), dan User."
        actions={
          <Button
            onClick={() => setCreateOpen(true)}
            size="sm"
            className="h-9 px-4"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Akun
          </Button>
        }
      />

      <div className="mx-auto w-full max-w-[1188px] space-y-4 px-6 py-7 xl:px-8">
        {feedback && (
          <div
            role="alert"
            className={
              feedback.type === "success"
                ? "relative flex items-start justify-between gap-3 overflow-hidden rounded-lg border border-primary bg-card py-3 pr-4 pl-5"
                : "relative flex items-start justify-between gap-3 overflow-hidden rounded-lg border border-danger-border bg-card py-3 pr-4 pl-5"
            }
          >
            <span
              aria-hidden="true"
              className={
                feedback.type === "success"
                  ? "absolute inset-y-0 left-0 w-1.5 bg-primary"
                  : "absolute inset-y-0 left-0 w-1.5 bg-destructive"
              }
            />
            <div>
              <p className="font-display text-sm font-bold text-foreground">
                {feedback.type === "success"
                  ? "Perubahan Tersimpan"
                  : "Terjadi Kesalahan"}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">{feedback.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup notifikasi"
              className="cursor-pointer rounded p-1 text-slate-400 transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader className="bg-background">
                <TableRow className="border-b border-border hover:bg-background">
                  <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Nama Pengguna
                  </TableHead>
                  <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Email
                  </TableHead>
                  <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Role SO &amp; JD
                  </TableHead>
                  <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Akses Modul HC
                  </TableHead>
                  <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Status
                  </TableHead>
                  <TableHead className="px-5 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    Aksi Role
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-slate-100">
                {users.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const isLastSuperadmin =
                    u.role === "superadmin" && superadminCount <= 1;
                  const isProtected = isSelf || isLastSuperadmin;

                  return (
                    <TableRow key={u.id} className="h-[60px] bg-card">
                      <TableCell className="px-5 font-medium text-foreground">
                        {u.fullName}
                        {isSelf && (
                          <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                            (Anda)
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="px-5 text-slate-600">
                        {u.email}
                      </TableCell>
                      <TableCell className="px-5">
                        <span
                          className={`inline-flex h-6 min-w-[84px] items-center justify-center rounded-md px-2.5 text-xs font-semibold ${getRoleBadgeClass(u.role)}`}
                        >
                          {getRoleLabel(u.role)}
                        </span>
                      </TableCell>
                      <TableCell className="px-5">
                        {u.role === "superadmin" ? (
                          <span
                            className={`inline-flex h-6 items-center justify-center rounded-md px-2.5 text-xs font-semibold ${getHcRoleBadgeClass("hc_head")}`}
                          >
                            Akses Penuh (Otomatis)
                          </span>
                        ) : (
                          <select
                            aria-label={`Ubah akses modul HC untuk ${u.fullName}`}
                            value={u.hcRole ?? "none"}
                            disabled={isPending}
                            onChange={(e) =>
                              handleHcRoleChange(
                                u.id,
                                e.target.value as HcRoleOption
                              )
                            }
                            className="h-[30px] rounded-md border border-input bg-background px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-ring"
                          >
                            <option value="none">Non-HC (Tidak Ada)</option>
                            {HC_ROLES.map((hr) => (
                              <option key={hr} value={hr}>
                                {HC_ROLE_LABELS[hr]}
                              </option>
                            ))}
                          </select>
                        )}
                      </TableCell>
                      <TableCell className="px-5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                          <span className="h-2 w-2 rounded-full bg-primary" />
                          Aktif
                        </span>
                      </TableCell>
                      <TableCell className="px-5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          {isProtected ? (
                            <span className="text-xs text-slate-500">
                              {isLastSuperadmin
                                ? "Dilindungi (Superadmin Terakhir)"
                                : "Akun Anda"}
                            </span>
                          ) : (
                            <select
                              aria-label={`Ubah role untuk ${u.fullName}`}
                              value={u.role}
                              disabled={isPending}
                              onChange={(e) =>
                                handleRoleChange(
                                  u.id,
                                  e.target.value as UserRole
                                )
                              }
                              className="h-[30px] rounded-md border border-input bg-background px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-ring"
                            >
                              {USER_ROLES.map((r) => (
                                <option key={r} value={r}>
                                  {ROLE_LABELS[r]}
                                </option>
                              ))}
                            </select>
                          )}

                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-[30px] px-2.5 text-xs"
                            disabled={isPending}
                            onClick={() => {
                              setResetTarget(u);
                              setResetPasswordValue("");
                            }}
                          >
                            <KeyRound className="mr-1 h-3.5 w-3.5" />
                            Reset Sandi
                          </Button>

                          {!isProtected && (
                            <Button
                              type="button"
                              variant="danger-soft"
                              size="sm"
                              className="h-[30px] rounded-md px-2.5 text-xs"
                              disabled={isPending}
                              onClick={() => setDeleteTarget(u)}
                            >
                              <Trash2 className="mr-1 h-3.5 w-3.5" />
                              Hapus
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      {/* Modal: Kelola Akun & Role Pengguna (per Frame "Overlay · Modal Form Akun") */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-[448px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[17px] font-bold text-foreground">
              Kelola Akun &amp; Role Pengguna
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Khusus Superadmin: atur nama pengguna, email perusahaan, kata
              sandi awal, dan role akses.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="create-fullname" className="text-xs text-slate-700">
                Nama Lengkap
              </Label>
              <Input
                id="create-fullname"
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                placeholder="Nama lengkap karyawan"
                required
                minLength={2}
                disabled={isPending}
                className="h-[38px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-email" className="text-xs text-slate-700">
                Email Perusahaan
              </Label>
              <Input
                id="create-email"
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="nama@reethau.com"
                required
                disabled={isPending}
                className="h-[38px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-password" className="text-xs text-slate-700">
                Kata Sandi Awal
              </Label>
              <Input
                id="create-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 6 karakter"
                required
                minLength={6}
                disabled={isPending}
                className="h-[38px]"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-role" className="text-xs text-slate-700">
                Role Akses SO &amp; JD
              </Label>
              <select
                id="create-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                disabled={isPending}
                className="flex h-[38px] w-full rounded-md border border-primary bg-card px-3 py-1 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]} — {ROLE_DESCRIPTIONS[r]}
                  </option>
                ))}
              </select>
            </div>

            {newRole !== "superadmin" && (
              <div className="space-y-1.5">
                <Label htmlFor="create-hc-role" className="text-xs text-slate-700">
                  Akses Modul HC Planning (Opsional)
                </Label>
                <select
                  id="create-hc-role"
                  value={newHcRole}
                  onChange={(e) =>
                    setNewHcRole(e.target.value as HcRoleOption)
                  }
                  disabled={isPending}
                  className="flex h-[38px] w-full rounded-md border border-input bg-card px-3 py-1 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  <option value="none">Non-HC — Tidak memiliki akses modul HC</option>
                  {HC_ROLES.map((hr) => (
                    <option key={hr} value={hr}>
                      {HC_ROLE_LABELS[hr]} — {HC_ROLE_DESCRIPTIONS[hr]}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan Akun
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Reset Kata Sandi */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => !open && setResetTarget(null)}
      >
        <DialogContent className="sm:max-w-[448px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[17px] font-bold">
              Reset Kata Sandi
            </DialogTitle>
            <DialogDescription className="text-xs">
              Tetapkan kata sandi baru untuk{" "}
              <span className="font-medium text-foreground">
                {resetTarget?.fullName}
              </span>{" "}
              ({resetTarget?.email}).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-password" className="text-xs text-slate-700">
                Kata Sandi Baru
              </Label>
              <Input
                id="reset-password"
                type="password"
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                placeholder="Minimal 6 karakter"
                required
                minLength={6}
                disabled={isPending}
                className="h-[38px]"
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetTarget(null)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan Kata Sandi
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Konfirmasi Hapus per docs/design.md §7 */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-[17px] font-bold text-foreground">
                Konfirmasi Hapus Akun
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-5 text-slate-600">
                Anda yakin ingin menghapus akun{" "}
                <span className="font-medium text-foreground">
                  {deleteTarget?.fullName}
                </span>{" "}
                ({deleteTarget?.email})? Tindakan ini tidak dapat dibatalkan.
              </DialogDescription>
            </DialogHeader>
          </div>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteConfirm}
              disabled={isPending}
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ya, Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
