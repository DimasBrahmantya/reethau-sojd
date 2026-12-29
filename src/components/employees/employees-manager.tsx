"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  IdCard,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  createEmployeeAction,
  deleteEmployeeAction,
  updateEmployeeAction,
} from "@/actions/employees";
import { PageTopbar } from "@/components/layout/page-topbar";
import { ImportExcelDialog } from "@/components/positions/import-excel-dialog";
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
import type {
  EmployeeDirectoryItem,
  EmployeesPageData,
} from "@/lib/queries/employees";
import { cn } from "@/lib/utils/cn";
import { formatDateTimeId } from "@/lib/utils/format";

interface EmployeesManagerProps {
  data: EmployeesPageData;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function EmployeesManager({ data }: EmployeesManagerProps) {
  const { employees, customFieldKeys, positions, departments, importLogs } =
    data;

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDeptId, setSelectedDeptId] = useState<string>("all");
  const [importOpen, setImportOpen] = useState(false);

  // Add / Edit employee dialog
  const [formOpen, setFormOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeDirectoryItem | null>(
    null
  );
  const [employeeCode, setEmployeeCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [positionId, setPositionId] = useState<string>(positions[0]?.id ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] =
    useState<EmployeeDirectoryItem | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return employees.filter((emp) => {
      if (selectedDeptId !== "all" && emp.departmentId !== selectedDeptId) {
        return false;
      }
      if (!q) return true;
      const customText = Object.values(emp.customFields).join(" ").toLowerCase();
      return (
        (emp.employee_code ?? "").toLowerCase().includes(q) ||
        emp.full_name.toLowerCase().includes(q) ||
        emp.positionName.toLowerCase().includes(q) ||
        emp.departmentName.toLowerCase().includes(q) ||
        (emp.grade ?? "").toLowerCase().includes(q) ||
        customText.includes(q)
      );
    });
  }, [employees, searchQuery, selectedDeptId]);

  function openCreate() {
    setEditingEmp(null);
    setEmployeeCode("");
    setFullName("");
    setPositionId(positions[0]?.id ?? "");
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(emp: EmployeeDirectoryItem) {
    setEditingEmp(emp);
    setEmployeeCode(emp.employee_code ?? "");
    setFullName(emp.full_name);
    setPositionId(emp.position_id);
    setFormError(null);
    setFormOpen(true);
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError(null);
    setFeedback(null);

    startTransition(async () => {
      const res = editingEmp
        ? await updateEmployeeAction({
            id: editingEmp.id,
            positionId,
            employeeCode: employeeCode.trim() || null,
            fullName,
          })
        : await createEmployeeAction({
            positionId,
            employeeCode: employeeCode.trim() || null,
            fullName,
          });

      if (!res.success) {
        setFormError(res.error);
        return;
      }

      setFormOpen(false);
      setFeedback({
        type: "success",
        text: res.message ?? "Data karyawan berhasil disimpan.",
      });
    });
  }

  function handleDeleteConfirm() {
    if (!deleteTarget) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await deleteEmployeeAction({ id: deleteTarget.id });
      setDeleteTarget(null);
      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message ?? "Data karyawan berhasil dihapus.",
        });
      } else {
        setFeedback({ type: "error", text: res.error });
      }
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Data Karyawan"
        subtitle="Kelola direktori karyawan, ID Karyawan, serta import Excel fleksibel dengan penyimpanan arsip file asli."
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 px-3.5"
              onClick={() => {
                setFeedback(null);
                setImportOpen(true);
              }}
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4 text-primary" />
              Import Excel
            </Button>
            <Button size="sm" className="h-9 px-4" onClick={openCreate}>
              <Plus className="mr-1.5 h-4 w-4" />
              Tambah Karyawan
            </Button>
          </div>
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
                  ? "Berhasil Disimpan"
                  : "Gagal Memproses"}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">{feedback.text}</p>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Tutup notifikasi"
              className="cursor-pointer rounded p-1 text-slate-400 hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDeptId("all")}
            className={cn(
              "h-8 cursor-pointer rounded-md px-3 text-xs font-semibold transition-colors",
              selectedDeptId === "all"
                ? "bg-primary text-white"
                : "border border-input bg-card text-slate-600 hover:bg-secondary"
            )}
          >
            Semua Unit ({employees.length})
          </button>
          {departments.map((dept) => {
            const count = employees.filter(
              (e) => e.departmentId === dept.id
            ).length;
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => setSelectedDeptId(dept.id)}
                className={cn(
                  "h-8 cursor-pointer rounded-md px-3 text-xs font-semibold transition-colors",
                  selectedDeptId === dept.id
                    ? "bg-primary text-white"
                    : "border border-input bg-card text-slate-600 hover:bg-secondary"
                )}
              >
                {dept.name} ({count})
              </button>
            );
          })}
        </div>

        {/* Employees Directory Table */}
        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[15px] font-bold text-foreground">
                Daftar Karyawan ({filteredEmployees.length})
              </h2>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                Diurutkan dari jabatan tertinggi · Kolom tambahan dari file
                Excel otomatis tampil di tabel ini.
              </p>
            </div>
            <div className="relative w-full sm:w-[320px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari ID karyawan, nama, jabatan, atau kolom Excel..."
                className="h-[34px] bg-background pl-8 text-xs"
              />
            </div>
          </div>

          {filteredEmployees.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-primary">
                <IdCard className="h-6 w-6" />
              </div>
              <p className="mt-3 text-sm font-semibold text-foreground">
                {searchQuery
                  ? `Tidak ada karyawan yang cocok dengan "${searchQuery}"`
                  : "Belum ada data karyawan"}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-background">
                  <TableRow className="border-b border-border hover:bg-background">
                    <TableHead className="w-[130px] px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      ID Karyawan
                    </TableHead>
                    <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Nama Karyawan
                    </TableHead>
                    <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Jabatan
                    </TableHead>
                    <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Unit &amp; Grade
                    </TableHead>
                    {customFieldKeys.map((colKey) => (
                      <TableHead
                        key={colKey}
                        className="px-4 py-3 text-[11px] font-semibold tracking-wider text-brand-text uppercase"
                      >
                        {colKey}
                      </TableHead>
                    ))}
                    <TableHead className="w-[140px] px-4 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100">
                  {filteredEmployees.map((emp) => (
                    <TableRow
                      key={emp.id}
                      className="bg-card hover:bg-background/60"
                    >
                      <TableCell className="px-4 py-3 align-top">
                        {emp.employee_code ? (
                          <span className="inline-flex rounded bg-brand-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-brand-dark">
                            {emp.employee_code}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 align-top text-[13px] font-semibold text-foreground">
                        {emp.full_name}
                      </TableCell>
                      <TableCell className="px-4 py-3 align-top text-[13px] text-slate-700">
                        <p className="font-medium text-foreground">
                          {emp.positionName}
                        </p>
                        {emp.positionCode && (
                          <p className="font-mono text-[10.5px] text-muted-foreground">
                            {emp.positionCode}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3 align-top text-xs text-slate-600">
                        <p>{emp.departmentName}</p>
                        {emp.grade && (
                          <span className="mt-0.5 inline-flex rounded bg-secondary px-1.5 py-0.25 text-[10px] font-semibold text-slate-600">
                            {emp.grade}
                          </span>
                        )}
                      </TableCell>
                      {customFieldKeys.map((colKey) => (
                        <TableCell
                          key={colKey}
                          className="px-4 py-3 align-top text-xs text-slate-700"
                        >
                          {emp.customFields[colKey] || (
                            <span className="text-slate-400">-</span>
                          )}
                        </TableCell>
                      ))}
                      <TableCell className="px-4 py-3 text-right align-top">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            className="h-7 px-2 text-xs"
                            disabled={isPending}
                            onClick={() => openEdit(emp)}
                          >
                            <Pencil className="mr-1 h-3 w-3" />
                            Ubah
                          </Button>
                          <Button
                            type="button"
                            variant="danger-soft"
                            size="xs"
                            className="h-7 px-2 text-xs"
                            disabled={isPending}
                            onClick={() => setDeleteTarget(emp)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        {/* Uploaded Excel File Archive for Developer / Admin */}
        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-[15px] font-bold text-foreground">
              Arsip File Import Excel ({importLogs.length})
            </h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Setiap file Excel/CSV yang diunggah otomatis tersimpan di database
              sehingga developer/admin dapat mengunduh file aslinya untuk
              penyesuaian struktur sistem.
            </p>
          </div>

          {importLogs.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-muted-foreground">
              Belum ada file Excel yang diunggah. Gunakan tombol{" "}
              <span className="font-semibold text-foreground">Import Excel</span>{" "}
              di atas untuk mulai mengimpor data.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {importLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-primary" />
                      <p className="truncate text-[13px] font-semibold text-foreground">
                        {log.file_name}
                      </p>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                          log.status === "imported"
                            ? "bg-brand-soft text-brand-text"
                            : "bg-secondary text-slate-600"
                        )}
                      >
                        {log.status === "imported" ? "Terimpor" : "Diunggah"}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {log.row_count} baris · {formatFileSize(log.file_size)}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Diunggah {formatDateTimeId(log.created_at)}
                      {log.uploadedByName ? ` oleh ${log.uploadedByName}` : ""}
                    </p>
                    {log.headers.length > 0 && (
                      <p className="truncate text-[11px] text-slate-600">
                        <span className="font-medium">Kolom file:</span>{" "}
                        {log.headers.join(", ")}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    asChild
                    className="h-8 shrink-0 text-xs"
                  >
                    <a
                      href={`/api/employees/imports/${encodeURIComponent(log.id)}/download`}
                      download
                    >
                      <Download className="mr-1.5 h-3.5 w-3.5" />
                      Download File Asli
                    </a>
                  </Button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Employee Dialog */}
      <Dialog open={formOpen} onOpenChange={(o) => !isPending && setFormOpen(o)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="font-display text-lg">
              {editingEmp ? "Ubah Data Karyawan" : "Tambah Karyawan"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Data karyawan otomatis tersinkronisasi dengan Jabatan &amp;
              Pemegang serta Bagan Struktur Organisasi.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSave} className="space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-lg border border-danger-border bg-danger-soft/60 px-3 py-2 text-xs text-danger-title"
              >
                {formError}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="emp-code" className="text-xs font-semibold">
                ID Karyawan / NIK (Opsional)
              </Label>
              <Input
                id="emp-code"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                placeholder="mis. RCE-029"
                disabled={isPending}
                className="h-9 font-mono text-xs uppercase"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-name" className="text-xs font-semibold">
                Nama Lengkap <span className="text-destructive">*</span>
              </Label>
              <Input
                id="emp-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nama lengkap karyawan"
                required
                disabled={isPending}
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-position" className="text-xs font-semibold">
                Jabatan <span className="text-destructive">*</span>
              </Label>
              <select
                id="emp-position"
                value={positionId}
                onChange={(e) => setPositionId(e.target.value)}
                required
                disabled={isPending}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
              >
                {positions.map((pos) => (
                  <option key={pos.id} value={pos.id}>
                    {pos.name}
                    {pos.grade ? ` (${pos.grade})` : ""} — {pos.departmentName}
                  </option>
                ))}
              </select>
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={isPending || !fullName.trim() || !positionId}
              >
                {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <DialogContent className="sm:max-w-[440px]">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-base">
                Hapus Data Karyawan
              </DialogTitle>
              <DialogDescription className="text-xs">
                Hapus{" "}
                <span className="font-semibold text-foreground">
                  {deleteTarget?.full_name}
                </span>
                {deleteTarget?.employee_code
                  ? ` (${deleteTarget.employee_code})`
                  : ""}{" "}
                dari jabatan {deleteTarget?.positionName}?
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

      {/* Flexible Excel Import Dialog */}
      <ImportExcelDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={(message) =>
          setFeedback({ type: "success", text: message })
        }
      />
    </div>
  );
}
