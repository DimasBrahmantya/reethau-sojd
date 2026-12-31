"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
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
} from "./types";

interface ResourceWorkspaceProps {
  title: string;
  subtitle: string;
  entityLabel: string;
  rows: GovernanceRow[];
  columns: GovernanceColumn[];
  fields: GovernanceField[];
  filters?: GovernanceFilter[];
  canWrite: boolean;
  toolbar?: ReactNode;
  topbarActions?: ReactNode;
  emptyText?: string;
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
      return [f.name, v == null ? "" : String(v)];
    })
  );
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

export function HcResourceWorkspace({
  title,
  subtitle,
  entityLabel,
  rows,
  columns,
  fields,
  filters = [],
  canWrite,
  toolbar,
  topbarActions,
  emptyText,
  embedded = false,
  rowActions,
  onSave,
  onDelete,
}: ResourceWorkspaceProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>(() =>
    emptyValues(fields)
  );
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((row) => {
      for (const filter of filters) {
        const selected = filterValues[filter.key];
        if (selected && String(row[filter.key] ?? "") !== selected) return false;
      }
      if (!q) return true;
      return columns.some((c) =>
        String(row[c.key] ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, columns, filters, filterValues, query]);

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
      if (raw === "") {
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
    if (!window.confirm(`Hapus ${entityLabel.toLowerCase()} ini? Tindakan tidak dapat dibatalkan.`)) {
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

  return (
    <div className="flex flex-1 flex-col">
      {(() => {
        const actions = (
          <div className="flex items-center gap-2">
            {topbarActions}
            {canWrite && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-4 w-4" />
                Tambah {entityLabel}
              </Button>
            )}
          </div>
        );
        return embedded ? (
          <div className="flex items-center justify-between gap-3">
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
        <div className="flex flex-wrap items-center gap-2">
          {toolbar}
          <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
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
              onChange={(e) =>
                setFilterValues((prev) => ({ ...prev, [filter.key]: e.target.value }))
              }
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
                {columns.map((c) => (
                  <TableHead key={c.key} className={c.className}>
                    {c.label}
                  </TableHead>
                ))}
                {(canWrite || rowActions) && (
                  <TableHead className="w-24 text-right">Aksi</TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + (canWrite || rowActions ? 1 : 0)}
                    className="py-10 text-center text-sm text-muted-foreground"
                  >
                    {emptyText ?? `Belum ada data ${entityLabel.toLowerCase()}.`}
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((row) => (
                <TableRow key={row.id}>
                  {columns.map((c) => (
                    <TableCell key={c.key} className={c.className}>
                      {renderCell(c, row)}
                    </TableCell>
                  ))}
                  {(canWrite || rowActions) && (
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {rowActions?.(row)}
                        {canWrite && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Ubah ${entityLabel}`}
                          onClick={() => openEdit(row)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        )}
                        {canWrite && onDelete && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Hapus ${entityLabel}`}
                            disabled={isPending}
                            onClick={() => handleDelete(row)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingId ? "Ubah" : "Tambah"} {entityLabel}
            </DialogTitle>
            <DialogDescription>
              Kolom bertanda * wajib diisi.
            </DialogDescription>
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
                        step={field.type === "number" ? (field.step ?? "any") : undefined}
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
    </div>
  );
}
