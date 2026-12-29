"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  History,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteJobDescriptionDraftAction,
  publishJobDescriptionAction,
} from "@/actions/job-descriptions";
import { JdDraftDialog } from "@/components/job-descriptions/jd-draft-dialog";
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
import type {
  JobDescriptionVersion,
  PositionJdBundle,
} from "@/lib/queries/job-descriptions";
import { cn } from "@/lib/utils/cn";
import { formatDateId, formatDateTimeId } from "@/lib/utils/format";
import {
  normalizeCompetencies,
  normalizeMercerIpeProfile,
  normalizePerformanceIndicators,
  normalizeResponsibilities,
  normalizeWorkRelationships,
} from "@/types/database";

interface JobDescriptionsManagerProps {
  bundles: PositionJdBundle[];
  isAdmin: boolean;
  initialPositionId?: string;
}

function StatusPill({
  status,
  version,
}: {
  status: JobDescriptionVersion["status"];
  version: number;
}) {
  if (status === "active") {
    return (
      <span className="inline-flex items-center rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand-text">
        AKTIF · v{version}
      </span>
    );
  }
  if (status === "draft") {
    return (
      <span className="inline-flex items-center rounded-full bg-warning-soft px-3 py-1 text-xs font-semibold text-warning-foreground">
        DRAFT · v{version}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-slate-600">
      ARSIP · v{version}
    </span>
  );
}

export function JobDescriptionsManager({
  bundles,
  isAdmin,
  initialPositionId,
}: JobDescriptionsManagerProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPositionId, setSelectedPositionId] = useState<string>(() => {
    if (
      initialPositionId &&
      bundles.some((b) => b.positionId === initialPositionId)
    ) {
      return initialPositionId;
    }
    return bundles[0]?.positionId ?? "";
  });
  const [activeTab, setActiveTab] = useState<"detail" | "history">("detail");
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    null
  );

  // Dialog states
  const [draftDialogState, setDraftDialogState] = useState<{
    open: boolean;
    editingDraft: JobDescriptionVersion | null;
    seedFromVersion: JobDescriptionVersion | null;
    key: number;
  }>({
    open: false,
    editingDraft: null,
    seedFromVersion: null,
    key: 0,
  });

  const [publishTarget, setPublishTarget] =
    useState<JobDescriptionVersion | null>(null);
  const [deleteDraftTarget, setDeleteDraftTarget] =
    useState<JobDescriptionVersion | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const filteredBundles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return bundles;
    return bundles.filter(
      (b) =>
        b.positionName.toLowerCase().includes(q) ||
        b.departmentName.toLowerCase().includes(q) ||
        b.holderNames.some((h) => h.toLowerCase().includes(q))
    );
  }, [bundles, searchQuery]);

  const selectedBundle = useMemo(() => {
    const found = bundles.find((b) => b.positionId === selectedPositionId);
    return found ?? bundles[0] ?? null;
  }, [bundles, selectedPositionId]);

  const displayedVersion: JobDescriptionVersion | null = useMemo(() => {
    if (!selectedBundle) return null;
    if (selectedVersionId) {
      const explicit = selectedBundle.versions.find(
        (v) => v.id === selectedVersionId
      );
      if (explicit) return explicit;
    }
    return selectedBundle.activeJd ?? selectedBundle.versions[0] ?? null;
  }, [selectedBundle, selectedVersionId]);

  function selectPosition(positionId: string) {
    setSelectedPositionId(positionId);
    setSelectedVersionId(null);
    setActiveTab("detail");
    setFeedback(null);
  }

  function openCreateDraft() {
    if (!selectedBundle) return;
    setFeedback(null);
    setDraftDialogState((prev) => ({
      open: true,
      editingDraft: null,
      seedFromVersion: selectedBundle.activeJd ?? selectedBundle.versions[0] ?? null,
      key: prev.key + 1,
    }));
  }

  function openEditDraft(draft: JobDescriptionVersion) {
    setFeedback(null);
    setDraftDialogState((prev) => ({
      open: true,
      editingDraft: draft,
      seedFromVersion: null,
      key: prev.key + 1,
    }));
  }

  function handlePublishConfirm() {
    if (!publishTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await publishJobDescriptionAction({
        id: publishTarget.id,
      });
      if (result.success) {
        setFeedback({
          type: "success",
          text:
            result.message ??
            "Job Description berhasil dipublikasikan sebagai versi aktif.",
        });
        setSelectedVersionId(publishTarget.id);
        setActiveTab("detail");
        setPublishTarget(null);
      } else {
        setPublishTarget(null);
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  function handleDeleteDraftConfirm() {
    if (!deleteDraftTarget) return;
    setFeedback(null);
    startTransition(async () => {
      const result = await deleteJobDescriptionDraftAction({
        id: deleteDraftTarget.id,
      });
      if (result.success) {
        setFeedback({
          type: "success",
          text: result.message ?? "Draft Job Description dihapus.",
        });
        if (selectedVersionId === deleteDraftTarget.id) {
          setSelectedVersionId(null);
        }
        setDeleteDraftTarget(null);
      } else {
        setDeleteDraftTarget(null);
        setFeedback({ type: "error", text: result.error });
      }
    });
  }

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title={isAdmin ? "Job Description (JD)" : "Job Description Aktif"}
        subtitle={
          isAdmin
            ? "Kelola dokumen Job Description per jabatan, buat draft revisi, publikasikan versi aktif, dan telusuri riwayat arsip."
            : "Daftar Job Description berstatus Aktif untuk setiap jabatan di PT Reethau Cipta Energi."
        }
        actions={
          isAdmin ? (
            <div className="flex items-center gap-2">
              {selectedBundle?.activeJd && (
                <Button asChild variant="outline" size="sm" className="h-9 px-3.5">
                  <Link
                    href={`/export?type=jd&positionId=${encodeURIComponent(selectedBundle.positionId)}`}
                  >
                    <Download className="mr-1.5 h-4 w-4" />
                    Export JD Ini
                  </Link>
                </Button>
              )}
              {selectedBundle && (
                <Button
                  onClick={openCreateDraft}
                  size="sm"
                  className="h-9 px-4"
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Buat Draft Baru
                </Button>
              )}
            </div>
          ) : selectedBundle?.activeJd ? (
            <Button asChild size="sm" className="h-9 px-3.5">
              <Link
                href={`/export?type=jd&positionId=${encodeURIComponent(selectedBundle.positionId)}`}
              >
                <Download className="mr-1.5 h-4 w-4" />
                Export JD Ini
              </Link>
            </Button>
          ) : undefined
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

        {bundles.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-16 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-primary">
              <FileText className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-[17px] font-bold text-foreground">
              {isAdmin
                ? "Belum Ada Jabatan Terdaftar"
                : "Belum Ada Job Description Aktif"}
            </h2>
            <p className="mt-1.5 max-w-md text-[13px] leading-5 text-slate-600">
              {isAdmin
                ? "Tambahkan data jabatan terlebih dahulu pada menu Jabatan & Pemegang sebelum menyusun Job Description."
                : "Saat ini belum ada Job Description berstatus Aktif yang dipublikasikan oleh Admin."}
            </p>
            {isAdmin && (
              <Button asChild className="mt-5 h-9 px-4">
                <Link href="/positions">Buka Jabatan &amp; Pemegang</Link>
              </Button>
            )}
          </div>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[296px_minmax(0,1fr)]">
            {/* Left: JD Position List (296px per docs/design.md §5.7) */}
            <aside className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="space-y-3 border-b border-border p-4">
                <h2 className="text-[15px] font-bold text-foreground">
                  Pilih Jabatan ({filteredBundles.length})
                </h2>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <Input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari jabatan..."
                    className="h-[34px] bg-background pl-8 text-xs"
                  />
                </div>
              </div>

              <div className="max-h-[640px] space-y-2 overflow-y-auto p-3.5">
                {filteredBundles.length === 0 ? (
                  <p className="py-6 text-center text-xs text-muted-foreground">
                    Tidak ada jabatan yang cocok.
                  </p>
                ) : (
                  filteredBundles.map((bundle) => {
                    const isSelected =
                      selectedBundle?.positionId === bundle.positionId;
                    const draftCount = bundle.versions.filter(
                      (v) => v.status === "draft"
                    ).length;

                    let statusLine = "Belum ada JD";
                    let statusColor = "text-muted-foreground";

                    if (bundle.activeJd) {
                      statusLine = `Aktif v${bundle.activeJd.version_number}${
                        isAdmin && draftCount > 0
                          ? ` · +${draftCount} Draft`
                          : ""
                      }`;
                      statusColor = "text-brand-text";
                    } else if (draftCount > 0) {
                      const latestDraft = bundle.versions.find(
                        (v) => v.status === "draft"
                      );
                      statusLine = `Draft · v${latestDraft?.version_number ?? 1} (Belum Aktif)`;
                      statusColor = "text-warning-foreground";
                    }

                    return (
                      <button
                        key={bundle.positionId}
                        type="button"
                        onClick={() => selectPosition(bundle.positionId)}
                        className={cn(
                          "flex w-full cursor-pointer flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors",
                          isSelected
                            ? "border-primary bg-brand-soft text-brand-dark"
                            : "border-border bg-card text-foreground hover:bg-background"
                        )}
                      >
                        <span className="line-clamp-1 text-[13px] font-semibold">
                          {bundle.positionName}
                        </span>
                        <span className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                          {bundle.departmentName}
                        </span>
                        <span
                          className={cn(
                            "mt-1 text-[11px] font-semibold",
                            statusColor
                          )}
                        >
                          {statusLine}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* Right: JD Detail Card & Version History */}
            {selectedBundle && (
              <section className="overflow-hidden rounded-xl border border-border bg-card p-6 sm:p-7">
                {/* Metadata bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    KODE: {displayedVersion?.document_code || "-"} · BERLAKU:{" "}
                    {formatDateId(displayedVersion?.effective_date)}
                    {displayedVersion?.next_review_date
                      ? ` · REVIEW: ${formatDateId(displayedVersion.next_review_date)}`
                      : ""}
                  </p>
                  {displayedVersion ? (
                    <StatusPill
                      status={displayedVersion.status}
                      version={displayedVersion.version_number}
                    />
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-slate-600">
                      Belum Ada JD
                    </span>
                  )}
                </div>

                {/* Title & position context */}
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-[22px] font-bold tracking-tight text-foreground">
                    {selectedBundle.positionName}
                  </h2>
                  {selectedBundle.positionCode && (
                    <span className="rounded bg-secondary px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
                      {selectedBundle.positionCode}
                    </span>
                  )}
                  {selectedBundle.grade && (
                    <span className="rounded bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-text">
                      {selectedBundle.grade}
                    </span>
                  )}
                  {normalizeMercerIpeProfile(
                    displayedVersion?.mercer_ipe_profile
                  )?.positionClass && (
                    <span className="rounded border border-primary/30 bg-brand-tint px-2 py-0.5 text-xs font-semibold text-brand-dark">
                      Mercer{" "}
                      {
                        normalizeMercerIpeProfile(
                          displayedVersion?.mercer_ipe_profile
                        )?.positionClass
                      }
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[13px] text-slate-600">
                  Divisi:{" "}
                  <span className="font-medium text-foreground">
                    {selectedBundle.departmentName}
                  </span>
                  {selectedBundle.workLocation ? (
                    <>
                      {" "}
                      · Lokasi:{" "}
                      <span className="font-medium text-foreground">
                        {selectedBundle.workLocation}
                      </span>
                    </>
                  ) : null}{" "}
                  · Atasan:{" "}
                  <span className="font-medium text-foreground">
                    {selectedBundle.parentPositionName ?? "- (Root Bagan)"}
                  </span>
                  {selectedBundle.functionalParentName ? (
                    <>
                      {" "}
                      · Koordinasi:{" "}
                      <span className="font-medium text-foreground">
                        {selectedBundle.functionalParentName}
                      </span>
                    </>
                  ) : null}{" "}
                  · Pemegang:{" "}
                  {selectedBundle.holderNames.length > 0 ? (
                    <span className="font-medium text-foreground">
                      {selectedBundle.holderNames.join(", ")} (
                      {selectedBundle.holderNames.length})
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning-foreground">
                      Kosong
                    </span>
                  )}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Bawahan Langsung:{" "}
                  <span className="font-medium text-slate-700">
                    {selectedBundle.directReports.length > 0
                      ? `${selectedBundle.directReports.join(", ")} (${selectedBundle.directReports.length} langsung / ${selectedBundle.totalSubordinateCount} total tim)`
                      : "Tidak ada (Kontributor Individual)"}
                  </span>
                </p>

                {/* Tab switcher (Admin only) */}
                {isAdmin && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTab("detail")}
                        className={cn(
                          "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors",
                          activeTab === "detail"
                            ? "bg-primary text-white"
                            : "bg-secondary text-slate-700 hover:bg-slate-200"
                        )}
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Detail JD
                        {displayedVersion
                          ? ` (v${displayedVersion.version_number})`
                          : ""}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("history")}
                        className={cn(
                          "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition-colors",
                          activeTab === "history"
                            ? "bg-primary text-white"
                            : "bg-secondary text-slate-700 hover:bg-slate-200"
                        )}
                      >
                        <History className="h-3.5 w-3.5" />
                        Riwayat Versi ({selectedBundle.versions.length}) &amp;
                        Draft
                      </button>
                    </div>

                    {activeTab === "detail" &&
                      displayedVersion?.status === "draft" && (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            className="h-8 px-3 text-xs"
                            disabled={isPending}
                            onClick={() => openEditDraft(displayedVersion)}
                          >
                            <Pencil className="mr-1 h-3.5 w-3.5" />
                            Sunting Draft
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            className="h-8 px-3 text-xs"
                            disabled={isPending}
                            onClick={() => setPublishTarget(displayedVersion)}
                          >
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                            Publish v{displayedVersion.version_number}
                          </Button>
                        </div>
                      )}
                  </div>
                )}

                {!isAdmin && <div className="my-5 h-px bg-border" />}

                {/* TAB 1: Detail JD (6 Standard Sections per docs/design.md §5.7) */}
                {activeTab === "detail" && (
                  <div className="mt-5">
                    {!displayedVersion ? (
                      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-input bg-background px-6 py-12 text-center">
                        <FileText className="h-8 w-8 text-slate-400" />
                        <h3 className="mt-3 font-display text-base font-bold text-foreground">
                          Belum Ada Job Description
                        </h3>
                        <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                          Buat draft Job Description pertama untuk jabatan{" "}
                          <span className="font-semibold text-foreground">
                            {selectedBundle.positionName}
                          </span>
                          , lalu publikasikan agar dapat dilihat dan diexport
                          oleh seluruh pengguna.
                        </p>
                        {isAdmin && (
                          <Button
                            onClick={openCreateDraft}
                            size="sm"
                            className="mt-4 h-9 px-4"
                          >
                            <Plus className="mr-1.5 h-4 w-4" />
                            Buat Draft Pertama
                          </Button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-6">
                        {/* 1. Position Purpose */}
                        <div>
                          <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                            1. Tujuan Jabatan{" "}
                            <span className="font-normal text-muted-foreground normal-case">
                              (Position Purpose)
                            </span>
                          </h3>
                          <p className="mt-2 text-[13px] leading-[21px] whitespace-pre-line text-slate-700">
                            {displayedVersion.job_purpose}
                          </p>
                        </div>

                        {/* 2. Job Dimensions (Impact) */}
                        {displayedVersion.job_dimensions &&
                          displayedVersion.job_dimensions.length > 0 && (
                            <div className="border-t border-border pt-5">
                              <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                                2. Dimensi &amp; Ruang Lingkup Jabatan{" "}
                                <span className="font-normal text-muted-foreground normal-case">
                                  (Job Dimensions)
                                </span>
                              </h3>
                              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-[20px] text-slate-700">
                                {displayedVersion.job_dimensions.map(
                                  (item, idx) => (
                                    <li key={idx}>{item}</li>
                                  )
                                )}
                              </ul>
                            </div>
                          )}

                        {/* 3. Key Accountabilities */}
                        <div className="border-t border-border pt-5">
                          <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                            3. Tanggung Jawab Utama{" "}
                            <span className="font-normal text-muted-foreground normal-case">
                              (Key Accountabilities)
                            </span>
                          </h3>
                          {(() => {
                            const items = normalizeResponsibilities(
                              displayedVersion.responsibilities
                            );
                            const hasStructured = items.some(
                              (it) => it.area || it.output
                            );
                            if (!hasStructured) {
                              return (
                                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-[20px] text-slate-700">
                                  {items.map((item, idx) => (
                                    <li key={idx}>{item.description}</li>
                                  ))}
                                </ul>
                              );
                            }
                            return (
                              <div className="mt-2.5 overflow-x-auto rounded-lg border border-border">
                                <table className="w-full text-left text-xs">
                                  <thead className="bg-brand-soft/60 text-brand-dark">
                                    <tr>
                                      <th className="w-8 px-3 py-2 font-semibold">
                                        No
                                      </th>
                                      <th className="w-[22%] px-3 py-2 font-semibold">
                                        Area / KRA
                                      </th>
                                      <th className="px-3 py-2 font-semibold">
                                        Tanggung Jawab Utama
                                      </th>
                                      <th className="w-[26%] px-3 py-2 font-semibold">
                                        Output / Hasil Akhir
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-border bg-card text-[13px] text-slate-700">
                                    {items.map((item, idx) => (
                                      <tr key={idx}>
                                        <td className="px-3 py-2 align-top text-xs font-medium text-muted-foreground">
                                          {idx + 1}
                                        </td>
                                        <td className="px-3 py-2 align-top font-semibold text-foreground">
                                          {item.area || "-"}
                                        </td>
                                        <td className="px-3 py-2 align-top leading-5">
                                          {item.description}
                                        </td>
                                        <td className="px-3 py-2 align-top text-slate-600">
                                          {item.output || "-"}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            );
                          })()}
                        </div>

                        {/* 4 & 5: Authority & Key Challenges */}
                        <div className="grid gap-6 border-t border-border pt-5 md:grid-cols-2">
                          <div>
                            <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                              4. Wewenang{" "}
                              <span className="font-normal text-muted-foreground normal-case">
                                (Authority)
                              </span>
                            </h3>
                            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-[20px] text-slate-700">
                              {displayedVersion.authorities.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          </div>

                          <div>
                            <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                              5. Tantangan Utama &amp; Pemecahan Masalah{" "}
                              <span className="font-normal text-muted-foreground normal-case">
                                (Key Challenges)
                              </span>
                            </h3>
                            {displayedVersion.key_challenges &&
                            displayedVersion.key_challenges.length > 0 ? (
                              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-[20px] text-slate-700">
                                {displayedVersion.key_challenges.map(
                                  (item, idx) => (
                                    <li key={idx}>{item}</li>
                                  )
                                )}
                              </ul>
                            ) : (
                              <p className="mt-2 text-xs text-muted-foreground">
                                Belum dicatat (opsional).
                              </p>
                            )}
                          </div>
                        </div>

                        {/* 6. Working Relationships (Communication) */}
                        <div className="border-t border-border pt-5">
                          <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                            6. Hubungan Kerja &amp; Komunikasi{" "}
                            <span className="font-normal text-muted-foreground normal-case">
                              (Working Relationships)
                            </span>
                          </h3>
                          {(() => {
                            const rels = normalizeWorkRelationships(
                              displayedVersion.work_relationships
                            );
                            return (
                              <div className="mt-2.5 grid gap-5 text-[13px] leading-[20px] text-slate-700 md:grid-cols-2">
                                <div>
                                  <p className="text-xs font-semibold text-foreground">
                                    Internal
                                  </p>
                                  {rels.internal.length > 0 ? (
                                    <ul className="mt-1.5 list-disc space-y-1.5 pl-5">
                                      {rels.internal.map((item, idx) => (
                                        <li key={idx}>
                                          <span className="font-medium text-foreground">
                                            {item.party}
                                          </span>
                                          {item.purpose && (
                                            <span className="text-slate-600">
                                              {" "}
                                              — {item.purpose}
                                            </span>
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      -
                                    </p>
                                  )}
                                </div>
                                <div>
                                  <p className="text-xs font-semibold text-foreground">
                                    Eksternal
                                  </p>
                                  {rels.external.length > 0 ? (
                                    <ul className="mt-1.5 list-disc space-y-1.5 pl-5">
                                      {rels.external.map((item, idx) => (
                                        <li key={idx}>
                                          <span className="font-medium text-foreground">
                                            {item.party}
                                          </span>
                                          {item.purpose && (
                                            <span className="text-slate-600">
                                              {" "}
                                              — {item.purpose}
                                            </span>
                                          )}
                                        </li>
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="mt-1 text-xs text-muted-foreground">
                                      -
                                    </p>
                                  )}
                                </div>
                              </div>
                            );
                          })()}
                        </div>

                        {/* 7. Job Specifications & Competencies (Knowledge) */}
                        <div className="grid gap-6 border-t border-border pt-5 md:grid-cols-2">
                          <div>
                            <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                              7. Kualifikasi &amp; Spesifikasi Jabatan{" "}
                              <span className="font-normal text-muted-foreground normal-case">
                                (Job Specifications)
                              </span>
                            </h3>
                            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-[20px] text-slate-700">
                              {displayedVersion.qualifications.map(
                                (item, idx) => (
                                  <li key={idx}>{item}</li>
                                )
                              )}
                            </ul>
                          </div>

                          <div>
                            <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                              Klasifikasi Kompetensi{" "}
                              <span className="font-normal text-muted-foreground normal-case">
                                (Competencies)
                              </span>
                            </h3>
                            {(() => {
                              const comp = normalizeCompetencies(
                                displayedVersion.competencies
                              );
                              if (!comp) {
                                return (
                                  <p className="mt-2 text-xs text-muted-foreground">
                                    Belum ada klasifikasi kompetensi tercatat.
                                  </p>
                                );
                              }
                              return (
                                <div className="mt-2 space-y-2 text-[13px] text-slate-700">
                                  {comp.core.length > 0 && (
                                    <p>
                                      <span className="font-semibold text-foreground">
                                        Inti (Core):
                                      </span>{" "}
                                      {comp.core.join(", ")}
                                    </p>
                                  )}
                                  {comp.managerial.length > 0 && (
                                    <p>
                                      <span className="font-semibold text-foreground">
                                        Manajerial:
                                      </span>{" "}
                                      {comp.managerial.join(", ")}
                                    </p>
                                  )}
                                  {comp.technical.length > 0 && (
                                    <p>
                                      <span className="font-semibold text-foreground">
                                        Teknis:
                                      </span>{" "}
                                      {comp.technical.join(", ")}
                                    </p>
                                  )}
                                </div>
                              );
                            })()}
                          </div>
                        </div>

                        {/* 8 & 9: KPI & Working Conditions */}
                        <div className="grid gap-6 border-t border-border pt-5 md:grid-cols-2">
                          <div>
                            <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                              8. Indikator Kinerja (KPI)
                            </h3>
                            {(() => {
                              const kpiList = normalizePerformanceIndicators(
                                displayedVersion.performance_indicators
                              );
                              if (kpiList.length === 0) {
                                return (
                                  <p className="mt-2 text-xs text-muted-foreground">
                                    Tidak ada indikator kinerja tercatat (otomatis
                                    disembunyikan saat cetak).
                                  </p>
                                );
                              }
                              return (
                                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-[20px] text-slate-700">
                                  {kpiList.map((item, idx) => (
                                    <li key={idx}>
                                      {item.indicator}
                                      {item.metric && (
                                        <span className="ml-1.5 inline-flex rounded bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                                          {item.metric}
                                        </span>
                                      )}
                                    </li>
                                  ))}
                                </ul>
                              );
                            })()}
                          </div>

                          <div>
                            <h3 className="text-[13px] font-bold tracking-wide text-brand-dark uppercase">
                              9. Kondisi Kerja &amp; Risiko{" "}
                              <span className="font-normal text-muted-foreground normal-case">
                                (Working Conditions)
                              </span>
                            </h3>
                            {displayedVersion.working_conditions ? (
                              <p className="mt-2 text-[13px] leading-[20px] whitespace-pre-line text-slate-700">
                                {displayedVersion.working_conditions}
                              </p>
                            ) : (
                              <p className="mt-2 text-xs text-muted-foreground">
                                Belum dicatat (opsional).
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Mercer IPE Evaluation Profile (Option B) */}
                        {(() => {
                          const ipe = normalizeMercerIpeProfile(
                            displayedVersion.mercer_ipe_profile
                          );
                          if (!ipe) return null;
                          const rows: Array<[string, string | null | undefined]> = [
                            ["Position Class (PC)", ipe.positionClass],
                            ["Impact (Dampak)", ipe.impact],
                            ["Communication (Komunikasi)", ipe.communication],
                            ["Innovation (Inovasi)", ipe.innovation],
                            ["Knowledge (Pengetahuan)", ipe.knowledge],
                            ["Risk / Environment (Risiko)", ipe.risk],
                          ];
                          return (
                            <div className="rounded-xl border border-primary/30 bg-brand-tint/40 p-4">
                              <h3 className="text-xs font-bold tracking-wide text-brand-dark uppercase">
                                Profil Evaluasi Mercer IPE (Mercer IPE Profile)
                              </h3>
                              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                                {rows
                                  .filter(([, val]) => Boolean(val))
                                  .map(([label, val]) => (
                                    <div
                                      key={label}
                                      className="rounded-lg border border-border bg-card px-3 py-2"
                                    >
                                      <p className="text-[11px] font-semibold text-brand-dark">
                                        {label}
                                      </p>
                                      <p className="mt-0.5 text-xs leading-5 text-slate-700">
                                        {val}
                                      </p>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          );
                        })()}

                        {/* Standard Company HSE / Compliance Block (auto-attached) */}
                        {selectedBundle.standardHseClause && (
                          <div className="rounded-lg border border-primary/25 bg-brand-tint/60 p-4">
                            <h3 className="text-xs font-bold tracking-wide text-brand-dark uppercase">
                              Tanggung Jawab K3L / HSE &amp; Kepatuhan (Standar
                              Perusahaan)
                            </h3>
                            <p className="mt-1.5 text-xs leading-5 whitespace-pre-line text-slate-700">
                              {selectedBundle.standardHseClause}
                            </p>
                          </div>
                        )}

                        {/* Audit Footer */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-[11px] text-muted-foreground">
                          <span>
                            Dibuat: {formatDateTimeId(displayedVersion.created_at)}
                            {displayedVersion.createdByName
                              ? ` oleh ${displayedVersion.createdByName}`
                              : ""}
                          </span>
                          <span>
                            Terakhir diperbarui:{" "}
                            {formatDateTimeId(displayedVersion.updated_at)}
                            {displayedVersion.updatedByName
                              ? ` oleh ${displayedVersion.updatedByName}`
                              : ""}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: Riwayat Versi & Draft (Admin Only, per docs/design.md §5.8) */}
                {isAdmin && activeTab === "history" && (
                  <div className="mt-5 space-y-4">
                    {selectedBundle.versions.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-input bg-background px-6 py-10 text-center text-xs text-muted-foreground">
                        Belum ada versi Job Description untuk jabatan ini.
                      </div>
                    ) : (
                      selectedBundle.versions.map((ver) => {
                        const isDraft = ver.status === "draft";
                        const isActive = ver.status === "active";

                        return (
                          <div
                            key={ver.id}
                            className={cn(
                              "flex flex-col justify-between gap-4 rounded-xl border p-5 sm:flex-row sm:items-center",
                              isDraft
                                ? "border-warning-border bg-warning-surface"
                                : isActive
                                  ? "border-primary bg-card"
                                  : "border-border bg-card"
                            )}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <StatusPill
                                  status={ver.status}
                                  version={ver.version_number}
                                />
                                {ver.document_code && (
                                  <span className="text-xs font-medium text-muted-foreground">
                                    {ver.document_code}
                                  </span>
                                )}
                              </div>
                              <p
                                className={cn(
                                  "font-display text-[15px] font-bold",
                                  isDraft || isActive
                                    ? "text-foreground"
                                    : "text-slate-700"
                                )}
                              >
                                Versi {ver.version_number} —{" "}
                                {isDraft
                                  ? "Draft Revisi"
                                  : isActive
                                    ? "Versi Aktif Saat Ini"
                                    : "Arsip Riwayat"}
                              </p>
                              <p className="text-xs text-slate-600">
                                Diperbarui {formatDateTimeId(ver.updated_at)}
                                {ver.updatedByName
                                  ? ` oleh ${ver.updatedByName}`
                                  : ""}
                                {ver.effective_date
                                  ? ` · Berlaku ${formatDateId(ver.effective_date)}`
                                  : ""}
                              </p>
                              {ver.change_summary && (
                                <p className="text-xs text-slate-500 italic">
                                  Catatan: {ver.change_summary}
                                </p>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {isDraft ? (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-8 px-3 text-xs"
                                    disabled={isPending}
                                    onClick={() => openEditDraft(ver)}
                                  >
                                    <Pencil className="mr-1 h-3.5 w-3.5" />
                                    Ubah
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="danger-soft"
                                    size="sm"
                                    className="h-8 px-3 text-xs"
                                    disabled={isPending}
                                    onClick={() => setDeleteDraftTarget(ver)}
                                  >
                                    <Trash2 className="mr-1 h-3.5 w-3.5" />
                                    Hapus Draft
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="h-8 px-3 text-xs"
                                    disabled={isPending}
                                    onClick={() => setPublishTarget(ver)}
                                  >
                                    <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                    Publish v{ver.version_number} Jadi Aktif
                                  </Button>
                                </>
                              ) : (
                                <Button
                                  type="button"
                                  variant={isActive ? "soft-brand" : "outline"}
                                  size="sm"
                                  className="h-8 px-3 text-xs"
                                  onClick={() => {
                                    setSelectedVersionId(ver.id);
                                    setActiveTab("detail");
                                  }}
                                >
                                  <Eye className="mr-1 h-3.5 w-3.5" />
                                  Lihat Detail
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>

      {/* Draft Create / Edit Dialog */}
      {isAdmin && selectedBundle && (
        <JdDraftDialog
          key={draftDialogState.key}
          open={draftDialogState.open}
          onOpenChange={(open) =>
            setDraftDialogState((prev) => ({ ...prev, open }))
          }
          positionId={selectedBundle.positionId}
          positionName={selectedBundle.positionName}
          editingDraft={draftDialogState.editingDraft}
          seedFromVersion={draftDialogState.seedFromVersion}
          onSaved={(message, savedId) => {
            setFeedback({ type: "success", text: message });
            if (savedId) {
              setSelectedVersionId(savedId);
            }
          }}
        />
      )}

      {/* Modal: Konfirmasi Publish Draft */}
      <Dialog
        open={Boolean(publishTarget)}
        onOpenChange={(open) => !open && setPublishTarget(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-soft text-primary">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-[17px] font-bold text-foreground">
                Publikasikan JD v{publishTarget?.version_number}?
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-5 text-slate-600">
                Draft v{publishTarget?.version_number} akan diaktifkan dalam
                satu transaksi. Jika sudah ada versi aktif sebelumnya, versi
                lama akan otomatis diarsipkan sebagai riwayat permanen.
              </DialogDescription>
            </DialogHeader>
          </div>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setPublishTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              onClick={handlePublishConfirm}
              disabled={isPending}
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ya, Publish Jadi Aktif
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal: Konfirmasi Hapus Draft */}
      <Dialog
        open={Boolean(deleteDraftTarget)}
        onOpenChange={(open) => !open && setDeleteDraftTarget(null)}
      >
        <DialogContent className="sm:max-w-[460px]">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <DialogHeader className="text-left">
              <DialogTitle className="font-display text-[17px] font-bold text-foreground">
                Konfirmasi Hapus Draft JD
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-5 text-slate-600">
                Anda yakin ingin menghapus Draft v
                {deleteDraftTarget?.version_number}? Tindakan ini tidak dapat
                dibatalkan.
              </DialogDescription>
            </DialogHeader>
          </div>
          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteDraftTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteDraftConfirm}
              disabled={isPending}
            >
              {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ya, Hapus Draft
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
