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
  normalizeMercerIpeProfile,
  normalizePerformanceIndicators,
  normalizeResponsibilities,
  normalizeWorkRelationships,
  type PerformanceIndicatorItem,
  type ResponsibilityItem,
  type WorkRelationshipItem,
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
  helper?: string;
  required?: boolean;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  disabled?: boolean;
  error?: string;
}

function DynamicListField({
  label,
  helper,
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
      <div className="flex items-center justify-between gap-2">
        <div>
          <Label className="text-[13px] font-medium text-slate-700">
            {label} {required && <span className="text-destructive">*</span>}
          </Label>
          {helper && (
            <p className="text-[11px] text-muted-foreground">{helper}</p>
          )}
        </div>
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

interface WorkRelationshipFieldProps {
  label: string;
  items: WorkRelationshipItem[];
  onChange: (items: WorkRelationshipItem[]) => void;
  partyPlaceholder: string;
  purposePlaceholder: string;
  disabled?: boolean;
}

function WorkRelationshipField({
  label,
  items,
  onChange,
  partyPlaceholder,
  purposePlaceholder,
  disabled,
}: WorkRelationshipFieldProps) {
  function updateItem(
    index: number,
    patch: Partial<WorkRelationshipItem>
  ) {
    const next = [...items];
    next[index] = { ...next[index], ...patch };
    onChange(next);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="text-[13px] font-medium text-slate-700">
          {label}
        </Label>
        <Button
          type="button"
          variant="soft-brand"
          size="xs"
          disabled={disabled}
          onClick={() => onChange([...items, { party: "", purpose: "" }])}
        >
          <Plus className="mr-1 h-3 w-3" />
          Tambah
        </Button>
      </div>
      <div className="space-y-2">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <span className="w-5 shrink-0 text-right text-xs font-medium text-muted-foreground">
              {idx + 1}.
            </span>
            <Input
              value={item.party}
              onChange={(e) => updateItem(idx, { party: e.target.value })}
              placeholder={partyPlaceholder}
              disabled={disabled}
              className="h-9 flex-1 bg-card text-[13px]"
            />
            <Input
              value={item.purpose ?? ""}
              onChange={(e) => updateItem(idx, { purpose: e.target.value })}
              placeholder={purposePlaceholder}
              disabled={disabled}
              className="h-9 flex-1 bg-card text-[13px]"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={disabled}
              onClick={() => {
                if (items.length <= 1) {
                  onChange([{ party: "", purpose: "" }]);
                  return;
                }
                onChange(items.filter((_, i) => i !== idx));
              }}
              aria-label={`Hapus hubungan ${idx + 1}`}
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-destructive" />
            </Button>
          </div>
        ))}
      </div>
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
  const [jobDimensions, setJobDimensions] = useState<string[]>(() =>
    toEditableList(source?.job_dimensions)
  );
  const [responsibilities, setResponsibilities] = useState<ResponsibilityItem[]>(
    () => {
      const normalized = normalizeResponsibilities(source?.responsibilities);
      return normalized.length > 0
        ? normalized
        : [{ area: "", description: "", output: "" }];
    }
  );
  const [authorities, setAuthorities] = useState<string[]>(() =>
    toEditableList(source?.authorities)
  );
  const [keyChallenges, setKeyChallenges] = useState<string[]>(() =>
    toEditableList(source?.key_challenges)
  );
  const initialWorkRel = normalizeWorkRelationships(source?.work_relationships);
  const [internalRelations, setInternalRelations] = useState<
    WorkRelationshipItem[]
  >(() =>
    initialWorkRel.internal.length > 0
      ? initialWorkRel.internal
      : [{ party: "", purpose: "" }]
  );
  const [externalRelations, setExternalRelations] = useState<
    WorkRelationshipItem[]
  >(() =>
    initialWorkRel.external.length > 0
      ? initialWorkRel.external
      : [{ party: "", purpose: "" }]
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
  const [kpis, setKpis] = useState<PerformanceIndicatorItem[]>(() => {
    const normalized = normalizePerformanceIndicators(
      source?.performance_indicators
    );
    return normalized.length > 0 ? normalized : [{ indicator: "", metric: "" }];
  });
  const [workingConditions, setWorkingConditions] = useState(
    source?.working_conditions ?? ""
  );

  // Mercer IPE Evaluation Profile (Option B)
  const initialIpe = normalizeMercerIpeProfile(source?.mercer_ipe_profile);
  const [ipePositionClass, setIpePositionClass] = useState(
    initialIpe?.positionClass ?? ""
  );
  const [ipeImpact, setIpeImpact] = useState(initialIpe?.impact ?? "");
  const [ipeCommunication, setIpeCommunication] = useState(
    initialIpe?.communication ?? ""
  );
  const [ipeInnovation, setIpeInnovation] = useState(
    initialIpe?.innovation ?? ""
  );
  const [ipeKnowledge, setIpeKnowledge] = useState(initialIpe?.knowledge ?? "");
  const [ipeRisk, setIpeRisk] = useState(initialIpe?.risk ?? "");

  const [errorText, setErrorText] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorText(null);
    setFieldErrors({});

    const payload = {
      jobPurpose,
      jobDimensions,
      responsibilities,
      authorities,
      keyChallenges,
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
      workingConditions: workingConditions || null,
      mercerIpeProfile: {
        positionClass: ipePositionClass || null,
        impact: ipeImpact || null,
        communication: ipeCommunication || null,
        innovation: ipeInnovation || null,
        knowledge: ipeKnowledge || null,
        risk: ipeRisk || null,
      },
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
      <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden p-0 sm:max-w-[820px]">
        <div className="border-b border-border px-6 py-4">
          <DialogHeader className="text-left">
            <DialogTitle className="font-display text-[17px] font-bold text-foreground">
              {editingDraft
                ? `Sunting Draft JD v${editingDraft.version_number} — ${positionName}`
                : `Buat Draft JD Baru (Standar Mercer IPE) — ${positionName}`}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-600">
              {editingDraft
                ? "Format Job Description berbasis Mercer IPE. Perubahan tersimpan sebagai draft sampai dipublikasikan."
                : seedFromVersion
                  ? `Konten diawali dari salinan versi v${seedFromVersion.version_number}. Simpan sebagai draft sebelum dipublikasikan.`
                  : "Susun Job Description mengikuti struktur standar Mercer IPE (Purpose, Dimensions, Key Accountabilities, Authority, Challenges, Relationships, Specifications, Risk, & IPE Profile)."}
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

            {/* Document Control Metadata */}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label
                  htmlFor="jd-doc-code"
                  className="text-[13px] font-medium text-slate-700"
                >
                  Kode Dokumen (Auto jika kosong)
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
                placeholder="mis. Penyelarasan template JD ke standar Mercer IPE"
                maxLength={500}
                disabled={isPending}
                className="h-9 text-[13px]"
              />
            </div>

            {/* 1. Position Purpose */}
            <div className="space-y-1.5 border-t border-border pt-4">
              <Label
                htmlFor="jd-purpose"
                className="text-[13px] font-medium text-slate-700"
              >
                1. Tujuan Jabatan (Position Purpose){" "}
                <span className="text-destructive">*</span>
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Ringkas 1–3 kalimat alasan keberadaan jabatan dan kontribusi utamanya terhadap organisasi.
              </p>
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

            {/* 2. Job Dimensions */}
            <div className="border-t border-border pt-4">
              <DynamicListField
                label="2. Dimensi & Ruang Lingkup Jabatan (Job Dimensions — Faktor Impact)"
                helper="Lingkup finansial (anggaran/revenue/aset) dan non-finansial (area operasi, jumlah site, volume transaksi)."
                items={jobDimensions}
                onChange={setJobDimensions}
                placeholder="mis. Finansial: Mengelola anggaran operasional Rp 5M/tahun; Non-Finansial: 3 site pembangkit"
                disabled={isPending}
              />
            </div>

            {/* 3. Key Accountabilities (Structured Mercer Format) */}
            <div className="space-y-2 border-t border-border pt-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <Label className="text-[13px] font-medium text-slate-700">
                    3. Tanggung Jawab Utama (Key Accountabilities){" "}
                    <span className="text-destructive">*</span>
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Isi uraian tanggung jawab utama. Kolom Area/KRA dan Output/Hasil Akhir (Impact) opsional sesuai standar Mercer.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="soft-brand"
                  size="xs"
                  disabled={isPending}
                  onClick={() =>
                    setResponsibilities((prev) => [
                      ...prev,
                      { area: "", description: "", output: "" },
                    ])
                  }
                >
                  <Plus className="mr-1 h-3 w-3" />
                  Tambah Tanggung Jawab
                </Button>
              </div>
              <div className="space-y-2.5">
                {responsibilities.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-border bg-background/60 p-3"
                  >
                    <div className="flex items-start gap-2">
                      <span className="mt-2 w-5 shrink-0 text-right text-xs font-semibold text-primary">
                        {idx + 1}.
                      </span>
                      <div className="grid flex-1 gap-2 sm:grid-cols-2">
                        <Input
                          value={item.area ?? ""}
                          onChange={(e) => {
                            const next = [...responsibilities];
                            next[idx] = { ...next[idx], area: e.target.value };
                            setResponsibilities(next);
                          }}
                          placeholder="Area / KRA (opsional, mis. Operasi & Pemeliharaan)"
                          disabled={isPending}
                          className="h-8 bg-card text-xs"
                        />
                        <Input
                          value={item.output ?? ""}
                          onChange={(e) => {
                            const next = [...responsibilities];
                            next[idx] = { ...next[idx], output: e.target.value };
                            setResponsibilities(next);
                          }}
                          placeholder="Output / Hasil Akhir (opsional, mis. Availability >= 95%)"
                          disabled={isPending}
                          className="h-8 bg-card text-xs"
                        />
                        <div className="sm:col-span-2">
                          <Input
                            value={item.description}
                            onChange={(e) => {
                              const next = [...responsibilities];
                              next[idx] = {
                                ...next[idx],
                                description: e.target.value,
                              };
                              setResponsibilities(next);
                            }}
                            placeholder="Uraian aktivitas & tanggung jawab utama (wajib)..."
                            disabled={isPending}
                            className="h-9 bg-card text-[13px]"
                          />
                        </div>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={isPending}
                        onClick={() => {
                          if (responsibilities.length <= 1) {
                            setResponsibilities([
                              { area: "", description: "", output: "" },
                            ]);
                            return;
                          }
                          setResponsibilities(
                            responsibilities.filter((_, i) => i !== idx)
                          );
                        }}
                        aria-label={`Hapus tanggung jawab ${idx + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              {fieldErrors.responsibilities?.[0] && (
                <p className="text-xs text-destructive">
                  {fieldErrors.responsibilities[0]}
                </p>
              )}
            </div>

            {/* 4. Authority & Decision Making */}
            <div className="border-t border-border pt-4">
              <DynamicListField
                label="4. Wewenang & Pengambilan Keputusan (Authority & Decision Making)"
                required
                items={authorities}
                onChange={setAuthorities}
                placeholder="Tuliskan wewenang pengambilan keputusan mandiri atau batas persetujuan..."
                disabled={isPending}
                error={fieldErrors.authorities?.[0]}
              />
            </div>

            {/* 5. Key Challenges / Problem Solving (Mercer Innovation Factor) */}
            <div className="border-t border-border pt-4">
              <DynamicListField
                label="5. Tantangan Utama & Pemecahan Masalah (Key Challenges — Faktor Innovation)"
                helper="Kompleksitas masalah tersulit, ketidakpastian, atau perbaikan proses/inovasi yang diharapkan dari jabatan ini."
                items={keyChallenges}
                onChange={setKeyChallenges}
                placeholder="mis. Menyeimbangkan keandalan pasokan energi dengan efisiensi biaya pemeliharaan di beberapa site..."
                disabled={isPending}
              />
            </div>

            {/* 6. Working Relationships (Mercer Communication Factor) */}
            <div className="space-y-4 border-t border-border pt-4">
              <div>
                <p className="text-[13px] font-medium text-slate-700">
                  6. Hubungan Kerja &amp; Komunikasi (Working Relationships — Faktor Communication)
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Sebutkan pihak yang berinteraksi beserta tujuan/sifat komunikasinya (koordinasi rutin, negosiasi, memengaruhi keputusan).
                </p>
              </div>
              <WorkRelationshipField
                label="6a. Hubungan Kerja Internal"
                items={internalRelations}
                onChange={setInternalRelations}
                partyPlaceholder="Pihak Internal (mis. Direksi, Divisi Keuangan)"
                purposePlaceholder="Tujuan / Sifat Komunikasi (opsional, mis. Pelaporan & persetujuan anggaran)"
                disabled={isPending}
              />
              <WorkRelationshipField
                label="6b. Hubungan Kerja Eksternal"
                items={externalRelations}
                onChange={setExternalRelations}
                partyPlaceholder="Pihak Eksternal (mis. PLN, Vendor EPC, Regulator)"
                purposePlaceholder="Tujuan / Sifat Komunikasi (opsional, mis. Negosiasi kontrak & kepatuhan regulasi)"
                disabled={isPending}
              />
            </div>

            {/* 7. Job Specifications & Competencies (Mercer Knowledge Factor) */}
            <div className="space-y-4 border-t border-border pt-4">
              <DynamicListField
                label="7. Kualifikasi & Spesifikasi Jabatan (Job Specifications — Faktor Knowledge)"
                helper="Pendidikan minimum, pengalaman kerja relevan, serta sertifikasi/lisensi wajib (mis. Ahli K3 Umum)."
                required
                items={qualifications}
                onChange={setQualifications}
                placeholder="mis. Minimal S1 Teknik Elektro/Mesin, pengalaman >= 5 tahun di sektor energi"
                disabled={isPending}
                error={fieldErrors.qualifications?.[0]}
              />

              <div className="grid gap-4 rounded-lg border border-border bg-background/60 p-4 sm:grid-cols-3">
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

            {/* 8. Performance Indicators (Optional) */}
            <div className="space-y-2 border-t border-border pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-[13px] font-medium text-slate-700">
                    8. Indikator Kinerja / KPI Jabatan (Opsional)
                  </Label>
                  <p className="text-[11px] text-muted-foreground">
                    Indikator generik jabatan tanpa target angka tahunan. Otomatis disembunyikan saat cetak jika kosong.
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

            {/* 9. Working Conditions & Risk */}
            <div className="space-y-1.5 border-t border-border pt-4">
              <Label
                htmlFor="jd-working-conditions"
                className="text-[13px] font-medium text-slate-700"
              >
                9. Kondisi Kerja &amp; Paparan Risiko (Working Conditions / Risk — Opsional)
              </Label>
              <p className="text-[11px] text-muted-foreground">
                Lingkungan kerja (kantor/site/perjalanan dinas) serta risiko keselamatan/operasional spesifik jabatan.
              </p>
              <Textarea
                id="jd-working-conditions"
                value={workingConditions}
                onChange={(e) => setWorkingConditions(e.target.value)}
                placeholder="mis. 70% berbasis kantor (Head Office), 30% kunjungan lapangan ke site pembangkit dengan kewajiban APD standar K3..."
                rows={2}
                disabled={isPending}
              />
            </div>

            {/* 10. Mercer IPE Evaluation Profile (Option B) */}
            <div className="space-y-3 rounded-xl border border-primary/30 bg-brand-tint/40 p-4">
              <div>
                <p className="text-xs font-bold tracking-wide text-brand-dark uppercase">
                  Profil Evaluasi Mercer IPE (Opsional — Grading &amp; HR)
                </p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Ringkasan 4 faktor inti Mercer IPE (+ Risiko &amp; Position Class). Dapat ditampilkan atau disembunyikan saat export dokumen.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label
                    htmlFor="ipe-pc"
                    className="text-xs font-medium text-slate-700"
                  >
                    Position Class (PC)
                  </Label>
                  <Input
                    id="ipe-pc"
                    value={ipePositionClass}
                    onChange={(e) => setIpePositionClass(e.target.value)}
                    placeholder="mis. PC 52 / PC 48"
                    maxLength={60}
                    disabled={isPending}
                    className="h-8 bg-card text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="ipe-impact"
                    className="text-xs font-medium text-slate-700"
                  >
                    Impact (Dampak)
                  </Label>
                  <Input
                    id="ipe-impact"
                    value={ipeImpact}
                    onChange={(e) => setIpeImpact(e.target.value)}
                    placeholder="mis. Operational / Contributory — berdampak langsung pada kinerja divisi"
                    maxLength={500}
                    disabled={isPending}
                    className="h-8 bg-card text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="ipe-communication"
                    className="text-xs font-medium text-slate-700"
                  >
                    Communication (Komunikasi)
                  </Label>
                  <Input
                    id="ipe-communication"
                    value={ipeCommunication}
                    onChange={(e) => setIpeCommunication(e.target.value)}
                    placeholder="mis. Adapt & Exchange / Influence — negosiasi lintas divisi & vendor"
                    maxLength={500}
                    disabled={isPending}
                    className="h-8 bg-card text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="ipe-innovation"
                    className="text-xs font-medium text-slate-700"
                  >
                    Innovation (Inovasi)
                  </Label>
                  <Input
                    id="ipe-innovation"
                    value={ipeInnovation}
                    onChange={(e) => setIpeInnovation(e.target.value)}
                    placeholder="mis. Improve / Modify — perbaikan prosedur operasional & efisiensi"
                    maxLength={500}
                    disabled={isPending}
                    className="h-8 bg-card text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="ipe-knowledge"
                    className="text-xs font-medium text-slate-700"
                  >
                    Knowledge (Pengetahuan)
                  </Label>
                  <Input
                    id="ipe-knowledge"
                    value={ipeKnowledge}
                    onChange={(e) => setIpeKnowledge(e.target.value)}
                    placeholder="mis. Specialized Knowledge + Team Management"
                    maxLength={500}
                    disabled={isPending}
                    className="h-8 bg-card text-xs"
                  />
                </div>

                <div className="space-y-1">
                  <Label
                    htmlFor="ipe-risk"
                    className="text-xs font-medium text-slate-700"
                  >
                    Risk / Working Environment (Risiko)
                  </Label>
                  <Input
                    id="ipe-risk"
                    value={ipeRisk}
                    onChange={(e) => setIpeRisk(e.target.value)}
                    placeholder="mis. Low–Moderate (kunjungan berkala ke area pembangkit)"
                    maxLength={500}
                    disabled={isPending}
                    className="h-8 bg-card text-xs"
                  />
                </div>
              </div>
            </div>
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
