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
import {
  normalizeCompetencies,
  normalizePerformanceIndicators,
  type PerformanceIndicatorItem,
} from "@/types/database";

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
  const [nextReviewDate, setNextReviewDate] = useState(
    source?.next_review_date ?? ""
  );
  const [changeSummary, setChangeSummary] = useState(
    editingDraft?.change_summary ?? ""
  );
  const [jobPurpose, setJobPurpose] = useState(source?.job_purpose ?? "");
  const [responsibilities, setResponsibilities] = useState<string[]>(() =>
    toEditableList(source?.responsibilities)
  );
  const [authorities, setAuthorities] = useState<string[]>(() =>
    toEditableList(source?.authorities)
  );
  const [jobDimensions, setJobDimensions] = useState<string[]>(() =>
    toEditableList(source?.job_dimensions)
  );
  const [qualifications, setQualifications] = useState<string[]>(() =>
    toEditableList(source?.qualifications)
  );
  const initialComp = normalizeCompetencies(source?.competencies);
  const [coreCompetencies, setCoreCompetencies] = useState<string[]>(() =>
    toEditableList(initialComp?.core)
  );
  const [managerialCompetencies, setManagerialCompetencies] = useState<string[]>(
    () => toEditableList(initialComp?.managerial)
  );
  const [technicalCompetencies, setTechnicalCompetencies] = useState<string[]>(
    () => toEditableList(initialComp?.technical)
  );
  const [internalRelations, setInternalRelations] = useState<string[]>(() =>
    toEditableList(source?.work_relationships?.internal)
  );
  const [externalRelations, setExternalRelations] = useState<string[]>(() =>
    toEditableList(source?.work_relationships?.external)
  );
  const [kpis, setKpis] = useState<PerformanceIndicatorItem[]>(() => {
    const normalized = normalizePerformanceIndicators(
      source?.performance_indicators
    );
    return normalized.length > 0 ? normalized : [{ indicator: "", metric: "" }];
  });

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
      jobDimensions,
      qualifications,
      competencies: {
        core: coreCompetencies,
        managerial: managerialCompetencies,
        technical: technicalCompetencies,
      },
      workRelationships: {
        internal: internalRelations,
        external: externalRelations,
      },
      performanceIndicators: kpis,
      documentCode: documentCode || null,
      effectiveDate: effectiveDate || null,
      nextReviewDate: nextReviewDate || null,
      changeSummary: changeSummary || null,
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

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label
                  htmlFor="jd-doc-code"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Kode Dokumen (Otomatis jika kosong)
                </Label>
                <Input
                  id="jd-doc-code"
                  value={documentCode}
                  onChange={(e) => setDocumentCode(e.target.value)}
                  placeholder="Auto: RCE-JD-..."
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
                  Tanggal Berlaku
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

              <div className="space-y-1.5">
                <Label
                  htmlFor="jd-next-review-date"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Review Berikutnya (+1 Thn)
                </Label>
                <Input
                  id="jd-next-review-date"
                  type="date"
                  value={nextReviewDate}
                  onChange={(e) => setNextReviewDate(e.target.value)}
                  disabled={isPending}
                  className="h-9"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="jd-change-summary"
                className="text-[13px] font-medium text-slate-700"
              >
                Catatan Revisi (Opsional — tampil di Tabel Riwayat Revisi)
              </Label>
              <Input
                id="jd-change-summary"
                value={changeSummary}
                onChange={(e) => setChangeSummary(e.target.value)}
                placeholder="mis. Penyesuaian tanggung jawab operasional & sertifikasi K3"
                maxLength={500}
                disabled={isPending}
                className="h-9 text-[13px]"
              />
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

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-[13px] font-medium text-slate-700">
                    6. Indikator Kinerja / KPI Jabatan (Opsional)
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Indikator generik jabatan tanpa target angka tahunan. Otomatis disembunyikan di cetak jika kosong.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="soft-brand"
                  size="xs"
                  disabled={isPending}
                  onClick={() =>
                    setKpis((prev) => [...prev, { indicator: "", metric: "" }])
                  }
                >
                  <Plus className="mr-1 h-3 w-3" />
                  Tambah KPI
                </Button>
              </div>
              <div className="space-y-2">
                {kpis.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-5 shrink-0 text-right text-xs font-medium text-muted-foreground">
                      {idx + 1}.
                    </span>
                    <Input
                      value={item.indicator}
                      onChange={(e) => {
                        const next = [...kpis];
                        next[idx] = { ...next[idx], indicator: e.target.value };
                        setKpis(next);
                      }}
                      placeholder="Indikator (mis. Ketepatan waktu laporan bulanan)"
                      disabled={isPending}
                      className="h-9 flex-1 bg-card text-[13px]"
                    />
                    <Input
                      value={item.metric ?? ""}
                      onChange={(e) => {
                        const next = [...kpis];
                        next[idx] = { ...next[idx], metric: e.target.value };
                        setKpis(next);
                      }}
                      placeholder="Satuan / Frekuensi (opsional)"
                      disabled={isPending}
                      className="h-9 w-[200px] bg-card text-[13px]"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      disabled={isPending}
                      onClick={() => {
                        if (kpis.length <= 1) {
                          setKpis([{ indicator: "", metric: "" }]);
                          return;
                        }
                        setKpis(kpis.filter((_, i) => i !== idx));
                      }}
                      aria-label={`Hapus KPI ${idx + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-destructive" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <details className="rounded-lg border border-border bg-background/60 p-4">
              <summary className="cursor-pointer text-xs font-semibold text-slate-700 select-none">
                Detail Korporat Tambahan: Dimensi Jabatan &amp; Kompetensi (Opsional)
              </summary>
              <div className="mt-4 space-y-5">
                <DynamicListField
                  label="Dimensi Jabatan (Lingkup Budget / Area / Tim)"
                  items={jobDimensions}
                  onChange={setJobDimensions}
                  placeholder="mis. Mengelola operasional 3 site proyek atau anggaran divisi..."
                  disabled={isPending}
                />

                <div className="grid gap-4 sm:grid-cols-3">
                  <DynamicListField
                    label="Kompetensi Inti (Core)"
                    items={coreCompetencies}
                    onChange={setCoreCompetencies}
                    placeholder="mis. Integritas & K3"
                    disabled={isPending}
                  />
                  <DynamicListField
                    label="Kompetensi Manajerial"
                    items={managerialCompetencies}
                    onChange={setManagerialCompetencies}
                    placeholder="mis. Kepemimpinan"
                    disabled={isPending}
                  />
                  <DynamicListField
                    label="Kompetensi Teknis"
                    items={technicalCompetencies}
                    onChange={setTechnicalCompetencies}
                    placeholder="mis. Analisis Energi"
                    disabled={isPending}
                  />
                </div>
              </div>
            </details>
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
