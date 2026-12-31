"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CalendarRange,
  CheckCircle2,
  Database,
  History,
  Loader2,
  Lock,
  Save,
  SlidersHorizontal,
  X,
} from "lucide-react";
import {
  deleteDocumentCategoryAction,
  deleteKpiUnitAction,
  saveDocumentCategoryAction,
  saveGovernanceSettingsAction,
  saveKpiUnitAction,
} from "@/actions/hc-config";
import { updateKpiThresholdsAction } from "@/actions/hc-planning";
import { HcResourceWorkspace } from "@/components/hc/governance/resource-workspace";
import {
  TONE_GRAY,
  TONE_GREEN,
  type GovernanceColumn,
  type GovernanceField,
  type GovernanceOption,
  type GovernanceTone,
} from "@/components/hc/governance/types";
import { PageTopbar } from "@/components/layout/page-topbar";
import { Button } from "@/components/ui/button";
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
import {
  isPlanningYearLocked,
  PLANNING_YEAR_STATUS_CLASSES,
  PLANNING_YEAR_STATUS_LABELS,
} from "@/lib/hc/planning-rules";
import type { HcGovernanceConfigData } from "@/lib/queries/hc-governance-config";
import type { HcSettingsData } from "@/lib/queries/hc-planning";
import { cn } from "@/lib/utils/cn";
import { formatDateTimeId } from "@/lib/utils/format";

interface HcSettingsManagerProps {
  data: HcSettingsData;
  configData: HcGovernanceConfigData;
}

const ACTIVE_STATUS_TONES: Record<string, GovernanceTone> = {
  active: { label: "Aktif", className: TONE_GREEN },
  inactive: { label: "Nonaktif", className: TONE_GRAY },
};

const ACTIVE_STATUS_OPTIONS: GovernanceOption[] = [
  { value: "active", label: "Aktif" },
  { value: "inactive", label: "Nonaktif" },
];

const KPI_UNIT_COLUMNS: GovernanceColumn[] = [
  { key: "name", label: "Nama Satuan" },
  { key: "symbol", label: "Simbol" },
  { key: "description", label: "Deskripsi", className: "min-w-[200px]" },
  { key: "status", label: "Status", kind: "badge", tones: ACTIVE_STATUS_TONES },
];

const KPI_UNIT_FIELDS: GovernanceField[] = [
  { name: "name", label: "Nama Satuan", type: "text", required: true, placeholder: "Mis. Persen" },
  { name: "symbol", label: "Simbol", type: "text", placeholder: "Mis. %" },
  {
    name: "status",
    label: "Status",
    type: "select",
    required: true,
    options: ACTIVE_STATUS_OPTIONS,
    defaultValue: "active",
  },
  { name: "description", label: "Deskripsi", type: "textarea", wide: true },
];

const DOC_CATEGORY_COLUMNS: GovernanceColumn[] = [
  { key: "name", label: "Nama Kategori" },
  { key: "description", label: "Deskripsi", className: "min-w-[220px]" },
  { key: "status", label: "Status", kind: "badge", tones: ACTIVE_STATUS_TONES },
];

const DOC_CATEGORY_FIELDS: GovernanceField[] = [
  { name: "name", label: "Nama Kategori", type: "text", required: true, placeholder: "Mis. SOP" },
  {
    name: "status",
    label: "Status",
    type: "select",
    required: true,
    options: ACTIVE_STATUS_OPTIONS,
    defaultValue: "active",
  },
  { name: "description", label: "Deskripsi", type: "textarea", wide: true },
];

const AUDIT_LABELS: Record<string, string> = {
  update_kpi_thresholds: "Ubah Threshold KPI",
  lock_plan: "Kunci Annual Work Plan",
  unlock_plan: "Buka Kunci Annual Work Plan",
};

export function HcSettingsManager({ data, configData }: HcSettingsManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { planningYears, activeYear, auditLogs } = data;
  const [activeTab, setActiveTab] = useState<"thresholds" | "master">("thresholds");
  const [cultureValues, setCultureValues] = useState(
    configData.settings.cultureValues
  );
  const [cultureWeek, setCultureWeek] = useState(
    configData.settings.cultureSessionWeek
  );
  const [kpiReviewWeek, setKpiReviewWeek] = useState(
    configData.settings.kpiReviewWeek
  );
  const [govFeedback, setGovFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  function handleSaveGovSettings(e: React.FormEvent) {
    e.preventDefault();
    setGovFeedback(null);
    startTransition(async () => {
      const res = await saveGovernanceSettingsAction({
        culture_values: cultureValues,
        culture_session_week: cultureWeek,
        kpi_review_week: kpiReviewWeek,
      });
      setGovFeedback({
        ok: res.success,
        text: (res.success ? res.message : res.error) ?? "",
      });
      if (res.success) router.refresh();
    });
  }

  const [onTrackMin, setOnTrackMin] = useState(
    activeYear ? String(activeYear.on_track_min_pct) : "100"
  );
  const [atRiskMin, setAtRiskMin] = useState(
    activeYear ? String(activeYear.at_risk_min_pct) : "70"
  );
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const isLocked = activeYear
    ? isPlanningYearLocked(activeYear.status)
    : false;

  const onTrackNum = Number(onTrackMin);
  const atRiskNum = Number(atRiskMin);
  const isValidRange =
    Number.isFinite(onTrackNum) &&
    Number.isFinite(atRiskNum) &&
    onTrackNum > 0 &&
    onTrackNum <= 100 &&
    atRiskNum >= 0 &&
    atRiskNum < onTrackNum;

  function handleYearChange(nextYearId: string) {
    const selected = planningYears.find((y) => y.id === nextYearId);
    if (selected) {
      setOnTrackMin(String(selected.on_track_min_pct));
      setAtRiskMin(String(selected.at_risk_min_pct));
    }
    setFeedback(null);
    router.push(`/hc/settings?yearId=${nextYearId}`);
  }

  function applyPreset(onTrack: number, atRisk: number) {
    setOnTrackMin(String(onTrack));
    setAtRiskMin(String(atRisk));
    setFeedback(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeYear) return;
    setFeedback(null);

    startTransition(async () => {
      const result = await updateKpiThresholdsAction({
        planningYearId: activeYear.id,
        onTrackMinPct: Number(onTrackMin),
        atRiskMinPct: Number(atRiskMin),
      });

      if (!result.success) {
        setFeedback({ type: "error", text: result.error });
        return;
      }

      setFeedback({
        type: "success",
        text: result.message ?? "Pengaturan threshold KPI berhasil disimpan.",
      });
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Pengaturan HC & Master Konfigurasi"
        subtitle="Kelola threshold KPI tahunan serta master satuan KPI dan kategori dokumen"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === "thresholds" && planningYears.length > 0 && activeYear && (
              <select
                aria-label="Pilih Tahun Perencanaan"
                value={activeYear.id}
                onChange={(e) => handleYearChange(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 text-xs font-semibold text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {planningYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    Tahun {y.year} — {PLANNING_YEAR_STATUS_LABELS[y.status]}
                  </option>
                ))}
              </select>
            )}
            <Link
              href={
                activeYear
                  ? `/hc/planning?yearId=${activeYear.id}`
                  : "/hc/planning"
              }
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
            >
              <CalendarRange className="h-3.5 w-3.5" />
              Kembali ke Planning
            </Link>
          </div>
        }
      />

      <div className="mx-auto w-full max-w-[1188px] space-y-6 px-6 py-7 xl:px-8">
        <div
          role="tablist"
          aria-label="Tab Pengaturan HC"
          className="inline-flex rounded-lg border border-border bg-card p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "thresholds"}
            onClick={() => setActiveTab("thresholds")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "thresholds"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Threshold KPI
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "master"}
            onClick={() => setActiveTab("master")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "master"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Database className="h-3.5 w-3.5" />
            Master Konfigurasi
          </button>
        </div>

        {activeTab === "master" ? (
          <div className="space-y-8">
            <section className="rounded-xl border border-border bg-card p-6">
              <div className="border-b border-border pb-3">
                <h2 className="font-display text-base font-bold text-foreground">
                  Nilai Budaya &amp; Jadwal Rutin Governance
                </h2>
                <p className="text-xs text-muted-foreground">
                  Daftar nilai budaya Reethau yang tampil di Culture Session serta minggu pelaksanaan rutin bulanan.
                </p>
              </div>

              {govFeedback && (
                <div
                  role="status"
                  className={cn(
                    "mt-4 rounded-md border px-3 py-2 text-xs font-medium",
                    govFeedback.ok
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-red-200 bg-red-50 text-red-800"
                  )}
                >
                  {govFeedback.text}
                </div>
              )}

              <form onSubmit={handleSaveGovSettings} className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="gov-culture-values">
                    Daftar Nilai Budaya Reethau (pisahkan dengan koma) *
                  </Label>
                  <Input
                    id="gov-culture-values"
                    required
                    value={cultureValues}
                    onChange={(e) => setCultureValues(e.target.value)}
                    placeholder="Integrity, Ownership, Collaboration, Excellence, Customer Focus"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="gov-culture-week">
                      Minggu Rutin Culture Session
                    </Label>
                    <select
                      id="gov-culture-week"
                      value={cultureWeek}
                      onChange={(e) => setCultureWeek(e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                    >
                      <option value="1">Minggu ke-1</option>
                      <option value="2">Minggu ke-2</option>
                      <option value="3">Minggu ke-3</option>
                      <option value="4">Minggu ke-4</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="gov-kpi-week">
                      Minggu Rutin Cross-Dept KPI Review
                    </Label>
                    <select
                      id="gov-kpi-week"
                      value={kpiReviewWeek}
                      onChange={(e) => setKpiReviewWeek(e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                    >
                      <option value="1">Minggu ke-1</option>
                      <option value="2">Minggu ke-2</option>
                      <option value="3">Minggu ke-3</option>
                      <option value="4">Minggu ke-4</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" size="sm" disabled={isPending}>
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Simpan Pengaturan Umum
                  </Button>
                </div>
              </form>
            </section>

            <section className="rounded-xl border border-border bg-card p-5">
              <HcResourceWorkspace
                embedded
                title="Satuan KPI"
                subtitle="Daftar satuan yang tampil sebagai pilihan di form KPI Departemen."
                entityLabel="Satuan KPI"
                rows={configData.kpiUnits}
                columns={KPI_UNIT_COLUMNS}
                fields={KPI_UNIT_FIELDS}
                filters={[
                  { key: "status", label: "Status", options: ACTIVE_STATUS_OPTIONS },
                ]}
                canWrite
                onSave={saveKpiUnitAction}
                onDelete={deleteKpiUnitAction}
              />
            </section>

            <section className="rounded-xl border border-border bg-card p-5">
              <HcResourceWorkspace
                embedded
                title="Kategori Dokumen"
                subtitle="Daftar kategori yang tampil sebagai pilihan di modul Dokumen & Approval."
                entityLabel="Kategori Dokumen"
                rows={configData.documentCategories}
                columns={DOC_CATEGORY_COLUMNS}
                fields={DOC_CATEGORY_FIELDS}
                filters={[
                  { key: "status", label: "Status", options: ACTIVE_STATUS_OPTIONS },
                ]}
                canWrite
                onSave={saveDocumentCategoryAction}
                onDelete={deleteDocumentCategoryAction}
              />
            </section>
          </div>
        ) : (
          <>
        {feedback && (
          <div
            className={cn(
              "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium",
              feedback.type === "success"
                ? "border-brand-muted bg-brand-soft text-brand-text"
                : "border-danger-border bg-danger-soft text-danger-title"
            )}
          >
            <div className="flex items-center gap-2">
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="rounded p-0.5 opacity-70 hover:opacity-100"
              aria-label="Tutup notifikasi"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {!activeYear ? (
          <section className="rounded-xl border border-border bg-card p-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-primary">
              <SlidersHorizontal className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-foreground">
              Belum Ada Tahun Perencanaan
            </h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
              Buat Planning Year terlebih dahulu di halaman Annual Planning
              sebelum mengatur threshold status KPI.
            </p>
            <div className="mt-5">
              <Link
                href="/hc/planning"
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <CalendarRange className="h-4 w-4" />
                Buka Annual Planning
              </Link>
            </div>
          </section>
        ) : (
          <div className="grid gap-6 lg:grid-cols-5">
            {/* Threshold Form */}
            <section className="rounded-xl border border-border bg-card p-6 lg:col-span-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-base font-bold text-foreground">
                      Threshold Status KPI — Tahun {activeYear.year}
                    </h2>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                        PLANNING_YEAR_STATUS_CLASSES[activeYear.status]
                      )}
                    >
                      {isLocked && <Lock className="h-3 w-3" />}
                      {PLANNING_YEAR_STATUS_LABELS[activeYear.status]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Digunakan pada Monthly &amp; Quarterly Review untuk
                    menentukan status otomatis KPI dan pemicu Recovery Action /
                    Eskalasi.
                  </p>
                </div>
              </div>

              {isLocked && (
                <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-brand-muted bg-brand-soft px-4 py-3 text-xs text-brand-text">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="font-semibold">
                      Tahun perencanaan {activeYear.year} sedang terkunci.
                    </p>
                    <p className="mt-0.5">
                      Pengaturan threshold KPI tidak dapat diubah saat Annual
                      Work Plan terkunci. Buka kunci terlebih dahulu di halaman{" "}
                      <Link
                        href={`/hc/planning?yearId=${activeYear.id}`}
                        className="font-semibold underline"
                      >
                        Annual Planning
                      </Link>{" "}
                      jika perlu penyesuaian.
                    </p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-5">
                {/* Quick Presets */}
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-muted-foreground">
                    Preset Cepat
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isLocked || isPending}
                      onClick={() => applyPreset(100, 70)}
                    >
                      Default Ketat (On Track 100%, At Risk 70%)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isLocked || isPending}
                      onClick={() => applyPreset(90, 70)}
                    >
                      Standar Fleksibel (On Track 90%, At Risk 70%)
                    </Button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="on-track-min">
                      Batas Minimum On Track (%) *
                    </Label>
                    <Input
                      id="on-track-min"
                      type="number"
                      step="0.5"
                      min={1}
                      max={100}
                      required
                      disabled={isLocked || isPending}
                      value={onTrackMin}
                      onChange={(e) => setOnTrackMin(e.target.value)}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Capaian KPI ≥ nilai ini berstatus{" "}
                      <strong className="text-brand-text">On Track</strong>.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="at-risk-min">
                      Batas Minimum At Risk (%) *
                    </Label>
                    <Input
                      id="at-risk-min"
                      type="number"
                      step="0.5"
                      min={0}
                      max={99.5}
                      required
                      disabled={isLocked || isPending}
                      value={atRiskMin}
                      onChange={(e) => setAtRiskMin(e.target.value)}
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Capaian di bawah nilai ini berstatus{" "}
                      <strong className="text-danger-title">Critical</strong>.
                    </p>
                  </div>
                </div>

                {!isValidRange && (
                  <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                    Batas At Risk harus lebih kecil dari batas On Track (0 ≤ At
                    Risk &lt; On Track ≤ 100).
                  </div>
                )}

                {/* Visual Band Preview */}
                {isValidRange && (
                  <div className="space-y-2.5 rounded-lg border border-border bg-background p-4">
                    <p className="text-xs font-semibold text-foreground">
                      Pratinjau Klasifikasi Status KPI
                    </p>
                    <div className="flex h-3 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="bg-destructive transition-all"
                        style={{ width: `${atRiskNum}%` }}
                        title={`Critical: < ${atRiskNum}%`}
                      />
                      <div
                        className="bg-warning transition-all"
                        style={{
                          width: `${Math.max(0, onTrackNum - atRiskNum)}%`,
                        }}
                        title={`At Risk: ${atRiskNum}% – < ${onTrackNum}%`}
                      />
                      <div
                        className="bg-primary transition-all"
                        style={{ width: `${Math.max(5, 100 - onTrackNum)}%` }}
                        title={`On Track: >= ${onTrackNum}%`}
                      />
                    </div>
                    <div className="grid gap-2 pt-1 sm:grid-cols-3">
                      <div className="rounded-md border border-danger-border bg-danger-soft px-3 py-2">
                        <div className="text-[11px] font-bold text-danger-title">
                          Critical
                        </div>
                        <div className="text-xs font-semibold text-foreground">
                          &lt; {atRiskNum}%
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          Eskalasi ke HC Head
                        </div>
                      </div>
                      <div className="rounded-md border border-warning-border/50 bg-warning-surface px-3 py-2">
                        <div className="text-[11px] font-bold text-warning-foreground">
                          At Risk
                        </div>
                        <div className="text-xs font-semibold text-foreground">
                          {atRiskNum}% – &lt; {onTrackNum}%
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          Buat Recovery Action
                        </div>
                      </div>
                      <div className="rounded-md border border-brand-muted bg-brand-soft px-3 py-2">
                        <div className="text-[11px] font-bold text-brand-text">
                          On Track
                        </div>
                        <div className="text-xs font-semibold text-foreground">
                          ≥ {onTrackNum}%
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          Lanjutkan Eksekusi
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    disabled={isLocked || !isValidRange || isPending}
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Simpan Threshold KPI
                  </Button>
                </div>
              </form>
            </section>

            {/* Audit History */}
            <section className="overflow-hidden rounded-xl border border-border bg-card lg:col-span-2">
              <div className="flex items-center gap-2 border-b border-border px-5 py-4">
                <History className="h-4 w-4 text-primary" />
                <div>
                  <h3 className="font-display text-sm font-bold text-foreground">
                    Riwayat Pengaturan &amp; Kunci
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Audit log perubahan threshold dan lock/unlock
                  </p>
                </div>
              </div>

              {auditLogs.length === 0 ? (
                <div className="px-5 py-10 text-center text-xs text-muted-foreground">
                  Belum ada catatan perubahan untuk tahun {activeYear.year}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Aksi</TableHead>
                        <TableHead className="text-xs">Aktor &amp; Catatan</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {auditLogs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="align-top text-xs">
                            <div className="font-semibold text-foreground">
                              {AUDIT_LABELS[log.action] ?? log.action}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {formatDateTimeId(log.created_at)}
                            </div>
                          </TableCell>
                          <TableCell className="align-top text-xs">
                            <div className="font-medium text-foreground">
                              {log.actorName}
                            </div>
                            {log.note && (
                              <div className="mt-0.5 text-[11px] text-muted-foreground">
                                {log.note}
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </section>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}
