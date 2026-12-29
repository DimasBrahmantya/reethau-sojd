"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Building2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  createDepartmentAction,
  deleteDepartmentAction,
  updateDepartmentAction,
} from "@/actions/departments";
import { PageTopbar } from "@/components/layout/page-topbar";
import { Button } from "@/components/ui/button";
import {
  CreatableCombobox,
  type ComboboxOption,
} from "@/components/ui/creatable-combobox";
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
import { Textarea } from "@/components/ui/textarea";
import type { DepartmentWithMeta } from "@/lib/queries/departments";
import { cn } from "@/lib/utils/cn";
import { formatDateTimeId } from "@/lib/utils/format";
import {
  DEPARTMENT_UNIT_LABELS,
  type DepartmentUnitType,
} from "@/types/database";

interface DepartmentsManagerProps {
  departments: DepartmentWithMeta[];
}

export function DepartmentsManager({ departments }: DepartmentsManagerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [unitTypeFilter, setUnitTypeFilter] = useState<"all" | DepartmentUnitType>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [unitType, setUnitType] = useState<DepartmentUnitType>("divisi");
  const [parentId, setParentId] = useState<string>("");
  const [description, setDescription] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DepartmentWithMeta | null>(
    null
  );
  const [restrictTarget, setRestrictTarget] =
    useState<DepartmentWithMeta | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredDepartments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return departments.filter((d) => {
      if (unitTypeFilter !== "all" && d.unit_type !== unitTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        (d.code ?? "").toLowerCase().includes(q) ||
        (d.parentName ?? "").toLowerCase().includes(q) ||
        (d.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [departments, searchQuery, unitTypeFilter]);

  const parentUnitOptions = useMemo(
    () => departments.filter((d) => d.id !== editingId),
    [departments, editingId]
  );

  const departmentNameOptions: ComboboxOption[] = useMemo(
    () =>
      departments.map((d) => ({
        value: d.name,
        label: d.name,
        sublabel: `${d.positionCount} jabatan`,
      })),
    [departments]
  );

  const editingDepartment = useMemo(
    () => departments.find((d) => d.id === editingId) ?? null,
    [departments, editingId]
  );

  function resetForm() {
    setEditingId(null);
    setCode("");
    setName("");
    setUnitType("divisi");
    setParentId("");
    setDescription("");
    setFieldErrors({});
    setFormError(null);
  }

  function handleFormOpenChange(open: boolean) {
    if (!open && isPending) return;
    setFormOpen(open);
    if (!open) {
      resetForm();
    }
  }

  function startCreate() {
    resetForm();
    setFeedback(null);
    setFormOpen(true);
  }

  function startEdit(dept: DepartmentWithMeta) {
    setEditingId(dept.id);
    setCode(dept.code ?? "");
    setName(dept.name);
    setUnitType(dept.unit_type ?? "divisi");
    setParentId(dept.parent_id ?? "");
    setDescription(dept.description ?? "");
    setFieldErrors({});
    setFormError(null);
    setFeedback(null);
    setFormOpen(true);
  }

  function handleDeleteClick(dept: DepartmentWithMeta) {
    setFeedback(null);
    if (dept.positionCount > 0) {
      setRestrictTarget(dept);
      return;
    }
    setDeleteTarget(dept);
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    setFormError(null);
    setFieldErrors({});

    startTransition(async () => {
      const result = editingId
        ? await updateDepartmentAction({
            id: editingId,
            code: code || null,
            name,
            unitType,
            parentId: parentId || null,
            description,
          })
        : await createDepartmentAction({
            code: code || null,
            name,
            unitType,
            parentId: parentId || null,
            description,
          });

      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Data divisi berhasil disimpan.",
        });
        setFormOpen(false);
        resetForm();
      } else {
        setFormError(result.error);
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
      }
    });
  }

  function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setFeedback(null);

    startTransition(async () => {
      const result = await deleteDepartmentAction({ id: deleteTarget.id });
      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Divisi berhasil dihapus.",
        });
        if (editingId === deleteTarget.id) {
          resetForm();
        }
        setDeleteTarget(null);
      } else {
        setDeleteTarget(null);
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Direktorat, Divisi & Departemen"
        subtitle="Kelola master unit organisasi (Direktorat, Divisi, Departemen) beserta hierarki induknya."
        actions={
          <Button onClick={startCreate} size="sm" className="h-9 px-4">
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Unit
          </Button>
        }
      />

      <div className="w-full space-y-5 px-6 py-6 xl:px-8">
        {feedback && (
          <div
            role="alert"
            className={cn(
              "relative flex items-start justify-between gap-3 overflow-hidden rounded-lg border bg-card py-3 pr-4 pl-5",
              feedback.type === "success"
                ? "border-primary"
                : "border-danger-border"
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute inset-y-0 left-0 w-1.5",
                feedback.type === "success" ? "bg-primary" : "bg-destructive"
              )}
            />
            <div>
              <p className="font-display text-sm font-bold text-foreground">
                {feedback.type === "success"
                  ? "Perubahan Tersimpan"
                  : "Gagal Memproses"}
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

        {/* Full-width Divisions Table Card */}
        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-2 text-[15px] font-bold text-foreground">
                Daftar Unit Organisasi ({filteredDepartments.length})
              </h2>
              {(["all", "direktorat", "divisi", "departemen"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setUnitTypeFilter(t)}
                  className={cn(
                    "cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors",
                    unitTypeFilter === t
                      ? "bg-primary text-white"
                      : "bg-secondary text-slate-600 hover:bg-brand-soft hover:text-brand-text"
                  )}
                >
                  {t === "all" ? "Semua" : DEPARTMENT_UNIT_LABELS[t]}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-[280px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari direktorat, divisi, departemen..."
                className="h-[34px] bg-background pl-8 text-xs"
              />
            </div>
          </div>

          {departments.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-primary">
                <Building2 className="h-6 w-6" />
              </div>
              <h3 className="mt-4 font-display text-[17px] font-bold text-foreground">
                Belum Ada Data Divisi
              </h3>
              <p className="mt-1.5 max-w-sm text-[13px] leading-5 text-slate-600">
                Tambahkan divisi pertama perusahaan untuk mulai menyusun jabatan
                dan struktur organisasi.
              </p>
              <Button onClick={startCreate} className="mt-5 h-9 px-4">
                <Plus className="mr-1.5 h-4 w-4" />
                Tambah Divisi Pertama
              </Button>
            </div>
          ) : filteredDepartments.length === 0 ? (
            <div className="px-6 py-10 text-center text-xs text-muted-foreground">
              Tidak ada divisi yang cocok dengan pencarian &ldquo;{searchQuery}
              &rdquo;.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-background">
                  <TableRow className="border-b border-border hover:bg-background">
                    <TableHead className="w-[26%] px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Nama Unit
                    </TableHead>
                    <TableHead className="w-[180px] px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Tipe &amp; Induk
                    </TableHead>
                    <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Deskripsi
                    </TableHead>
                    <TableHead className="w-[140px] px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Jabatan
                    </TableHead>
                    <TableHead className="w-[180px] px-5 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100">
                  {filteredDepartments.map((dept) => {
                    const isSelected = formOpen && editingId === dept.id;
                    return (
                      <TableRow
                        key={dept.id}
                        className={cn(
                          "transition-colors",
                          isSelected
                            ? "bg-brand-tint hover:bg-brand-tint"
                            : "bg-card hover:bg-background/60"
                        )}
                      >
                        <TableCell className="px-5 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-foreground">
                              {dept.name}
                            </p>
                            {dept.code && (
                              <span className="inline-flex items-center rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                                {dept.code}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Diperbarui {formatDateTimeId(dept.updated_at)}
                            {dept.updatedByName
                              ? ` · ${dept.updatedByName}`
                              : ""}
                          </p>
                        </TableCell>
                        <TableCell className="px-5 py-3.5 align-top">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                              dept.unit_type === "direktorat"
                                ? "bg-brand-dark text-white"
                                : dept.unit_type === "divisi"
                                  ? "bg-brand-soft text-brand-text"
                                  : "bg-sky-50 text-sky-700"
                            )}
                          >
                            {DEPARTMENT_UNIT_LABELS[dept.unit_type]}
                          </span>
                          {dept.parentName && (
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              Induk: {dept.parentName}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="px-5 py-3.5 align-top text-[13px] whitespace-normal text-slate-600">
                          {dept.description || (
                            <span className="text-slate-400">
                              Belum ada deskripsi
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="px-5 py-3.5 align-top">
                          <span className="inline-flex items-center rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-brand-text">
                            {dept.positionCount} Jabatan
                          </span>
                        </TableCell>
                        <TableCell className="px-5 py-3.5 text-right align-top">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              className="h-7 px-2.5 text-xs"
                              disabled={isPending}
                              onClick={() => startEdit(dept)}
                            >
                              <Pencil className="mr-1 h-3 w-3" />
                              Ubah
                            </Button>
                            <Button
                              type="button"
                              variant="danger-soft"
                              size="xs"
                              className="h-7 px-2.5 text-xs"
                              disabled={isPending}
                              onClick={() => handleDeleteClick(dept)}
                            >
                              <Trash2 className="mr-1 h-3 w-3" />
                              Hapus
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </div>

      {/* Modal: Tambah / Ubah Divisi */}
      <Dialog open={formOpen} onOpenChange={handleFormOpenChange}>
        <DialogContent className="gap-5 p-7 sm:max-w-[580px]">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-bold text-foreground">
              {editingDepartment ? "Ubah Divisi" : "Tambah Divisi"}
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-5 text-slate-600">
              {editingDepartment
                ? `Perbarui informasi untuk divisi ${editingDepartment.name}.`
                : "Tambahkan divisi baru atau pilih dari daftar untuk melihat nama yang sudah ada."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-5">
            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-danger-border bg-danger-soft/50 px-3.5 py-2.5 text-xs text-danger-title"
              >
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label
                  htmlFor="dept-unit-type"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Tipe Unit <span className="text-destructive">*</span>
                </Label>
                <select
                  id="dept-unit-type"
                  value={unitType}
                  onChange={(e) =>
                    setUnitType(e.target.value as DepartmentUnitType)
                  }
                  disabled={isPending}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="direktorat">Direktorat</option>
                  <option value="divisi">Divisi</option>
                  <option value="departemen">Departemen</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label
                  htmlFor="dept-parent"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Induk Unit (Opsional)
                </Label>
                <select
                  id="dept-parent"
                  value={parentId}
                  onChange={(e) => setParentId(e.target.value)}
                  disabled={isPending}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="">— Tanpa Induk —</option>
                  {parentUnitOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      [{DEPARTMENT_UNIT_LABELS[u.unit_type]}] {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="dept-name-combobox"
                className="text-[13px] font-medium text-slate-700"
              >
                Nama Unit <span className="text-destructive">*</span>
              </Label>
              <CreatableCombobox
                id="dept-name-combobox"
                options={departmentNameOptions}
                value={name}
                onChange={(val) => {
                  setName(val);
                  setFormError(null);
                  setFieldErrors((prev) => ({ ...prev, name: [] }));
                }}
                placeholder="Pilih atau ketik nama divisi..."
                searchPlaceholder="Cari atau ketik nama divisi baru..."
                emptyText="Belum ada divisi dengan nama tersebut."
                allowCreate
                disabled={isPending}
              />
              {fieldErrors.name?.[0] && (
                <p className="text-xs text-destructive">
                  {fieldErrors.name[0]}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="dept-code"
                className="text-[13px] font-medium text-slate-700"
              >
                Kode Divisi (Opsional)
              </Label>
              <Input
                id="dept-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase());
                  setFormError(null);
                  setFieldErrors((prev) => ({ ...prev, code: [] }));
                }}
                placeholder="mis. DIR, HRD, OPS (dipakai untuk penomoran dokumen otomatis)"
                maxLength={20}
                disabled={isPending}
                className="h-9 font-mono uppercase"
              />
              {fieldErrors.code?.[0] && (
                <p className="text-xs text-destructive">
                  {fieldErrors.code[0]}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <Label
                htmlFor="dept-description"
                className="text-[13px] font-medium text-slate-700"
              >
                Deskripsi Divisi
              </Label>
              <Textarea
                id="dept-description"
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setFormError(null);
                  setFieldErrors((prev) => ({ ...prev, description: [] }));
                }}
                placeholder="Ringkasan fungsi atau tanggung jawab divisi..."
                rows={5}
                maxLength={500}
                disabled={isPending}
                className="min-h-[120px]"
              />
              {fieldErrors.description?.[0] && (
                <p className="text-xs text-destructive">
                  {fieldErrors.description[0]}
                </p>
              )}
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleFormOpenChange(false)}
                disabled={isPending}
                className="h-10 px-5"
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={isPending || !name.trim()}
                className="h-10 px-5"
              >
                {isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {editingDepartment ? "Simpan Perubahan" : "Simpan Divisi"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Error Hapus Divisi (RESTRICT) per docs/design.md §7 */}
      <Dialog
        open={Boolean(restrictTarget)}
        onOpenChange={(open) => !open && setRestrictTarget(null)}
      >
        <DialogContent className="border-danger-border sm:max-w-[464px]">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-danger-circle text-destructive">
              <X className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-[17px] font-bold text-danger-title">
                Tidak Dapat Menghapus Divisi
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-5 text-slate-600">
                Divisi{" "}
                <span className="font-semibold text-foreground">
                  {restrictTarget?.name}
                </span>{" "}
                masih digunakan oleh{" "}
                <span className="font-semibold text-foreground">
                  {restrictTarget?.positionCount} jabatan aktif
                </span>
                . Pindahkan atau hapus seluruh jabatan di dalam divisi ini
                terlebih dahulu (aturan RESTRICT).
              </DialogDescription>
            </DialogHeader>
          </div>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="destructive"
              onClick={() => setRestrictTarget(null)}
            >
              Mengerti, Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Konfirmasi Hapus Divisi per docs/design.md §7 */}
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
                Konfirmasi Hapus Divisi
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-5 text-slate-600">
                Anda yakin ingin menghapus divisi{" "}
                <span className="font-semibold text-foreground">
                  {deleteTarget?.name}
                </span>
                ? Tindakan ini tidak dapat dibatalkan.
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
