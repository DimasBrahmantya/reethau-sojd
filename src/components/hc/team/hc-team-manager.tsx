"use client";

import { useState, useTransition } from "react";
import {
  AlertTriangle,
  KeyRound,
  Loader2,
  Plus,
  UserMinus,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  assignExistingHcMemberAction,
  createHcTeamAccountAction,
  removeHcMemberAction,
  updateHcMemberRoleAction,
} from "@/actions/hc-team";
import { resetUserPasswordAction } from "@/actions/users";
import { PageTopbar } from "@/components/layout/page-topbar";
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
import {
  getHcRoleBadgeClass,
  HC_ROLE_DESCRIPTIONS,
  HC_ROLE_LABELS,
  HC_ROLES,
} from "@/lib/auth/roles";
import type {
  HcTeamMemberItem,
  HcTeamWorkspaceData,
} from "@/lib/queries/hc-team";
import type { HcRole } from "@/types/database";
import { cn } from "@/lib/utils/cn";

interface HcTeamManagerProps {
  data: HcTeamWorkspaceData;
  currentUserId: string;
  canResetPassword: boolean;
}

type AddMode = "create" | "existing";

export function HcTeamManager({
  data,
  currentUserId,
  canResetPassword,
}: HcTeamManagerProps) {
  const { members, availableUsers, activeHeadCount } = data;
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<AddMode>("create");

  // Create new HC account fields
  const [newFullName, setNewFullName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newHcRole, setNewHcRole] = useState<HcRole>("hc_pic");

  // Link existing account fields
  const [selectedExistingId, setSelectedExistingId] = useState(
    availableUsers[0]?.profileId ?? ""
  );
  const [existingHcRole, setExistingHcRole] = useState<HcRole>("hc_pic");

  // Reset password dialog (Superadmin only)
  const [resetTarget, setResetTarget] = useState<HcTeamMemberItem | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");

  // Remove confirmation dialog
  const [removeTarget, setRemoveTarget] = useState<HcTeamMemberItem | null>(
    null
  );

  const supervisorCount = members.filter(
    (m) => m.hcRole === "hc_supervisor"
  ).length;
  const picCount = members.filter((m) => m.hcRole === "hc_pic").length;

  function openAddDialog() {
    setAddMode("create");
    setNewFullName("");
    setNewEmail("");
    setNewPassword("");
    setNewHcRole(activeHeadCount === 0 ? "hc_head" : "hc_pic");
    setSelectedExistingId(availableUsers[0]?.profileId ?? "");
    setExistingHcRole(activeHeadCount === 0 ? "hc_head" : "hc_pic");
    setAddOpen(true);
  }

  function handleCreateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await createHcTeamAccountAction({
        fullName: newFullName,
        email: newEmail,
        password: newPassword,
        hcRole: newHcRole,
      });
      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message ?? "Akun tim HC berhasil dibuat.",
        });
        setAddOpen(false);
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    });
  }

  function handleLinkExistingSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selectedExistingId) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await assignExistingHcMemberAction({
        profileId: selectedExistingId,
        hcRole: existingHcRole,
      });
      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message ?? "Anggota berhasil ditambahkan ke Tim HC.",
        });
        setAddOpen(false);
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    });
  }

  function handleRoleChange(profileId: string, hcRole: HcRole) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateHcMemberRoleAction({ profileId, hcRole });
      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message ?? "Role anggota HC diperbarui.",
        });
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    });
  }

  function handleResetPassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!resetTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await resetUserPasswordAction({
        userId: resetTarget.profileId,
        newPassword: resetPasswordValue,
      });
      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message ?? "Kata sandi diperbarui.",
        });
        setResetTarget(null);
        setResetPasswordValue("");
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    });
  }

  function handleRemoveConfirm() {
    if (!removeTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await removeHcMemberAction({
        profileId: removeTarget.profileId,
      });
      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message ?? "Akses anggota Tim HC dicabut.",
        });
        setRemoveTarget(null);
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Manajemen Tim Internal HC"
        subtitle="Kelola anggota divisi Human Capital secara terpisah dari pengguna umum SO & JD: Head of Human Capital (maks. 1 aktif), HC Supervisor, dan HC PIC."
        actions={
          <Button onClick={openAddDialog} size="sm" className="h-9 px-4">
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Anggota HC
          </Button>
        }
      />

      <div className="w-full space-y-5 px-6 py-6">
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

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">Total Tim Internal HC</p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {members.length}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">
              Head of Human Capital (Maks. 1)
            </p>
            <p className="mt-1 text-2xl font-bold text-primary">
              {activeHeadCount} / 1
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">HC Supervisor</p>
            <p className="mt-1 text-2xl font-bold text-foreground">
              {supervisorCount}
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">HC PIC</p>
            <p className="mt-1 text-2xl font-bold text-foreground">{picCount}</p>
          </div>
        </div>

        {/* Full-Width HC Team Table */}
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {members.length === 0 ? (
            <div className="p-10 text-center">
              <Users className="mx-auto h-10 w-10 text-muted-foreground" />
              <h2 className="mt-3 text-sm font-semibold text-foreground">
                Belum Ada Anggota Tim Internal HC
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Tambahkan Head of Human Capital, HC Supervisor, dan HC PIC agar
                dapat ditugaskan pada program & aktivitas HC.
              </p>
              <Button onClick={openAddDialog} size="sm" className="mt-4">
                <UserPlus className="mr-1.5 h-4 w-4" />
                Tambah Anggota HC Pertama
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-background">
                  <TableRow className="border-b border-border hover:bg-background">
                    <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Nama Anggota HC
                    </TableHead>
                    <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Email
                    </TableHead>
                    <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Role Tim HC
                    </TableHead>
                    <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Status
                    </TableHead>
                    <TableHead className="px-5 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100">
                  {members.map((m) => {
                    const isSelf = m.profileId === currentUserId;
                    return (
                      <TableRow key={m.profileId} className="h-[60px] bg-card">
                        <TableCell className="px-5 font-medium text-foreground">
                          {m.fullName}
                          {isSelf && (
                            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                              (Anda)
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="px-5 text-slate-600">
                          {m.email}
                        </TableCell>
                        <TableCell className="px-5">
                          <span
                            className={`inline-flex h-6 items-center justify-center rounded-md px-2.5 text-xs font-semibold ${getHcRoleBadgeClass(m.hcRole)}`}
                          >
                            {HC_ROLE_LABELS[m.hcRole]}
                          </span>
                        </TableCell>
                        <TableCell className="px-5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                            <span className="h-2 w-2 rounded-full bg-primary" />
                            Aktif
                          </span>
                        </TableCell>
                        <TableCell className="px-5 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <select
                              aria-label={`Ubah role HC untuk ${m.fullName}`}
                              value={m.hcRole}
                              disabled={isPending}
                              onChange={(e) =>
                                handleRoleChange(
                                  m.profileId,
                                  e.target.value as HcRole
                                )
                              }
                              className="h-[30px] rounded-md border border-input bg-background px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-ring"
                            >
                              {HC_ROLES.map((hr) => (
                                <option key={hr} value={hr}>
                                  {HC_ROLE_LABELS[hr]}
                                </option>
                              ))}
                            </select>

                            {canResetPassword && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-[30px] px-2.5 text-xs"
                                disabled={isPending}
                                onClick={() => {
                                  setResetTarget(m);
                                  setResetPasswordValue("");
                                }}
                              >
                                <KeyRound className="mr-1 h-3.5 w-3.5" />
                                Reset Sandi
                              </Button>
                            )}

                            {!isSelf && (
                              <Button
                                type="button"
                                variant="danger-soft"
                                size="sm"
                                className="h-[30px] rounded-md px-2.5 text-xs"
                                disabled={isPending}
                                onClick={() => setRemoveTarget(m)}
                              >
                                <UserMinus className="mr-1 h-3.5 w-3.5" />
                                Cabut HC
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
          )}
        </div>
      </div>

      {/* Dialog: Tambah Anggota Tim Internal HC */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-[468px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[17px] font-bold text-foreground">
              Tambah Anggota Tim Internal HC
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              Buat akun khusus anggota divisi HC atau tautkan akun karyawan yang
              sudah terdaftar.
            </DialogDescription>
          </DialogHeader>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-xs">
            <button
              type="button"
              onClick={() => setAddMode("create")}
              className={cn(
                "rounded-md py-1.5 font-semibold transition-colors",
                addMode === "create"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Buat Akun Baru HC
            </button>
            <button
              type="button"
              onClick={() => setAddMode("existing")}
              className={cn(
                "rounded-md py-1.5 font-semibold transition-colors",
                addMode === "existing"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Tautkan Akun Eksisting ({availableUsers.length})
            </button>
          </div>

          {addMode === "create" ? (
            <form onSubmit={handleCreateSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="hc-new-name" className="text-xs text-slate-700">
                  Nama Lengkap
                </Label>
                <Input
                  id="hc-new-name"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Nama anggota tim HC"
                  required
                  minLength={2}
                  disabled={isPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hc-new-email" className="text-xs text-slate-700">
                  Email Perusahaan
                </Label>
                <Input
                  id="hc-new-email"
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="hc.nama@reethau.com"
                  required
                  disabled={isPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hc-new-pass" className="text-xs text-slate-700">
                  Kata Sandi Awal
                </Label>
                <Input
                  id="hc-new-pass"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  required
                  minLength={6}
                  disabled={isPending}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="hc-new-role" className="text-xs text-slate-700">
                  Role di Divisi HC
                </Label>
                <select
                  id="hc-new-role"
                  value={newHcRole}
                  onChange={(e) => setNewHcRole(e.target.value as HcRole)}
                  disabled={isPending}
                  className="flex h-[38px] w-full rounded-md border border-primary bg-card px-3 py-1 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  {HC_ROLES.map((hr) => (
                    <option key={hr} value={hr}>
                      {HC_ROLE_LABELS[hr]} — {HC_ROLE_DESCRIPTIONS[hr]}
                    </option>
                  ))}
                </select>
              </div>
              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAddOpen(false)}
                  disabled={isPending}
                >
                  Batal
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Buat Akun Tim HC
                </Button>
              </DialogFooter>
            </form>
          ) : (
            <form onSubmit={handleLinkExistingSubmit} className="space-y-3.5">
              {availableUsers.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  Semua akun eksisting sudah tergabung di Tim HC atau berstatus
                  Superadmin. Gunakan tab <strong>Buat Akun Baru HC</strong>.
                </p>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="hc-existing-user"
                      className="text-xs text-slate-700"
                    >
                      Pilih Akun Karyawan
                    </Label>
                    <select
                      id="hc-existing-user"
                      value={selectedExistingId}
                      onChange={(e) => setSelectedExistingId(e.target.value)}
                      disabled={isPending}
                      required
                      className="flex h-[38px] w-full rounded-md border border-input bg-card px-3 py-1 text-sm text-foreground"
                    >
                      {availableUsers.map((u) => (
                        <option key={u.profileId} value={u.profileId}>
                          {u.fullName} ({u.email})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="hc-existing-role"
                      className="text-xs text-slate-700"
                    >
                      Role di Divisi HC
                    </Label>
                    <select
                      id="hc-existing-role"
                      value={existingHcRole}
                      onChange={(e) =>
                        setExistingHcRole(e.target.value as HcRole)
                      }
                      disabled={isPending}
                      className="flex h-[38px] w-full rounded-md border border-primary bg-card px-3 py-1 text-sm text-foreground"
                    >
                      {HC_ROLES.map((hr) => (
                        <option key={hr} value={hr}>
                          {HC_ROLE_LABELS[hr]} — {HC_ROLE_DESCRIPTIONS[hr]}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}
              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAddOpen(false)}
                  disabled={isPending}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  disabled={isPending || availableUsers.length === 0}
                >
                  {isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Tambahkan ke Tim HC
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Dialog: Reset Password (Superadmin only) */}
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
              <Label htmlFor="hc-reset-pass" className="text-xs text-slate-700">
                Kata Sandi Baru
              </Label>
              <Input
                id="hc-reset-pass"
                type="password"
                value={resetPasswordValue}
                onChange={(e) => setResetPasswordValue(e.target.value)}
                placeholder="Minimal 6 karakter"
                required
                minLength={6}
                disabled={isPending}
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
                {isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Simpan Kata Sandi
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Cabut Akses Tim HC */}
      <Dialog
        open={Boolean(removeTarget)}
        onOpenChange={(open) => !open && setRemoveTarget(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-[17px] font-bold text-foreground">
                Cabut Akses Modul HC
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-5 text-slate-600">
                Anda yakin ingin mengeluarkan{" "}
                <span className="font-medium text-foreground">
                  {removeTarget?.fullName}
                </span>{" "}
                dari Tim Internal HC? Akun tersebut tidak akan lagi memiliki
                akses ke modul HC Planning.
              </DialogDescription>
            </DialogHeader>
          </div>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setRemoveTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleRemoveConfirm}
              disabled={isPending}
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ya, Cabut Akses HC
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
