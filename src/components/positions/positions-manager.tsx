"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  Briefcase,
  Check,
  FileSpreadsheet,
  GripVertical,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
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
  reorderPositionsAction,
  updatePositionAction,
} from "@/actions/positions";
import { PageTopbar } from "@/components/layout/page-topbar";
import { ImportExcelDialog } from "@/components/positions/import-excel-dialog";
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
  const [importOpen, setImportOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Position form fields
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [departmentId, setDepartmentId] = useState<string>(
    departments[0]?.id ?? ""
  );
  const [parentPositionId, setParentPositionId] = useState<string>("");
  const [functionalParentId, setFunctionalParentId] = useState<string>("");
  const [grade, setGrade] = useState("");
  const [workLocation, setWorkLocation] = useState("");
  const [nodeType, setNodeType] = useState<"structural" | "assistant">(
    "structural"
  );
  const [level, setLevel] = useState<string>("");
  const [sortOrder, setSortOrder] = useState<string>("0");

  // Pending initial holders when creating a new position
  const [pendingHolders, setPendingHolders] = useState<string[]>([]);

  // Inline employee editing when editing an existing position
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(
    null
  );
  const [editingEmployeeCode, setEditingEmployeeCode] = useState("");
  const [editingEmployeeName, setEditingEmployeeName] = useState("");
  const [newEmployeeCode, setNewEmployeeCode] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [formFeedback, setFormFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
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

  // Drag-and-drop reorder state (Option 1: reorder sort_order only, never changes parent)
  const positionsKey = useMemo(
    () => positions.map((p) => `${p.id}:${p.sort_order}`).join("|"),
    [positions]
  );
  const [optimisticOrder, setOptimisticOrder] = useState<{
    baseKey: string;
    ids: string[];
  } | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const orderedPositions = useMemo(() => {
    if (!optimisticOrder || optimisticOrder.baseKey !== positionsKey) {
      return positions;
    }
    const byId = new Map(positions.map((p) => [p.id, p]));
    const result: PositionWithMeta[] = [];
    for (const id of optimisticOrder.ids) {
      const item = byId.get(id);
      if (item) {
        result.push(item);
        byId.delete(id);
      }
    }
    for (const remaining of byId.values()) {
      result.push(remaining);
    }
    return result;
  }, [optimisticOrder, positions, positionsKey]);

  const canDragReorder = searchQuery.trim().length === 0 && !isPending;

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
    return orderedPositions.filter((pos) => {
      if (
        selectedDeptFilter !== "all" &&
        pos.department_id !== selectedDeptFilter
      ) {
        return false;
      }
      if (!q) return true;
      const holdersText = pos.employees
        .map((e) =>
          `${e.employee_code ?? ""} ${e.full_name}`.toLowerCase()
        )
        .join(" ");
      return (
        pos.name.toLowerCase().includes(q) ||
        (pos.code ?? "").toLowerCase().includes(q) ||
        pos.departmentName.toLowerCase().includes(q) ||
        (pos.parentPositionName ?? "").toLowerCase().includes(q) ||
        holdersText.includes(q)
      );
    });
  }, [orderedPositions, selectedDeptFilter, searchQuery]);

  function handleDropOnRow(targetId: string) {
    const sourceId = draggedId;
    setDraggedId(null);
    setDragOverId(null);

    if (!sourceId || sourceId === targetId || !canDragReorder) return;

    const currentIds = orderedPositions.map((p) => p.id);
    const fromIdx = currentIds.indexOf(sourceId);
    const toIdx = currentIds.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    const nextIds = [...currentIds];
    const [moved] = nextIds.splice(fromIdx, 1);
    nextIds.splice(toIdx, 0, moved);

    setOptimisticOrder({ baseKey: positionsKey, ids: nextIds });
    setFeedback(null);

    startTransition(async () => {
      const result = await reorderPositionsAction({ orderedIds: nextIds });
      if (result.success) {
        setFeedback({
          type: "success",
          text:
            result.message ??
            "Urutan jabatan berhasil diperbarui dan disinkronkan ke Bagan SO.",
        });
      } else {
        setOptimisticOrder(null);
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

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

  const functionalParentOptions: ComboboxOption[] = useMemo(() => {
    return positions
      .filter((p) => p.id !== editingId && p.id !== parentPositionId)
      .map((p) => ({
        value: p.id,
        label: p.name,
        sublabel: p.departmentName,
      }));
  }, [editingId, parentPositionId, positions]);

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
    setCode("");
    setDepartmentId(
      selectedDeptFilter !== "all"
        ? selectedDeptFilter
        : (departments[0]?.id ?? "")
    );
    setParentPositionId("");
    setFunctionalParentId("");
    setGrade("");
    setWorkLocation("");
    setNodeType("structural");
    setLevel("");
    setSortOrder("0");
    setPendingHolders([]);
    setEditingEmployeeId(null);
    setEditingEmployeeCode("");
    setEditingEmployeeName("");
    setNewEmployeeCode("");
    setFieldErrors({});
    setFormFeedback(null);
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

  function startEdit(pos: PositionWithMeta) {
    setEditingId(pos.id);
    setName(pos.name);
    setCode(pos.code ?? "");
    setDepartmentId(pos.department_id);
    setParentPositionId(pos.parent_position_id ?? "");
    setFunctionalParentId(pos.functional_parent_id ?? "");
    setGrade(pos.grade ?? "");
    setWorkLocation(pos.work_location ?? "");
    setNodeType(pos.node_type === "assistant" ? "assistant" : "structural");
    setLevel(pos.level !== null ? String(pos.level) : "");
    setSortOrder(String(pos.sort_order));
    setPendingHolders([]);
    setEditingEmployeeId(null);
    setEditingEmployeeCode("");
    setEditingEmployeeName("");
    setNewEmployeeCode("");
    setFieldErrors({});
    setFormFeedback(null);
    setFeedback(null);
    setFormOpen(true);
  }

  async function handleInlineCreateDepartment(deptName: string) {
    setFormFeedback(null);
    const result = await createDepartmentAction({
      name: deptName,
      description: null,
    });
    if (result.success && result.data) {
      setDepartmentId(result.data.id);
      setFormFeedback({
        type: "success",
        text: `Divisi "${result.data.name}" ditambahkan dan langsung dipilih.`,
      });
    } else if (!result.success) {
      setFormFeedback({ type: "error", text: result.error });
    }
  }

  function handleAddPendingHolder(holderName: string) {
    const clean = holderName.trim();
    if (clean.length < 2) return;
    if (
      pendingHolders.some((h) => h.toLowerCase() === clean.toLowerCase())
    ) {
      return;
    }
    setPendingHolders((prev) => [...prev, clean]);
  }

  function handleSubmitPosition(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    setFormFeedback(null);
    setFieldErrors({});

    startTransition(async () => {
      if (editingId) {
        const result = await updatePositionAction({
          id: editingId,
          code: code || null,
          name,
          departmentId,
          parentPositionId: parentPositionId || null,
          functionalParentId: functionalParentId || null,
          grade: grade || null,
          workLocation: workLocation || null,
          nodeType,
          level: level === "" ? null : Number(level),
          sortOrder: sortOrder === "" ? 0 : Number(sortOrder),
        });

        if (result.success) {
          setFeedback({
            type: "success",
            text: result.message ?? "Jabatan berhasil diperbarui.",
          });
          setFormOpen(false);
          resetForm();
        } else {
          setFormFeedback({ type: "error", text: result.error });
          if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        }
      } else {
        const result = await createPositionAction({
          code: code || null,
          name,
          departmentId,
          parentPositionId: parentPositionId || null,
          functionalParentId: functionalParentId || null,
          grade: grade || null,
          workLocation: workLocation || null,
          nodeType,
          level: level === "" ? null : Number(level),
          sortOrder: sortOrder === "" ? 0 : Number(sortOrder),
          holderNames: pendingHolders,
        });

        if (result.success) {
          setFeedback({
            type: "success",
            text: result.message ?? "Jabatan berhasil ditambahkan.",
          });
          setFormOpen(false);
          resetForm();
        } else {
          setFormFeedback({ type: "error", text: result.error });
          if (result.fieldErrors) setFieldErrors(result.fieldErrors);
        }
      }
    });
  }

  function handleAddEmployee(holderName: string) {
    if (!editingId) return;
    const clean = holderName.trim();
    if (clean.length < 2) {
      setFormFeedback({
        type: "error",
        text: "Nama pemegang jabatan minimal 2 karakter.",
      });
      return;
    }
    setFormFeedback(null);

    startTransition(async () => {
      const result = await createEmployeeAction({
        positionId: editingId,
        employeeCode: newEmployeeCode.trim() || null,
        fullName: clean,
      });
      if (result.success) {
        setNewEmployeeCode("");
        setFormFeedback({
          type: "success",
          text: result.message ?? "Pemegang jabatan ditambahkan.",
        });
      } else {
        setFormFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleSaveEmployeeRename(emp: PositionEmployeeItem) {
    const clean = editingEmployeeName.trim();
    if (clean.length < 2) {
      setFormFeedback({
        type: "error",
        text: "Nama pemegang jabatan minimal 2 karakter.",
      });
      return;
    }
    setFormFeedback(null);

    startTransition(async () => {
      const result = await updateEmployeeAction({
        id: emp.id,
        positionId: emp.position_id,
        employeeCode: editingEmployeeCode.trim() || null,
        fullName: clean,
      });
      if (result.success) {
        setEditingEmployeeId(null);
        setEditingEmployeeCode("");
        setEditingEmployeeName("");
        setFormFeedback({
          type: "success",
          text: result.message ?? "Data pemegang jabatan diperbarui.",
        });
      } else {
        setFormFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleDeleteEmployeeConfirm() {
    if (!deleteEmpTarget) return;
    setFormFeedback(null);

    startTransition(async () => {
      const result = await deleteEmployeeAction({ id: deleteEmpTarget.id });
      if (result.success) {
        setDeleteEmpTarget(null);
        setFormFeedback({
          type: "success",
          text: result.message ?? "Pemegang jabatan dihapus.",
        });
      } else {
        setDeleteEmpTarget(null);
        setFormFeedback({ type: "error", text: result.error });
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
        subtitle="Diurutkan dari jabatan tertinggi · Kelola jabatan, ID karyawan, serta import massal dari Excel."
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFeedback(null);
                setImportOpen(true);
              }}
              size="sm"
              className="h-9 px-3.5"
            >
              <FileSpreadsheet className="mr-1.5 h-4 w-4 text-primary" />
              Import Excel
            </Button>
            <Button onClick={startCreate} size="sm" className="h-9 px-4">
              <Plus className="mr-1.5 h-4 w-4" />
              Tambah Jabatan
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

        {/* Full-width Positions Table Card */}
        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-col gap-3 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-[15px] font-bold text-foreground">
                Daftar Jabatan ({filteredPositions.length})
              </h2>
              {filteredPositions.length > 1 && (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {canDragReorder
                    ? "Tarik ikon ⋮⋮ di sebelah kiri baris untuk menggeser urutan posisi."
                    : "Hapus kata pencarian untuk menggeser urutan posisi."}
                </p>
              )}
            </div>
            <div className="relative w-full sm:w-[320px]">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari jabatan, nama pemegang, atau ID karyawan..."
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
                    <TableHead className="w-10 px-3 py-3 text-center text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      <span className="sr-only">Urutan</span>
                    </TableHead>
                    <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Jabatan
                    </TableHead>
                    <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Divisi
                    </TableHead>
                    <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Atasan Langsung
                    </TableHead>
                    <TableHead className="px-5 py-3 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Pemegang
                    </TableHead>
                    <TableHead className="w-[180px] px-5 py-3 text-right text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Aksi
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="divide-y divide-slate-100">
                  {filteredPositions.map((pos) => {
                    const isSelected = formOpen && editingId === pos.id;
                    const isDragging = draggedId === pos.id;
                    const isDragOver =
                      dragOverId === pos.id &&
                      draggedId !== null &&
                      draggedId !== pos.id;
                    return (
                      <TableRow
                        key={pos.id}
                        draggable={canDragReorder}
                        onDragStart={(e) => {
                          if (!canDragReorder) {
                            e.preventDefault();
                            return;
                          }
                          setDraggedId(pos.id);
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData("text/plain", pos.id);
                        }}
                        onDragOver={(e) => {
                          if (!canDragReorder || !draggedId) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          if (dragOverId !== pos.id) setDragOverId(pos.id);
                        }}
                        onDragLeave={() => {
                          if (dragOverId === pos.id) setDragOverId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleDropOnRow(pos.id);
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverId(null);
                        }}
                        className={cn(
                          "transition-colors",
                          isSelected
                            ? "bg-brand-tint hover:bg-brand-tint"
                            : "bg-card hover:bg-background/60",
                          isDragging && "opacity-45",
                          isDragOver &&
                            "border-t-2 border-t-primary bg-brand-tint/50"
                        )}
                      >
                        <TableCell className="w-10 px-3 py-3.5 text-center align-top">
                          <span
                            title={
                              canDragReorder
                                ? "Tarik untuk mengubah urutan posisi"
                                : "Hapus pencarian untuk menggeser urutan"
                            }
                            className={cn(
                              "inline-flex h-6 w-6 items-center justify-center rounded text-slate-400",
                              canDragReorder
                                ? "cursor-grab hover:bg-secondary hover:text-foreground active:cursor-grabbing"
                                : "cursor-not-allowed opacity-40"
                            )}
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                        </TableCell>
                        <TableCell className="px-5 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-[13px] font-semibold text-foreground">
                              {pos.name}
                            </p>
                            {pos.code && (
                              <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
                                {pos.code}
                              </span>
                            )}
                            {pos.node_type === "assistant" && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                Staf / Asisten
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {[
                              pos.grade,
                              pos.work_location,
                              formatDateTimeId(pos.updated_at),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </TableCell>
                        <TableCell className="px-5 py-3.5 align-top text-[13px] text-slate-700">
                          {pos.departmentName}
                        </TableCell>
                        <TableCell className="px-5 py-3.5 align-top text-[13px] text-slate-600">
                          {pos.parentPositionName ? (
                            pos.parentPositionName
                          ) : (
                            <span className="font-medium text-brand-dark">
                              - (Root Bagan)
                            </span>
                          )}
                          {pos.functionalParentName && (
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              Koordinasi: {pos.functionalParentName}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="px-5 py-3.5 align-top">
                          {pos.employees.length === 0 ? (
                            <span className="inline-flex items-center rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold text-warning-foreground">
                              Kosong
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {pos.employees.map((emp) => (
                                <span
                                  key={emp.id}
                                  className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-text"
                                >
                                  {emp.employee_code && (
                                    <span className="rounded bg-white/80 px-1 py-0.25 font-mono text-[10px] font-semibold text-brand-dark">
                                      {emp.employee_code}
                                    </span>
                                  )}
                                  <span>{emp.full_name}</span>
                                </span>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="px-5 py-3.5 text-right align-top">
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
      </div>

      {/* Modal: Tambah / Ubah Jabatan */}
      <Dialog open={formOpen} onOpenChange={handleFormOpenChange}>
        <DialogContent className="max-h-[90vh] gap-5 overflow-y-auto p-7 sm:max-w-[580px]">
          <DialogHeader>
            <DialogTitle className="font-display text-lg font-bold text-foreground">
              {editingPosition ? "Ubah Jabatan" : "Tambah Jabatan"}
            </DialogTitle>
            <DialogDescription className="text-[13px] leading-5 text-slate-600">
              {editingPosition
                ? `Perbarui detail jabatan dan pemegang untuk ${editingPosition.name}.`
                : "Lengkapi identitas jabatan, divisi, atasan langsung, dan pemegang jabatan."}
            </DialogDescription>
          </DialogHeader>

          {formFeedback && (
            <div
              role="alert"
              className={cn(
                "flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-xs",
                formFeedback.type === "success"
                  ? "border-primary/40 bg-brand-tint text-brand-dark"
                  : "border-danger-border bg-danger-soft/50 text-danger-title"
              )}
            >
              <span>{formFeedback.text}</span>
              <button
                type="button"
                onClick={() => setFormFeedback(null)}
                aria-label="Tutup pesan"
                className="cursor-pointer rounded p-0.5 opacity-70 hover:opacity-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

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
                  setFormFeedback(null);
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
                  setFormFeedback(null);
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
                  setFormFeedback(null);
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
                  htmlFor="pos-grade"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Grade / Golongan (Opsional)
                </Label>
                <Input
                  id="pos-grade"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  placeholder="mis. Grade 5 / Band B / PC 48"
                  maxLength={60}
                  disabled={isPending}
                  className="h-[38px]"
                />
              </div>
              <div className="space-y-1.5">
                <Label
                  htmlFor="pos-location"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Lokasi Kerja (Opsional)
                </Label>
                <Input
                  id="pos-location"
                  value={workLocation}
                  onChange={(e) => setWorkLocation(e.target.value)}
                  placeholder="Head Office / Site / Hybrid"
                  maxLength={60}
                  disabled={isPending}
                  className="h-[38px]"
                />
              </div>
            </div>

            <details className="rounded-lg border border-border bg-background/60 px-3.5 py-2.5">
              <summary className="cursor-pointer text-xs font-semibold text-slate-700 select-none">
                Detail Korporat &amp; Koordinasi (Opsional)
              </summary>
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label
                      htmlFor="pos-code"
                      className="text-xs font-medium text-slate-700"
                    >
                      Kode Jabatan
                    </Label>
                    <Input
                      id="pos-code"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder="mis. MGR-OPS-01"
                      maxLength={40}
                      disabled={isPending}
                      className="h-9 bg-card font-mono text-xs uppercase"
                    />
                    {fieldErrors.code?.[0] && (
                      <p className="text-[11px] text-destructive">
                        {fieldErrors.code[0]}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1">
                    <Label
                      htmlFor="pos-node-type"
                      className="text-xs font-medium text-slate-700"
                    >
                      Tipe Posisi di Bagan
                    </Label>
                    <select
                      id="pos-node-type"
                      value={nodeType}
                      onChange={(e) =>
                        setNodeType(
                          e.target.value === "assistant"
                            ? "assistant"
                            : "structural"
                        )
                      }
                      disabled={isPending}
                      className="flex h-9 w-full rounded-md border border-input bg-card px-2.5 text-xs text-foreground outline-none focus:border-primary"
                    >
                      <option value="structural">Struktural (Standar)</option>
                      <option value="assistant">Staf Khusus / Asisten</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="pos-func-parent-combobox"
                    className="text-xs font-medium text-slate-700"
                  >
                    Atasan Koordinasi / Dotted Line (Opsional)
                  </Label>
                  <CreatableCombobox
                    id="pos-func-parent-combobox"
                    options={functionalParentOptions}
                    value={functionalParentId}
                    onChange={(val) => {
                      setFunctionalParentId(val);
                      setFieldErrors((prev) => ({
                        ...prev,
                        functionalParentId: [],
                      }));
                    }}
                    placeholder="- (Tidak ada garis koordinasi)"
                    searchPlaceholder="Cari jabatan koordinasi..."
                    emptyText="Tidak ada jabatan tersedia."
                    allowClear
                    clearLabel="- (Tidak ada garis koordinasi)"
                    allowCreate={false}
                    disabled={isPending}
                  />
                  {fieldErrors.functionalParentId?.[0] && (
                    <p className="text-[11px] text-destructive">
                      {fieldErrors.functionalParentId[0]}
                    </p>
                  )}
                </div>
              </div>
            </details>

            {/* Pending Holders (only during Create mode) */}
            {!editingPosition && (
              <div className="space-y-2 border-t border-border pt-3">
                <Label
                  htmlFor="pos-new-holder"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Nama Pemegang Jabatan (Opsional)
                </Label>
                <CreatableCombobox
                  id="pos-new-holder"
                  options={knownEmployeeNameOptions.filter(
                    (opt) =>
                      !pendingHolders.some(
                        (h) => h.toLowerCase() === opt.value.toLowerCase()
                      )
                  )}
                  value=""
                  onChange={(val) => handleAddPendingHolder(val)}
                  onCreateOption={(label) => handleAddPendingHolder(label)}
                  placeholder="Pilih atau ketik nama pemegang..."
                  searchPlaceholder="Cari atau ketik nama pemegang..."
                  emptyText="Ketik nama baru lalu pilih tambah di bawah."
                  allowCreate
                  disabled={isPending}
                />
                <p className="text-[11px] leading-4 text-muted-foreground">
                  Nama yang dipilih atau diketik akan langsung ditambahkan.
                  Kosongkan agar tampil &ldquo;Kosong&rdquo;.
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
                disabled={isPending || !name.trim() || !departmentId}
                className="h-10 px-5"
              >
                {isPending && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                {editingPosition ? "Simpan Perubahan" : "Simpan Jabatan"}
              </Button>
            </DialogFooter>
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
                              value={editingEmployeeCode}
                              onChange={(e) =>
                                setEditingEmployeeCode(e.target.value.toUpperCase())
                              }
                              placeholder="ID (mis. RCE-001)"
                              disabled={isPending}
                              className="h-7 w-[118px] shrink-0 bg-card font-mono text-xs uppercase"
                            />
                            <Input
                              value={editingEmployeeName}
                              onChange={(e) =>
                                setEditingEmployeeName(e.target.value)
                              }
                              placeholder="Nama karyawan"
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
                                setEditingEmployeeCode("");
                                setEditingEmployeeName("");
                              }}
                              aria-label="Batal ubah"
                            >
                              <X className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <>
                            <div className="flex min-w-0 items-center gap-2">
                              {emp.employee_code && (
                                <span className="shrink-0 rounded bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand-dark">
                                  {emp.employee_code}
                                </span>
                              )}
                              <span className="truncate text-[13px] font-medium text-foreground">
                                {emp.full_name}
                              </span>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                disabled={isPending}
                                onClick={() => {
                                  setEditingEmployeeId(emp.id);
                                  setEditingEmployeeCode(emp.employee_code ?? "");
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

              <div className="grid gap-2 sm:grid-cols-[140px_1fr]">
                <Input
                  value={newEmployeeCode}
                  onChange={(e) =>
                    setNewEmployeeCode(e.target.value.toUpperCase())
                  }
                  placeholder="ID Karyawan (ops.)"
                  disabled={isPending}
                  className="h-10 font-mono text-xs uppercase"
                />
                <CreatableCombobox
                  options={knownEmployeeNameOptions.filter(
                    (opt) =>
                      !editingPosition.employees.some(
                        (e) =>
                          e.full_name.toLowerCase() === opt.value.toLowerCase()
                      )
                  )}
                  value=""
                  onChange={(val) => handleAddEmployee(val)}
                  onCreateOption={(label) => handleAddEmployee(label)}
                  placeholder="Tambah pemegang jabatan..."
                  searchPlaceholder="Cari atau ketik nama pemegang baru..."
                  emptyText="Ketik nama baru lalu pilih tambah di bawah."
                  allowCreate
                  disabled={isPending}
                />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ImportExcelDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={(message) =>
          setFeedback({ type: "success", text: message })
        }
      />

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
