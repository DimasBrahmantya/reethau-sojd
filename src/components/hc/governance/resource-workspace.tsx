"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils/cn";
import { formatDateId } from "@/lib/utils/format";
import type { ActionResult } from "@/types/action";
import {
  TONE_GRAY,
  type GovernanceColumn,
  type GovernanceField,
  type GovernanceFilter,
  type GovernanceRow,
  type GovernanceStat,
} from "./types";

interface ResourceWorkspaceProps {
  title: string;
  subtitle: string;
  entityLabel: string;
  rows: GovernanceRow[];
  columns: GovernanceColumn[];
  fields: GovernanceField[];
  filters?: GovernanceFilter[];
  stats?: GovernanceStat[];
  canWrite: boolean;
  canEditRow?: (row: GovernanceRow) => boolean;
  canDeleteRow?: (row: GovernanceRow) => boolean;
  toolbar?: ReactNode;
  topbarActions?: ReactNode;
  emptyText?: string;
  /** When set, enables CSV (Excel-compatible) export of filtered & sorted rows. */
  exportFileName?: string;
  /** Renders a compact section header instead of the page topbar (for detail pages). */
  embedded?: boolean;
  rowActions?: (row: GovernanceRow) => ReactNode;
  onSave: (
    values: Record<string, unknown>,
    id: string | null
  ) => Promise<ActionResult>;
  onDelete?: (id: string) => Promise<ActionResult>;
}

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

const STAT_TONE_CLASSES: Record<NonNullable<GovernanceStat["tone"]>, string> = {
  default: "text-foreground",
  green: "text-emerald-700",
  amber: "text-amber-700",
  red: "text-red-700",
  blue: "text-sky-700",
};

const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

function emptyValues(fields: GovernanceField[]): Record<string, string> {
  return Object.fromEntries(
    fields.map((f) => [f.name, f.defaultValue == null ? "" : String(f.defaultValue)])
  );
}

function rowValues(
  fields: GovernanceField[],
  row: GovernanceRow
): Record<string, string> {
  return Object.fromEntries(
    fields.map((f) => {
      const v = row[f.name];
      if (f.type === "multiselect") {
        return [f.name, Array.isArray(v) ? v.join(",") : ""];
      }
      return [f.name, v == null ? "" : String(v)];
    })
  );
}

function formatPlainCell(column: GovernanceColumn, row: GovernanceRow): string {
  const value = row[column.key];
  if (value == null || value === "") return "";

  switch (column.kind) {
    case "badge":
      return column.tones?.[String(value)]?.label ?? String(value);
    case "date":
      return formatDateId(String(value));
    case "percent":
      return `${Number(value).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
    case "number":
      return Number(value).toLocaleString("id-ID", { maximumFractionDigits: 2 });
    default:
      return String(value);
  }
}

function renderCell(column: GovernanceColumn, row: GovernanceRow): ReactNode {
  const value = row[column.key];
  if (value == null || value === "") return <span className="text-muted-foreground">-</span>;

  switch (column.kind) {
    case "badge": {
      const tone = column.tones?.[String(value)];
      return (
        <span
          className={cn(
            "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
            tone?.className ?? TONE_GRAY
          )}
        >
          {tone?.label ?? String(value)}
        </span>
      );
    }
    case "date":
      return formatDateId(String(value));
    case "percent":
      return `${Number(value).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
    case "number":
      return Number(value).toLocaleString("id-ID", { maximumFractionDigits: 2 });
    default:
      return String(value);
  }
}

function csvEscape(value: string): string {
  if (/[";\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function exportRowsToCsv(
  fileName: string,
  columns: GovernanceColumn[],
  items: GovernanceRow[]
) {
  const headerLine = columns.map((c) => csvEscape(c.label)).join(";");
  const dataLines = items.map((row) =>
    columns.map((c) => csvEscape(formatPlainCell(c, row))).join(";")
  );
  const blob = new Blob([`\uFEFF${[headerLine, ...dataLines].join("\r\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${fileName}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function formatDetailFieldValue(field: GovernanceField, row: GovernanceRow): string {
  const raw = row[field.name];
  if (field.type === "multiselect") {
    const ids = Array.isArray(raw) ? raw : [];
    if (ids.length === 0) return "-";
    if (field.options) {
      const map = new Map(field.options.map((o) => [o.value, o.label]));
      return ids.map((id) => map.get(id) ?? id).join(", ");
    }
    return ids.join(", ");
  }
  if (raw == null || raw === "") return "-";
  if (field.type === "select" && field.options) {
    const matched = field.options.find((o) => o.value === String(raw));
    if (matched) return matched.label;
  }
  if (field.type === "date") {
    return formatDateId(String(raw));
  }
  if (field.type === "number") {
    return Number(raw).toLocaleString("id-ID", { maximumFractionDigits: 2 });
  }
  return String(raw);
}

export function HcResourceWorkspace({
  title,
  subtitle,
  entityLabel,
  rows,
  columns,
  fields,
  filters = [],
  stats,
  canWrite,
  canEditRow,
  canDeleteRow,
  toolbar,
  topbarActions,
  emptyText,
  exportFileName,
  embedded = false,
  rowActions,
  onSave,
  onDelete,
}: ResourceWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(10);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [viewingRow, setViewingRow] = useState<GovernanceRow | null>(null);
  const [values, setValues] = useState<Record<string, string>>(() =>
    emptyValues(fields)
  );
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = rows.filter((row) => {
      for (const filter of filters) {
        const selected = filterValues[filter.key];
        if (selected && String(row[filter.key] ?? "") !== selected) return false;
      }
      if (!q) return true;
      return columns.some((c) =>
        String(row[c.key] ?? "").toLowerCase().includes(q)
      );
    });

    if (!sortKey) return matched;

    const col = columns.find((c) => c.key === sortKey);
    const dir = sortDir === "asc" ? 1 : -1;
    return [...matched].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      if (col?.kind === "number" || col?.kind === "percent") {
        return (Number(av) - Number(bv)) * dir;
      }
      return String(av).localeCompare(String(bv), "id") * dir;
    });
  }, [rows, columns, filters, filterValues, query, sortKey, sortDir]);

  const totalItems = filteredAndSorted.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const paginatedRows = useMemo(
    () => filteredAndSorted.slice(pageStart, pageStart + pageSize),
    [filteredAndSorted, pageStart, pageSize]
  );

  function toggleSort(key: string) {
    if (sortKey !== key) {
      setSortKey(key);
      setSortDir("asc");
    } else if (sortDir === "asc") {
      setSortDir("desc");
    } else {
      setSortKey(null);
    }
    setPage(1);
  }

  function openCreate() {
    setEditingId(null);
    setValues(emptyValues(fields));
    setError(null);
    setDialogOpen(true);
  }

  function openEdit(row: GovernanceRow) {
    setEditingId(row.id);
    setValues(rowValues(fields, row));
    setError(null);
    setDialogOpen(true);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = (values[field.name] ?? "").trim();
      if (field.type === "multiselect") {
        payload[field.name] = raw ? raw.split(",").filter(Boolean) : [];
      } else if (raw === "") {
        payload[field.name] = null;
      } else if (field.type === "number") {
        payload[field.name] = Number(raw);
      } else {
        payload[field.name] = raw;
      }
    }

    startTransition(async () => {
      const result = await onSave(payload, editingId);
      if (!result.success) {
        setError(result.error);
        return;
      }
      setDialogOpen(false);
      setFeedback(result.message ?? `${entityLabel} berhasil disimpan.`);
      router.refresh();
    });
  }

  function handleDelete(row: GovernanceRow) {
    if (!onDelete) return;
    if (
      !window.confirm(
        `Hapus ${entityLabel.toLowerCase()} ini? Tindakan tidak dapat dibatalkan.`
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await onDelete(row.id);
      setFeedback(
        result.success
          ? (result.message ?? `${entityLabel} berhasil dihapus.`)
          : result.error
      );
      if (result.success) router.refresh();
    });
  }

  const fieldNames = useMemo(() => new Set(fields.map((f) => f.name)), [fields]);
  const extraDetailColumns = useMemo(
    () => columns.filter((c) => !fieldNames.has(c.key)),
    [columns, fieldNames]
  );

  return (
    <div className="flex flex-1 flex-col">
      {(() => {
        const actions = (
          <div className="flex flex-wrap items-center gap-2">
            {topbarActions}
            {exportFileName && (
              <Button
                size="sm"
                variant="outline"
                disabled={filteredAndSorted.length === 0}
                onClick={() =>
                  exportRowsToCsv(exportFileName, columns, filteredAndSorted)
                }
              >
                <Download className="h-4 w-4" />
                Export CSV
              </Button>
            )}
            {canWrite && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Tambah {entityLabel}
              </Button>
            )}
          </div>
        );
        return embedded ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-foreground">
                {title}
              </h2>
              <p className="text-xs text-muted-foreground">{subtitle}</p>
            </div>
            {actions}
          </div>
        ) : (
          <PageTopbar title={title} subtitle={subtitle} actions={actions} />
        );
      })()}

      <div
        className={cn(
          "flex flex-1 flex-col gap-4",
          embedded ? "pt-4" : "p-6 xl:px-8"
        )}
      >
        {stats && stats.length > 0 && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-border bg-card px-4 py-3"
              >
                <p className="text-xs font-medium text-muted-foreground">
                  {stat.label}
                </p>
                <p
                  className={cn(
                    "mt-1 font-display text-xl font-bold",
                    STAT_TONE_CLASSES[stat.tone ?? "default"]
                  )}
                >
                  {stat.value}
                </p>
                {stat.hint && (
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {stat.hint}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Cari..."
              aria-label="Cari data"
              className="pl-8"
            />
          </div>
          {filters.map((filter) => (
            <select
              key={filter.key}
              aria-label={filter.label}
              value={filterValues[filter.key] ?? ""}
              onChange={(e) => {
                setFilterValues((prev) => ({
                  ...prev,
                  [filter.key]: e.target.value,
                }));
                setPage(1);
              }}
              className="h-9 rounded-md border border-input bg-background px-3 text-xs font-medium text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <option value="">{filter.label}: Semua</option>
              {filter.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ))}
        </div>

        {feedback && (
          <div
            role="status"
            className="rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground"
          >
            {feedback}
          </div>
        )}

        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((c) => {
                  const isSorted = sortKey === c.key;
                  return (
                    <TableHead key={c.key} className={c.className}>
                      <button
                        type="button"
                        onClick={() => toggleSort(c.key)}
                        className="inline-flex items-center gap-1 font-medium text-inherit hover:text-foreground"
                      >
                        <span>{c.label}</span>
                        {isSorted ? (
                          sortDir === "asc" ? (
                            <ArrowUp className="h-3.5 w-3.5 text-primary" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-primary" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3 w-3 opacity-40" />
                        )}
                      </button>
                    </TableHead>
                  );
                })}
                <TableHead className="w-28 text-right">Aksi</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedRows.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    {emptyText ?? `Belum ada data ${entityLabel.toLowerCase()}.`}
                  </TableCell>
                </TableRow>
              )}
              {paginatedRows.map((row) => {
                const allowEdit = canWrite && (canEditRow ? canEditRow(row) : true);
                const allowDelete =
                  canWrite &&
                  Boolean(onDelete) &&
                  (canDeleteRow ? canDeleteRow(row) : true);
                return (
                  <TableRow key={row.id}>
                    {columns.map((c) => (
                      <TableCell key={c.key} className={c.className}>
                        {renderCell(c, row)}
                      </TableCell>
                    ))}
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {rowActions?.(row)}
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Lihat detail ${entityLabel}`}
                          title="Lihat detail"
                          onClick={() => setViewingRow(row)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {allowEdit && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Ubah ${entityLabel}`}
                            title="Ubah"
                            onClick={() => openEdit(row)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {allowDelete && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Hapus ${entityLabel}`}
                            title="Hapus"
                            disabled={isPending}
                            onClick={() => handleDelete(row)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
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

        {totalItems > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <div className="flex items-center gap-2">
              <span>
                Menampilkan{" "}
                <strong className="text-foreground">{pageStart + 1}</strong>–
                <strong className="text-foreground">
                  {Math.min(pageStart + pageSize, totalItems)}
                </strong>{" "}
                dari <strong className="text-foreground">{totalItems}</strong>{" "}
                data
              </span>
              <select
                aria-label="Jumlah baris per halaman"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <option key={size} value={size}>
                    {size} / halaman
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Sebelumnya
              </Button>
              <span className="px-2 font-medium text-foreground">
                {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Berikutnya
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Ubah" : "Tambah"} {entityLabel}
            </DialogTitle>
            <DialogDescription>Kolom bertanda * wajib diisi.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map((field) => {
                const id = `gov-${field.name}`;
                const common = {
                  id,
                  required: field.required,
                  value: values[field.name] ?? "",
                };
                const set = (v: string) =>
                  setValues((prev) => ({ ...prev, [field.name]: v }));

                return (
                  <div
                    key={field.name}
                    className={cn("space-y-1.5", field.wide && "sm:col-span-2")}
                  >
                    <Label htmlFor={id}>
                      {field.label}
                      {field.required && " *"}
                    </Label>
                    {field.type === "textarea" ? (
                      <Textarea
                        {...common}
                        rows={3}
                        placeholder={field.placeholder}
                        onChange={(e) => set(e.target.value)}
                      />
                    ) : field.type === "multiselect" ? (
                      <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-md border border-input bg-background p-2.5">
                        {(field.options ?? []).length === 0 ? (
                          <p className="text-xs text-muted-foreground">Tidak ada pilihan.</p>
                        ) : (
                          (field.options ?? []).map((o) => {
                            const selected = (values[field.name] ?? "")
                              .split(",")
                              .filter(Boolean);
                            const checked = selected.includes(o.value);
                            return (
                              <label
                                key={o.value}
                                className="flex cursor-pointer items-center gap-2 text-xs text-foreground"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    const next = checked
                                      ? selected.filter((id) => id !== o.value)
                                      : [...selected, o.value];
                                    set(next.join(","));
                                  }}
                                  className="h-3.5 w-3.5 rounded border-input accent-primary"
                                />
                                <span>{o.label}</span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    ) : field.type === "select" ? (
                      <select
                        {...common}
                        className={SELECT_CLASS}
                        onChange={(e) => set(e.target.value)}
                      >
                        <option value="">{field.required ? "Pilih..." : "-"}</option>
                        {field.options?.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Input
                        {...common}
                        type={
                          field.type === "number"
                            ? "number"
                            : field.type === "text"
                              ? "text"
                              : field.type
                        }
                        step={
                          field.type === "number" ? (field.step ?? "any") : undefined
                        }
                        placeholder={field.placeholder}
                        onChange={(e) => set(e.target.value)}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Read-Only Detail Dialog */}
      <Dialog
        open={Boolean(viewingRow)}
        onOpenChange={(open) => {
          if (!open) setViewingRow(null);
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detail {entityLabel}</DialogTitle>
            <DialogDescription>
              Ringkasan lengkap data {entityLabel.toLowerCase()}.
            </DialogDescription>
          </DialogHeader>
          {viewingRow && (
            <div className="space-y-4">
              {extraDetailColumns.length > 0 && (
                <div className="flex flex-wrap gap-3 rounded-lg border border-border bg-secondary/40 p-3">
                  {extraDetailColumns.map((col) => (
                    <div key={col.key} className="min-w-[120px] space-y-0.5">
                      <p className="text-[11px] font-medium text-muted-foreground">
                        {col.label}
                      </p>
                      <div className="text-sm font-medium text-foreground">
                        {renderCell(col, viewingRow)}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <dl className="grid gap-3 sm:grid-cols-2">
                {fields.map((field) => (
                  <div
                    key={field.name}
                    className={cn(
                      "rounded-md border border-border/70 bg-background px-3 py-2",
                      field.wide && "sm:col-span-2"
                    )}
                  >
                    <dt className="text-[11px] font-medium text-muted-foreground">
                      {field.label}
                    </dt>
                    <dd className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                      {formatDetailFieldValue(field, viewingRow)}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <DialogFooter>
            {viewingRow &&
              canWrite &&
              (canEditRow ? canEditRow(viewingRow) : true) && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const row = viewingRow;
                    setViewingRow(null);
                    openEdit(row);
                  }}
                >
                  <Pencil className="h-4 w-4" />
                  Ubah
                </Button>
              )}
            <Button type="button" onClick={() => setViewingRow(null)}>
              Tutup
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
