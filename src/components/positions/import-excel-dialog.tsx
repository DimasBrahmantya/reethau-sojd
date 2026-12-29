"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Upload,
} from "lucide-react";
import {
  importPositionsExcelAction,
  type ImportedPositionRow,
} from "@/actions/positions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";

interface ImportExcelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: (message: string) => void;
}

interface ParsedExcelPayload {
  importLogId?: string | null;
  headers: string[];
  rows: Record<string, string>[];
  totalRows: number;
  suggestedMapping: ColumnMapping;
}

interface ColumnMapping {
  employeeCode: string;
  fullName: string;
  positionName: string;
  positionCode: string;
  departmentName: string;
  unitType: string;
  grade: string;
  parentPositionName: string;
  workLocation: string;
}

const EMPTY_MAPPING: ColumnMapping = {
  employeeCode: "",
  fullName: "",
  positionName: "",
  positionCode: "",
  departmentName: "",
  unitType: "",
  grade: "",
  parentPositionName: "",
  workLocation: "",
};

const MAPPING_FIELDS: Array<{
  key: keyof ColumnMapping;
  label: string;
  required?: boolean;
  hint: string;
}> = [
  {
    key: "positionName",
    label: "Nama Jabatan",
    required: true,
    hint: "Wajib dipetakan agar data masuk ke jabatan yang sesuai",
  },
  {
    key: "fullName",
    label: "Nama Karyawan / Pemegang",
    hint: "Kosongkan jika baris hanya berisi daftar jabatan",
  },
  {
    key: "employeeCode",
    label: "ID Karyawan / NIK",
    hint: "Dipakai untuk pencarian & mencegah duplikasi nama sama",
  },
  {
    key: "departmentName",
    label: "Direktorat / Divisi / Departemen",
    hint: "Unit baru akan dibuat otomatis jika belum terdaftar",
  },
  {
    key: "unitType",
    label: "Tipe Unit (Opsional)",
    hint: "Direktorat / Divisi / Departemen",
  },
  {
    key: "grade",
    label: "Grade (Opsional)",
    hint: "mis. Grade 5, Grade 4, Grade 3",
  },
  {
    key: "parentPositionName",
    label: "Atasan Langsung (Opsional)",
    hint: "Nama jabatan atasan untuk menyusun hierarki SO",
  },
  {
    key: "positionCode",
    label: "Kode Jabatan (Opsional)",
    hint: "mis. HC-01, DIR-01",
  },
  {
    key: "workLocation",
    label: "Lokasi Kerja (Opsional)",
    hint: "mis. Head Office Jakarta",
  },
];

export function ImportExcelDialog({
  open,
  onOpenChange,
  onImported,
}: ImportExcelDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [parsed, setParsed] = useState<ParsedExcelPayload | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>(EMPTY_MAPPING);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function resetState() {
    setFileName("");
    setParsed(null);
    setMapping(EMPTY_MAPPING);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleClose(nextOpen: boolean) {
    if (!nextOpen && (isPending || parsing)) return;
    onOpenChange(nextOpen);
    if (!nextOpen) resetState();
  }

  async function handleFileSelect(file: File | null) {
    if (!file) return;
    setError(null);
    setParsing(true);
    setFileName(file.name);

    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/positions/parse-excel", {
        method: "POST",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Gagal membaca file Excel.");
        setParsed(null);
        return;
      }
      setParsed(json as ParsedExcelPayload);
      setMapping(json.suggestedMapping ?? EMPTY_MAPPING);
    } catch {
      setError("Terjadi kesalahan saat membaca file Excel.");
      setParsed(null);
    } finally {
      setParsing(false);
    }
  }

  const extraColumnHeaders = useMemo(() => {
    if (!parsed) return [];
    const mappedSet = new Set(Object.values(mapping).filter(Boolean));
    return parsed.headers.filter((h) => !mappedSet.has(h));
  }, [parsed, mapping]);

  const buildMappedRow = (row: Record<string, string>): ImportedPositionRow => {
    const customFields: Record<string, string> = {};
    for (const h of extraColumnHeaders) {
      const val = (row[h] ?? "").trim();
      if (val.length > 0) customFields[h] = val;
    }
    return {
      employeeCode: mapping.employeeCode ? row[mapping.employeeCode] : null,
      fullName: mapping.fullName ? row[mapping.fullName] : null,
      positionName: row[mapping.positionName] ?? "",
      positionCode: mapping.positionCode ? row[mapping.positionCode] : null,
      departmentName: mapping.departmentName
        ? row[mapping.departmentName]
        : null,
      unitType: mapping.unitType ? row[mapping.unitType] : null,
      grade: mapping.grade ? row[mapping.grade] : null,
      parentPositionName: mapping.parentPositionName
        ? row[mapping.parentPositionName]
        : null,
      workLocation: mapping.workLocation ? row[mapping.workLocation] : null,
      customFields: Object.keys(customFields).length > 0 ? customFields : null,
    };
  };

  const previewRows = useMemo<ImportedPositionRow[]>(() => {
    if (!parsed || !mapping.positionName) return [];
    return parsed.rows.slice(0, 5).map(buildMappedRow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, mapping, extraColumnHeaders]);

  function handleConfirmImport() {
    if (!parsed) return;
    if (!mapping.positionName) {
      setError("Pilih kolom untuk Nama Jabatan terlebih dahulu.");
      return;
    }

    setError(null);
    const mappedRows: ImportedPositionRow[] = parsed.rows.map(buildMappedRow);

    startTransition(async () => {
      const res = await importPositionsExcelAction(mappedRows, {
        importLogId: parsed.importLogId ?? null,
        mapping: mapping as unknown as Record<string, string>,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      onOpenChange(false);
      resetState();
      onImported(res.message ?? "Data Excel berhasil diimpor.");
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[740px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-lg">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Import Excel — Jabatan &amp; Pemegang
          </DialogTitle>
          <DialogDescription className="text-[13px]">
            Unggah file Excel (<code className="font-mono">.xlsx</code>) atau{" "}
            <code className="font-mono">.csv</code> dengan struktur kolom apa
            pun. Sistem otomatis mendeteksi kolom dan Anda dapat menyesuaikan
            pemetannya sebelum data diimpor.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-danger-border bg-danger-soft/60 px-3.5 py-2.5 text-xs font-medium text-danger-title"
            >
              {error}
            </div>
          )}

          {/* Step 1: Upload + Template Download */}
          <div className="flex flex-col gap-3 rounded-xl border border-dashed border-input bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-foreground">
                {fileName ? `File terpilih: ${fileName}` : "Pilih file Excel (.xlsx) atau CSV (.csv)"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {parsed
                  ? `${parsed.totalRows} baris data ditemukan · ${parsed.headers.length} kolom terdeteksi`
                  : "Nama kolom bebas — bisa disesuaikan pada langkah pemetaan di bawah."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                asChild
                className="h-8 text-xs"
              >
                <a href="/api/positions/import-template" download>
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                  Template Excel
                </a>
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv"
                className="hidden"
                onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
              />
              <Button
                type="button"
                size="sm"
                disabled={parsing || isPending}
                onClick={() => fileInputRef.current?.click()}
                className="h-8 text-xs"
              >
                {parsing ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="mr-1.5 h-3.5 w-3.5" />
                )}
                {parsed ? "Ganti File" : "Pilih File Excel"}
              </Button>
            </div>
          </div>

          {/* Step 2: Flexible Column Mapping */}
          {parsed && (
            <>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold tracking-wide text-brand-dark uppercase">
                    Pemetaan Kolom Excel ke Aplikasi
                  </p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-primary">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Auto-deteksi aktif
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {MAPPING_FIELDS.map((field) => (
                    <div key={field.key} className="space-y-1">
                      <Label
                        htmlFor={`map-${field.key}`}
                        className="text-[11.5px] font-semibold text-slate-700"
                      >
                        {field.label}
                        {field.required && (
                          <span className="ml-0.5 text-destructive">*</span>
                        )}
                      </Label>
                      <select
                        id={`map-${field.key}`}
                        value={mapping[field.key]}
                        onChange={(e) =>
                          setMapping((prev) => ({
                            ...prev,
                            [field.key]: e.target.value,
                          }))
                        }
                        disabled={isPending}
                        className="flex h-8 w-full rounded-md border border-input bg-card px-2.5 text-xs focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <option value="">— Lewati / Tidak Dipetakan —</option>
                        {parsed.headers.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                      <p className="text-[10px] text-muted-foreground">
                        {field.hint}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {extraColumnHeaders.length > 0 && (
                <div className="rounded-lg border border-brand-secondary/40 bg-brand-tint px-3.5 py-2.5 text-xs text-brand-dark">
                  <span className="font-semibold">
                    {extraColumnHeaders.length} kolom tambahan terdeteksi:
                  </span>{" "}
                  {extraColumnHeaders.join(", ")}. Semua kolom ini otomatis
                  disimpan ke profil karyawan &amp; tampil di halaman{" "}
                  <span className="font-semibold">Data Karyawan</span>, serta
                  file Excel asli diarsipkan untuk diunduh developer/admin.
                </div>
              )}

              {/* Live Preview (first 5 rows) */}
              {previewRows.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold tracking-wide text-slate-700 uppercase">
                    Pratinjau 5 Baris Pertama
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-left text-[11px]">
                      <thead className="bg-background text-muted-foreground">
                        <tr className="border-b border-border">
                          <th className="px-2.5 py-2 font-semibold">ID Karyawan</th>
                          <th className="px-2.5 py-2 font-semibold">Nama Karyawan</th>
                          <th className="px-2.5 py-2 font-semibold">Jabatan</th>
                          <th className="px-2.5 py-2 font-semibold">Unit</th>
                          <th className="px-2.5 py-2 font-semibold">Grade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-card">
                        {previewRows.map((row, idx) => (
                          <tr key={idx}>
                            <td className="px-2.5 py-1.5 font-mono text-slate-600">
                              {row.employeeCode || "-"}
                            </td>
                            <td className="px-2.5 py-1.5 font-medium text-foreground">
                              {row.fullName || "-"}
                            </td>
                            <td className="px-2.5 py-1.5 text-foreground">
                              {row.positionName || "-"}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-600">
                              {row.departmentName || "(Default)"}
                            </td>
                            <td className="px-2.5 py-1.5 text-slate-600">
                              {row.grade || "-"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleClose(false)}
            disabled={isPending || parsing}
          >
            Batal
          </Button>
          <Button
            type="button"
            disabled={!parsed || !mapping.positionName || isPending || parsing}
            onClick={handleConfirmImport}
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Import {parsed ? `${parsed.totalRows} Baris` : "Data"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
