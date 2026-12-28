"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import {
  createJobDescriptionDraftAction,
  updateJobDescriptionDraftAction,
} from "@/actions/job-descriptions";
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
import type { JobDescriptionVersion } from "@/lib/queries/job-descriptions";

interface JdDraftDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  positionId: string;
  positionName: string;
  /** When set, edits this existing draft. When null, creates a new draft. */
  editingDraft: JobDescriptionVersion | null;
  /** Optional seed data (e.g. from current active JD) when creating a new draft. */
  seedFromVersion: JobDescriptionVersion | null;
  onSaved: (message: string, savedId?: string) => void;
}

interface DynamicListFieldProps {
  label: string;
  required?: boolean;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  disabled?: boolean;
  error?: string;
}

function DynamicListField({
  label,
  required,
  items,
  onChange,
  placeholder,
  disabled,
  error,
}: DynamicListFieldProps) {
  function updateItem(index: number, value: string) {
    const next = [...items];
    next[index] = value;
    onChange(next);
  }

  function addItem() {
    onChange([...items, ""]);
  }

  function removeItem(index: number) {
    if (items.length <= 1) {
      onChange([""]);
      return;
    }
    onChange(items.filter((_, idx) => idx !== index));
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="text-[13px] font-medium text-slate-700">
          {label} {required && <span className="text-destructive">*</span>}
        </Label>
        <Button
          type="button"
          variant="soft-brand"
          size="xs"
          disabled={disabled}
          onClick={addItem}
        >
          <Plus className="mr-1 h-3 w-3" />
          Tambah Poin
        </Button>
      </div>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <span className="w-5 shrink-0 text-right text-xs font-medium text-muted-foreground">
              {idx + 1}.
            </span>
            <Input
              value={item}
              onChange={(e) => updateItem(idx, e.target.value)}
              placeholder={placeholder}
              disabled={disabled}
              className="h-9 bg-card text-[13px]"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={disabled}
              onClick={() => removeItem(idx)}
              aria-label={`Hapus poin ${idx + 1}`}
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-destructive" />
            </Button>
          </div>
        ))}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function toEditableList(values: string[] | null | undefined): string[] {
  return values && values.length > 0 ? [...values] : [""];
}

export function JdDraftDialog({
  open,
  onOpenChange,
  positionId,
  positionName,
  editingDraft,
  seedFromVersion,
  onSaved,
}: JdDraftDialogProps) {
  const source = editingDraft ?? seedFromVersion;

  const [documentCode, setDocumentCode] = useState(source?.document_code ?? "");
  const [effectiveDate, setEffectiveDate] = useState(
    source?.effective_date ?? ""
  );
  const [jobPurpose, setJobPurpose] = useState(source?.job_purpose ?? "");
  const [responsibilities, setResponsibilities] = useState<string[]>(() =>
    toEditableList(source?.responsibilities)
  );
  const [authorities, setAuthorities] = useState<string[]>(() =>
    toEditableList(source?.authorities)
  );
  const [qualifications, setQualifications] = useState<string[]>(() =>
    toEditableList(source?.qualifications)
  );
  const [internalRelations, setInternalRelations] = useState<string[]>(() =>
    toEditableList(source?.work_relationships?.internal)
  );
  const [externalRelations, setExternalRelations] = useState<string[]>(() =>
    toEditableList(source?.work_relationships?.external)
  );
  const [kpis, setKpis] = useState<string[]>(() =>
    toEditableList(source?.performance_indicators)
  );

  const [errorText, setErrorText] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorText(null);
    setFieldErrors({});

    const payload = {
      jobPurpose,
      responsibilities,
      authorities,
      qualifications,
      workRelationships: {
        internal: internalRelations,
        external: externalRelations,
      },
      performanceIndicators: kpis,
      documentCode: documentCode || null,
      effectiveDate: effectiveDate || null,
    };

    startTransition(async () => {
      const result = editingDraft
        ? await updateJobDescriptionDraftAction({
            id: editingDraft.id,
            ...payload,
          })
        : await createJobDescriptionDraftAction({
            positionId,
            ...payload,
          });

      if (result.success) {
        onSaved(
          result.message ?? "Draft Job Description berhasil disimpan.",
          result.data?.id
        );
        onOpenChange(false);
      } else {
        setErrorText(result.error);
        if (result.fieldErrors) setFieldErrors(result.fieldErrors);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden p-0 sm:max-w-[740px]">
        <div className="border-b border-border px-6 py-4">
          <DialogHeader className="text-left">
            <DialogTitle className="font-display text-[17px] font-bold text-foreground">
              {editingDraft
                ? `Sunting Draft JD v${editingDraft.version_number} — ${positionName}`
                : `Buat Draft JD Baru — ${positionName}`}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              {editingDraft
                ? "Perubahan tersimpan sebagai draft. Publikasikan pada tab Riwayat Versi untuk mengaktifkan."
                : seedFromVersion
                  ? `Konten diawali dari salinan versi v${seedFromVersion.version_number}. Simpan sebagai draft sebelum dipublikasikan.`
                  : "Lengkapi 6 bagian standar Job Description. Draft dapat disunting ulang sebelum dipublikasikan."}
            </DialogDescription>
          </DialogHeader>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {errorText && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-destructive">
                {errorText}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label
                  htmlFor="jd-doc-code"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Kode Dokumen (Opsional)
                </Label>
                <Input
                  id="jd-doc-code"
                  value={documentCode}
                  onChange={(e) => setDocumentCode(e.target.value)}
                  placeholder="mis. JD-OPS-001"
                  maxLength={60}
                  disabled={isPending}
                  className="h-9"
                />
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="jd-effective-date"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Tanggal Berlaku (Opsional)
                </Label>
                <Input
                  id="jd-effective-date"
                  type="date"
                  value={effectiveDate}
                  onChange={(e) => setEffectiveDate(e.target.value)}
                  disabled={isPending}
                  className="h-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="jd-purpose"
                className="text-[13px] font-medium text-slate-700"
              >
                1. Tujuan Jabatan <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="jd-purpose"
                value={jobPurpose}
                onChange={(e) => setJobPurpose(e.target.value)}
                placeholder="Ringkas peran strategis dan tujuan utama jabatan ini di perusahaan..."
                rows={3}
                disabled={isPending}
              />
              {fieldErrors.jobPurpose?.[0] && (
                <p className="text-xs text-destructive">
                  {fieldErrors.jobPurpose[0]}
                </p>
              )}
            </div>

            <DynamicListField
              label="2. Tugas & Tanggung Jawab Utama"
              required
              items={responsibilities}
              onChange={setResponsibilities}
              placeholder="Tuliskan tugas atau tanggung jawab utama..."
              disabled={isPending}
              error={fieldErrors.responsibilities?.[0]}
            />

            <DynamicListField
              label="3. Wewenang"
              required
              items={authorities}
              onChange={setAuthorities}
              placeholder="Tuliskan wewenang pengambilan keputusan atau persetujuan..."
              disabled={isPending}
              error={fieldErrors.authorities?.[0]}
            />

            <DynamicListField
              label="4. Kualifikasi Jabatan"
              required
              items={qualifications}
              onChange={setQualifications}
              placeholder="Pendidikan, pengalaman kerja, sertifikasi, atau kompetensi..."
              disabled={isPending}
              error={fieldErrors.qualifications?.[0]}
            />

            <div className="grid gap-5 sm:grid-cols-2">
              <DynamicListField
                label="5a. Hubungan Kerja Internal"
                items={internalRelations}
                onChange={setInternalRelations}
                placeholder="mis. Divisi Keuangan & Direksi"
                disabled={isPending}
              />
              <DynamicListField
                label="5b. Hubungan Kerja Eksternal"
                items={externalRelations}
                onChange={setExternalRelations}
                placeholder="mis. Vendor, Regulator, Mitra"
                disabled={isPending}
              />
            </div>

            <DynamicListField
              label="6. Indikator Kinerja / KPI (Opsional)"
              items={kpis}
              onChange={setKpis}
              placeholder="mis. Pencapaian SLA operasional >= 98%"
              disabled={isPending}
            />
          </div>

          <DialogFooter className="border-t border-border bg-background px-6 py-3.5">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {editingDraft ? "Simpan Perubahan Draft" : "Simpan sebagai Draft"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
