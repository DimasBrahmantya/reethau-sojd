"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import {
  AlertTriangle,
  Briefcase,
  Check,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { createDepartmentAction } from "@/actions/departments";
import {
  createEmployeeAction,
  deleteEmployeeAction,
  updateEmployeeAction,
} from "@/actions/employees";
import {
  createPositionAction,
  deletePositionAction,
  updatePositionAction,
} from "@/actions/positions";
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
import type {
  PositionEmployeeItem,
  PositionWithMeta,
} from "@/lib/queries/positions";
import { cn } from "@/lib/utils/cn";
import { formatDateTimeId } from "@/lib/utils/format";
import type { DepartmentRow } from "@/types/database";

interface PositionsManagerProps {
  departments: Pick<DepartmentRow, "id" | "name">[];
  positions: PositionWithMeta[];
}

/**
 * Returns the set of position IDs that are descendants of `rootId` (including `rootId`).
 * Used to exclude cycle-forming options from the parent selector.
 */
function getSubtreeIds(
  rootId: string,
  positions: PositionWithMeta[]
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const pos of positions) {
    if (!pos.parent_position_id) continue;
    const list = childrenByParent.get(pos.parent_position_id) ?? [];
    list.push(pos.id);
    childrenByParent.set(pos.parent_position_id, list);
  }

  const result = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const childId of childrenByParent.get(current) ?? []) {
      if (!result.has(childId)) {
        result.add(childId);
        queue.push(childId);
      }
    }
  }
  return result;
}

export function PositionsManager({
  departments,
  positions,
}: PositionsManagerProps) {
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  // Position form fields
  const [name, setName] = useState("");
  const [departmentId, setDepartmentId] = useState<string>(
    departments[0]?.id ?? ""
  );
  const [parentPositionId, setParentPositionId] = useState<string>("");
  const [level, setLevel] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<string>("0");

  // Pending initial holders when creating a new position
  const [pendingHolders, setPendingHolders] = useState<string[]>([]);
  const [newHolderInput, setNewHolderInput] = useState("");

  // Inline employee editing when editing an existing position
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(
    null
  );
  const [editingEmployeeName, setEditingEmployeeName] = useState("");
  const [addEmployeeName, setAddEmployeeName] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<PositionWithMeta | null>(
    null
  );
  const [restrictTarget, setRestrictTarget] = useState<PositionWithMeta | null>(
    null
  );
  const [deleteEmpTarget, setDeleteEmpTarget] =
    useState<PositionEmployeeItem | null>(null);

  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLDivElement>(null);

  const editingPosition = useMemo(
    () => positions.find((p) => p.id === editingId) ?? null,
    [positions, editingId]
  );

  const deptCountMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const pos of positions) {
      map.set(pos.department_id, (map.get(pos.department_id) ?? 0) + 1);
    }
    return map;
  }, [positions]);

  const filteredPositions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return positions.filter((pos) => {
      if (
        selectedDeptFilter !== "all" &&
        pos.department_id !== selectedDeptFilter
      ) {
        return false;
      }
      if (!q) return true;
      const holdersText = pos.employees
        .map((e) => e.full_name.toLowerCase())
        .join(" ");
      return (
        pos.name.toLowerCase().includes(q) ||
        pos.departmentName.toLowerCase().includes(q) ||
        (pos.parentPositionName ?? "").toLowerCase().includes(q) ||
        holdersText.includes(q)
      );
    });
  }, [positions, selectedDeptFilter, searchQuery]);

  // Creatable Combobox options
  const positionNameOptions: ComboboxOption[] = useMemo(() => {
    const seen = new Set<string>();
    const opts: ComboboxOption[] = [];
    for (const p of positions) {
      const key = p.name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      opts.push({
        value: p.name,
        label: p.name,
        sublabel: p.departmentName,
      });
    }
    return opts;
  }, [positions]);

  const departmentOptions: ComboboxOption[] = useMemo(
    () =>
      departments.map((d) => ({
        value: d.id,
        label: d.name,
        sublabel: `${deptCountMap.get(d.id) ?? 0} jabatan`,
      })),
    [departments, deptCountMap]
  );

  const parentOptions: ComboboxOption[] = useMemo(() => {
    const excluded = editingId
      ? getSubtreeIds(editingId, positions)
      : new Set<string>();
    return positions
      .filter((p) => !excluded.has(p.id))
      .map((p) => ({
        value: p.id,
        label: p.name,
        sublabel: p.departmentName,
      }));
  }, [editingId, positions]);

  const knownEmployeeNameOptions: ComboboxOption[] = useMemo(() => {
    const seen = new Set<string>();
    const opts: ComboboxOption[] = [];
    for (const p of positions) {
      for (const emp of p.employees) {
        const key = emp.full_name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        opts.push({
          value: emp.full_name,
          label: emp.full_name,
          sublabel: p.name,
        });
      }
    }
    return opts;
  }, [positions]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setDepartmentId(
      selectedDeptFilter !== "all"
        ? selectedDeptFilter
        : (departments[0]?.id ?? "")
    );
    setParentPositionId("");
    setLevel("");
    setSortOrder("0");
    setPendingHolders([]);
    setNewHolderInput("");
    setEditingEmployeeId(null);
    setEditingEmployeeName("");
    setAddEmployeeName("");
    setFieldErrors({});
  }

  function startCreate() {
    resetForm();
    setFeedback(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function startEdit(pos: PositionWithMeta) {
    setEditingId(pos.id);
    setName(pos.name);
    setDepartmentId(pos.department_id);
    setParentPositionId(pos.parent_position_id ?? "");
    setLevel(pos.level !== null ? String(pos.level) : "");
    setSortOrder(String(pos.sort_order));
    setPendingHolders([]);
    setNewHolderInput("");
    setEditingEmployeeId(null);
    setEditingEmployeeName("");
    setAddEmployeeName("");
    setFieldErrors({});
    setFeedback(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function handleInlineCreateDepartment(deptName: string) {
    setFeedback(null);
    const result = await createDepartmentAction({
      name: deptName,
      description: null,
    });
    if (result.success && result.data) {
      setDepartmentId(result.data.id);
      setFeedback({
        type: "success",
        text: `Divisi "${result.data.name}" ditambahkan dan langsung dipilih.`,
      });
    } else if (!result.success) {
      setFeedback({ type: "error", text: result.error });
    }
  }

  function handleAddPendingHolder(holderName: string) {
    const clean = holderName.trim();
    if (!clean) return;
    if (
      pendingHolders.some((h) => h.toLowerCase() === clean.toLowerCase())
    ) {
      return;
    }
    setPendingHolders((prev) => [...prev, clean]);
    setNewHolderInput("");
  }

  function handleSubmitPosition(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    setFieldErrors({});

    startTransition(async () => {
      if (editingId) {
        const result = await updatePositionAction({
          id: editingId,
          name,
          departmentId,
          parentPositionId: parentPositionId || null,
          level: level === "" ? null : Number(level),
          sortOrder: sortOrder === "" ? 0 : Number(sortOrder),
        });

        if (result.success) {
          setFeedback({
            type: "success",
            text: result.message ?? "Jabatan berhasil diperbarui.",
          });
        } else {
          setFeedback({ type: "error", text: result.error });
          if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        }
      } else {
        const holdersToSave = [...pendingHolders];
        if (
          newHolderInput.trim().length >= 2 &&
          !holdersToSave.some(
            (h) => h.toLowerCase() === newHolderInput.trim().toLowerCase()
          )
        ) {
          holdersToSave.push(newHolderInput.trim());
        }

        const result = await createPositionAction({
          name,
          departmentId,
          parentPositionId: parentPositionId || null,
          level: level === "" ? null : Number(level),
          sortOrder: sortOrder === "" ? 0 : Number(sortOrder),
          holderNames: holdersToSave,
        });

        if (result.success) {
          setFeedback({
            type: "success",
            text: result.message ?? "Jabatan berhasil ditambahkan.",
          });
          resetForm();
        } else {
          setFeedback({ type: "error", text: result.error });
          if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        }
      }
    });
  }

  function handleAddEmployee(holderName: string) {
    if (!editingId) return;
    const clean = holderName.trim();
    if (clean.length < 2) {
      setFeedback({
        type: "error",
        text: "Nama pemegang jabatan minimal 2 karakter.",
      });
      return;
    }
    setFeedback(null);

    startTransition(async () => {
      const result = await createEmployeeAction({
        positionId: editingId,
        fullName: clean,
      });
      if (result.success) {
        setAddEmployeeName("");
        setFeedback({
          type: "success",
          text: result.message ?? "Pemegang jabatan ditambahkan.",
        });
      } else {
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleSaveEmployeeRename(emp: PositionEmployeeItem) {
    const clean = editingEmployeeName.trim();
    if (clean.length < 2) {
      setFeedback({
        type: "error",
        text: "Nama pemegang jabatan minimal 2 karakter.",
      });
      return;
    }
    setFeedback(null);

    startTransition(async () => {
      const result = await updateEmployeeAction({
        id: emp.id,
        positionId: emp.position_id,
        fullName: clean,
      });
      if (result.success) {
        setEditingEmployeeId(null);
        setEditingEmployeeName("");
        setFeedback({
          type: "success",
          text: result.message ?? "Nama pemegang jabatan diperbarui.",
        });
      } else {
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleDeleteEmployeeConfirm() {
    if (!deleteEmpTarget) return;
    setFeedback(null);

    startTransition(async () => {
      const result = await deleteEmployeeAction({ id: deleteEmpTarget.id });
      if (result.success) {
        setDeleteEmpTarget(null);
        setFeedback({
          type: "success",
          text: result.message ?? "Pemegang jabatan dihapus.",
        });
      } else {
        setDeleteEmpTarget(null);
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleDeletePositionClick(pos: PositionWithMeta) {
    setFeedback(null);
    if (pos.childCount > 0 || pos.employees.length > 0 || pos.jdCount > 0) {
      setRestrictTarget(pos);
      return;
    }
    setDeleteTarget(pos);
  }

  function handleDeletePositionConfirm() {
    if (!deleteTarget) return;
    setFeedback(null);

    startTransition(async () => {
      const result = await deletePositionAction({ id: deleteTarget.id });
      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Jabatan berhasil dihapus.",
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

  const restrictBlockers = useMemo(() => {
    if (!restrictTarget) return [];
    const items: string[] = [];
    if (restrictTarget.childCount > 0) {
      items.push(`${restrictTarget.childCount} jabatan bawahan`);
    }
    if (restrictTarget.employees.length > 0) {
      items.push(`${restrictTarget.employees.length} pemegang jabatan`);
    }
    if (restrictTarget.jdCount > 0) {
      items.push(`${restrictTarget.jdCount} riwayat Job Description`);
    }
    return items;
  }, [restrictTarget]);

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Jabatan & Pemegang"
        subtitle="Kelola jabatan, relasi divisi, atasan langsung (anti-siklus), serta daftar pemegang jabatan."
        actions={
          <Button onClick={startCreate} size="sm" className="h-9 px-4">
            <Plus className="mr-1.5 h-4 w-4" />
            Tambah Jabatan
          </Button>
        }
      />

      <div className="mx-auto w-full max-w-[1188px] space-y-5 px-6 py-7 xl:px-8">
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

        {/* Division Filter Bar Pills per docs/design.md §5.5 */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDeptFilter("all")}
            className={cn(
              "h-8 cursor-pointer rounded-md px-3 text-xs font-semibold transition-colors",
              selectedDeptFilter === "all"
                ? "bg-primary text-white"
                : "border border-input bg-card text-slate-600 hover:bg-secondary hover:text-foreground"
            )}
          >
            Semua Divisi ({positions.length})
          </button>
          {departments.map((dept) => {
            const count = deptCountMap.get(dept.id) ?? 0;
            const active = selectedDeptFilter === dept.id;
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => setSelectedDeptFilter(dept.id)}
                className={cn(
                  "h-8 cursor-pointer rounded-md px-3 text-xs font-semibold transition-colors",
                  active
                    ? "bg-primary text-white"
                    : "border border-input bg-card text-slate-600 hover:bg-secondary hover:text-foreground"
                )}
              >
                {dept.name} ({count})
              </button>
            );
          })}
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* Left: Positions Table Card */}
          <section className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-[15px] font-bold text-foreground">
                Daftar Jabatan ({filteredPositions.length})
              </h2>
              <div className="relative w-full sm:w-[240px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari jabatan atau pemegang..."
                  className="h-[34px] bg-background pl-8 text-xs"
                />
              </div>
            </div>

            {positions.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-primary">
                  <Briefcase className="h-6 w-6" />
                </div>
                <h3 className="mt-4 font-display text-[17px] font-bold text-foreground">
                  Belum Ada Data Jabatan
                </h3>
                <p className="mt-1.5 max-w-sm text-[13px] leading-5 text-slate-600">
                  Mulai dengan menambahkan jabatan puncak (mis. Direktur Utama
                  pada divisi Direksi), lalu tambahkan jabatan di bawahnya.
                </p>
                <Button onClick={startCreate} className="mt-5 h-9 px-4">
                  <Plus className="mr-1.5 h-4 w-4" />
                  Tambah Jabatan Pertama
                </Button>
              </div>
            ) : filteredPositions.length === 0 ? (
              <div className="px-6 py-10 text-center text-xs text-muted-foreground">
                Tidak ada jabatan yang cocok dengan filter atau pencarian saat
                ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-background">
                    <TableRow className="border-b border-border hover:bg-background">
                      <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Jabatan
                      </TableHead>
                      <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Divisi
                      </TableHead>
                      <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Atasan Langsung
                      </TableHead>
                      <TableHead className="px-4 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Pemegang
                      </TableHead>
                      <TableHead className="px-4 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                        Aksi
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    {filteredPositions.map((pos) => {
                      const isSelected = editingId === pos.id;
                      return (
                        <TableRow
                          key={pos.id}
                          className={cn(
                            "transition-colors",
                            isSelected
                              ? "bg-brand-tint hover:bg-brand-tint"
                              : "bg-card hover:bg-background/60"
                          )}
                        >
                          <TableCell className="px-4 py-3.5 align-top">
                            <p className="text-[13px] font-semibold text-foreground">
                              {pos.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {pos.level !== null ? `Lv.${pos.level} · ` : ""}
                              Urutan {pos.sort_order} ·{" "}
                              {formatDateTimeId(pos.updated_at)}
                            </p>
                          </TableCell>
                          <TableCell className="px-4 py-3.5 align-top text-[13px] text-slate-700">
                            {pos.departmentName}
                          </TableCell>
                          <TableCell className="px-4 py-3.5 align-top text-[13px] text-slate-600">
                            {pos.parentPositionName ? (
                              pos.parentPositionName
                            ) : (
                              <span className="font-medium text-brand-dark">
                                - (Root Bagan)
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="px-4 py-3.5 align-top">
                            {pos.employees.length === 0 ? (
                              <span className="inline-flex items-center rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-warning-foreground">
                                Kosong
                              </span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {pos.employees.map((emp) => (
                                  <span
                                    key={emp.id}
                                    className="inline-flex items-center rounded-md bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-text"
                                  >
                                    {emp.full_name}
                                  </span>
                                ))}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="px-4 py-3.5 text-right align-top">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                className="h-7 px-2.5 text-xs"
                                disabled={isPending}
                                onClick={() => startEdit(pos)}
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
                                onClick={() => handleDeletePositionClick(pos)}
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

          {/* Right: Position Form Panel */}
          <aside
            ref={formRef}
            className="space-y-5 rounded-xl border border-border bg-card p-5 lg:sticky lg:top-6"
          >
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                {editingPosition ? "Ubah Jabatan" : "Form Jabatan (Tambah)"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {editingPosition
                  ? `Sedang menyunting: ${editingPosition.name}`
                  : "Lengkapi identitas jabatan, divisi, atasan langsung, dan pemegang jabatan."}
              </p>
            </div>

            <form onSubmit={handleSubmitPosition} className="space-y-4">
              <div className="space-y-1.5">
                <Label
                  htmlFor="pos-name-combobox"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Nama Jabatan <span className="text-destructive">*</span>
                </Label>
                <CreatableCombobox
                  id="pos-name-combobox"
                  options={positionNameOptions}
                  value={name}
                  onChange={(val) => {
                    setName(val);
                    setFieldErrors((prev) => ({ ...prev, name: [] }));
                  }}
                  placeholder="Pilih atau ketik nama jabatan..."
                  searchPlaceholder="Ketik nama jabatan..."
                  emptyText="Ketik nama jabatan baru di atas."
                  allowCreate
                  disabled={isPending}
                />
                {fieldErrors.name?.[0] && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.name[0]}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="pos-dept-combobox"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Divisi <span className="text-destructive">*</span>
                </Label>
                <CreatableCombobox
                  id="pos-dept-combobox"
                  options={departmentOptions}
                  value={departmentId}
                  onChange={(val) => {
                    setDepartmentId(val);
                    setFieldErrors((prev) => ({ ...prev, departmentId: [] }));
                  }}
                  onCreateOption={handleInlineCreateDepartment}
                  placeholder="Pilih divisi..."
                  searchPlaceholder="Cari atau ketik divisi baru..."
                  emptyText="Divisi tidak ditemukan."
                  allowCreate
                  disabled={isPending}
                />
                {fieldErrors.departmentId?.[0] && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.departmentId[0]}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="pos-parent-combobox"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Atasan Langsung (Anti-Siklus)
                </Label>
                <CreatableCombobox
                  id="pos-parent-combobox"
                  options={parentOptions}
                  value={parentPositionId}
                  onChange={(val) => {
                    setParentPositionId(val);
                    setFieldErrors((prev) => ({
                      ...prev,
                      parentPositionId: [],
                    }));
                  }}
                  placeholder="- (Root Bagan)"
                  searchPlaceholder="Cari jabatan atasan..."
                  emptyText="Tidak ada jabatan atasan tersedia."
                  allowClear
                  clearLabel="- (Root Bagan)"
                  allowCreate={false}
                  disabled={isPending}
                />
                {fieldErrors.parentPositionId?.[0] && (
                  <p className="text-xs text-destructive">
                    {fieldErrors.parentPositionId[0]}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="pos-level"
                    className="text-[13px] font-medium text-slate-700"
                  >
                    Level (Opsional)
                  </Label>
                  <Input
                    id="pos-level"
                    type="number"
                    min={1}
                    max={99}
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    placeholder="mis. 1"
                    disabled={isPending}
                    className="h-[38px]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="pos-sort"
                    className="text-[13px] font-medium text-slate-700"
                  >
                    Urutan Tampil
                  </Label>
                  <Input
                    id="pos-sort"
                    type="number"
                    min={0}
                    max={9999}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    placeholder="0"
                    disabled={isPending}
                    className="h-[38px]"
                  />
                </div>
              </div>

              {/* Pending Holders (only during Create mode) */}
              {!editingPosition && (
                <div className="space-y-2 border-t border-border pt-3">
                  <Label
                    htmlFor="pos-new-holder"
                    className="text-[13px] font-medium text-slate-700"
                  >
                    Nama Pemegang Jabatan (Opsional)
                  </Label>
                  <div className="flex gap-2">
                    <div className="min-w-0 flex-1">
                      <CreatableCombobox
                        id="pos-new-holder"
                        options={knownEmployeeNameOptions}
                        value={newHolderInput}
                        onChange={(val) => setNewHolderInput(val)}
                        onCreateOption={(label) =>
                          handleAddPendingHolder(label)
                        }
                        placeholder="Ketik atau pilih nama..."
                        searchPlaceholder="Cari atau ketik nama pemegang..."
                        emptyText="Ketik nama baru lalu klik tambah."
                        allowCreate
                        disabled={isPending}
                      />
                    </div>
                    <Button
                      type="button"
                      variant="soft-brand"
                      size="sm"
                      disabled={isPending || newHolderInput.trim().length < 2}
                      onClick={() => handleAddPendingHolder(newHolderInput)}
                      className="h-[38px] px-3"
                    >
                      <UserPlus className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="text-[11px] leading-4 text-muted-foreground">
                    Kosongkan agar tampil &ldquo;Kosong&rdquo;. Satu jabatan
                    dapat memiliki lebih dari satu pemegang.
                  </p>
                  {pendingHolders.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {pendingHolders.map((holder) => (
                        <span
                          key={holder}
                          className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-1 text-xs font-medium text-brand-text"
                        >
                          {holder}
                          <button
                            type="button"
                            onClick={() =>
                              setPendingHolders((prev) =>
                                prev.filter((h) => h !== holder)
                              )
                            }
                            aria-label={`Hapus ${holder}`}
                            className="cursor-pointer rounded hover:bg-brand-dark/10"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <Button
                  type="submit"
                  disabled={isPending || !name.trim() || !departmentId}
                  className="h-10 flex-1"
                >
                  {isPending && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  {editingPosition ? "Simpan Perubahan" : "Simpan Jabatan"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetForm}
                  disabled={isPending}
                  className="h-10 px-4"
                >
                  Reset
                </Button>
              </div>
            </form>

            {/* Live Employees Manager (when editing an existing position) */}
            {editingPosition && (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[13px] font-bold text-foreground">
                    Pemegang Jabatan ({editingPosition.employees.length})
                  </h3>
                  {editingPosition.employees.length === 0 && (
                    <span className="inline-flex items-center rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning-foreground">
                      Kosong
                    </span>
                  )}
                </div>

                {editingPosition.employees.length > 0 && (
                  <ul className="space-y-2">
                    {editingPosition.employees.map((emp) => {
                      const isEditingEmp = editingEmployeeId === emp.id;
                      return (
                        <li
                          key={emp.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2"
                        >
                          {isEditingEmp ? (
                            <div className="flex flex-1 items-center gap-1.5">
                              <Input
                                value={editingEmployeeName}
                                onChange={(e) =>
                                  setEditingEmployeeName(e.target.value)
                                }
                                disabled={isPending}
                                className="h-7 bg-card text-xs"
                              />
                              <Button
                                type="button"
                                size="icon-xs"
                                disabled={isPending}
                                onClick={() => handleSaveEmployeeRename(emp)}
                                aria-label="Simpan nama"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="icon-xs"
                                disabled={isPending}
                                onClick={() => {
                                  setEditingEmployeeId(null);
                                  setEditingEmployeeName("");
                                }}
                                aria-label="Batal ubah"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <>
                              <span className="truncate text-[13px] font-medium text-foreground">
                                {emp.full_name}
                              </span>
                              <div className="flex shrink-0 items-center gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  disabled={isPending}
                                  onClick={() => {
                                    setEditingEmployeeId(emp.id);
                                    setEditingEmployeeName(emp.full_name);
                                  }}
                                  aria-label={`Ubah ${emp.full_name}`}
                                >
                                  <Pencil className="h-3 w-3 text-slate-600" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon-xs"
                                  disabled={isPending}
                                  onClick={() => setDeleteEmpTarget(emp)}
                                  aria-label={`Hapus ${emp.full_name}`}
                                >
                                  <Trash2 className="h-3 w-3 text-destructive" />
                                </Button>
                              </div>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                <div className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <CreatableCombobox
                      options={knownEmployeeNameOptions}
                      value={addEmployeeName}
                      onChange={(val) => setAddEmployeeName(val)}
                      onCreateOption={(label) => handleAddEmployee(label)}
                      placeholder="Tambah pemegang jabatan..."
                      searchPlaceholder="Ketik nama pemegang baru..."
                      emptyText="Ketik nama baru lalu klik tambah."
                      allowCreate
                      disabled={isPending}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="soft-brand"
                    size="sm"
                    disabled={isPending || addEmployeeName.trim().length < 2}
                    onClick={() => handleAddEmployee(addEmployeeName)}
                    className="h-[38px] px-3"
                  >
                    <UserPlus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Modal: Error Hapus Jabatan (RESTRICT) */}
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
                Tidak Dapat Menghapus Jabatan
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-5 text-slate-600">
                Jabatan{" "}
                <span className="font-semibold text-foreground">
                  {restrictTarget?.name}
                </span>{" "}
                masih terhubung dengan{" "}
                <span className="font-semibold text-foreground">
                  {restrictBlockers.join(", ")}
                </span>
                . Sesuai aturan RESTRICT, jabatan yang masih dipakai atau
                memiliki riwayat JD tidak dapat dihapus.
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

      {/* Modal: Konfirmasi Hapus Jabatan */}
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
                Konfirmasi Hapus Jabatan
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-5 text-slate-600">
                Anda yakin ingin menghapus jabatan{" "}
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
              onClick={handleDeletePositionConfirm}
              disabled={isPending}
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ya, Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Konfirmasi Hapus Pemegang Jabatan */}
      <Dialog
        open={Boolean(deleteEmpTarget)}
        onOpenChange={(open) => !open && setDeleteEmpTarget(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-[17px] font-bold text-foreground">
                Hapus Pemegang Jabatan
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-5 text-slate-600">
                Hapus{" "}
                <span className="font-semibold text-foreground">
                  {deleteEmpTarget?.full_name}
                </span>{" "}
                dari jabatan ini? Jika tidak ada pemegang tersisa, jabatan akan
                tampil sebagai &ldquo;Kosong&rdquo;.
              </DialogDescription>
            </DialogHeader>
          </div>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteEmpTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteEmployeeConfirm}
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
