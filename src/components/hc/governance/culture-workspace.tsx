"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  Info,
  Loader2,
  Lock,
  MessageSquareText,
  PlusCircle,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import {
  createActionFromCultureCommitmentAction,
  deleteCultureCaseAction,
  deleteCultureCommitmentAction,
  deleteCultureSessionAction,
  saveCultureCaseAction,
  saveCultureCommitmentAction,
  saveCultureSessionAction,
  saveCultureSessionSectionAction,
} from "@/actions/hc-culture";
import { PageTopbar } from "@/components/layout/page-topbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatFileSize } from "@/lib/hc/evidence-rules";
import { HC_DOCUMENT_ACCEPT_ATTR } from "@/lib/hc/governance/document-file-rules";
import { printOperationalTemplatePdf } from "@/lib/hc/governance/operational-pdf";
import type {
  CultureDetailData,
  CultureListData,
} from "@/lib/queries/hc-governance-docs";
import { cn } from "@/lib/utils/cn";
import { formatDateId } from "@/lib/utils/format";
import { HcResourceWorkspace } from "./resource-workspace";
import {
  TONE_AMBER,
  TONE_BLUE,
  TONE_GRAY,
  TONE_GREEN,
  type GovernanceAttachment,
  type GovernanceColumn,
  type GovernanceField,
  type GovernanceOption,
  type GovernanceTone,
} from "./types";

type CultureTab = "info" | "cases" | "commitments" | "evaluation";

const SESSION_STATUS: Record<string, GovernanceTone> = {
  draft: { label: "Draft", className: TONE_AMBER },
  finalized: { label: "Finalized", className: TONE_GREEN },
};

const COMMITMENT_STATUS: Record<string, GovernanceTone> = {
  open: { label: "Open", className: TONE_GRAY },
  in_progress: { label: "Berjalan", className: TONE_BLUE },
  completed: { label: "Selesai", className: TONE_GREEN },
  verified: { label: "Terverifikasi", className: TONE_GREEN },
};

const REETHAU_CULTURE_VALUES = [
  "Integrity",
  "Ownership",
  "Collaboration",
  "Excellence",
  "Customer Focus",
];

const toOptions = (tones: Record<string, GovernanceTone>): GovernanceOption[] =>
  Object.entries(tones).map(([value, t]) => ({ value, label: t.label }));

export function CultureWorkspace({
  data,
  canWrite,
}: {
  data: CultureListData;
  canWrite: boolean;
}) {
  const { lookups } = data;
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

  const columns: GovernanceColumn[] = [
    { key: "session_date", label: "Tanggal", kind: "date" },
    { key: "title", label: "Sesi Budaya", className: "min-w-[240px]" },
    { key: "culture_value", label: "Nilai Budaya" },
    { key: "department_name", label: "Departemen" },
    { key: "organizer_name", label: "Fasilitator" },
    { key: "attendance", label: "Hadir", kind: "number" },
    { key: "status", label: "Status", kind: "badge", tones: SESSION_STATUS },
  ];

  const fields: GovernanceField[] = [
    { name: "title", label: "Judul Sesi", type: "text", required: true, wide: true },
    { name: "session_date", label: "Tanggal Sesi", type: "date", required: true },
    { name: "month_period", label: "Periode", type: "month", defaultValue: defaultMonth },
    { name: "department_id", label: "Departemen", type: "select", options: lookups.departments },
    { name: "organizer_profile_id", label: "Fasilitator", type: "select", options: lookups.profiles },
    { name: "category", label: "Kategori", type: "text" },
    { name: "location", label: "Lokasi", type: "text" },
    { name: "culture_value", label: "Nilai Budaya", type: "text", placeholder: "Mis. Integrity, Ownership" },
    { name: "theme_value", label: "Tema", type: "text" },
    { name: "participant_group", label: "Kelompok Peserta", type: "text" },
    { name: "attendance", label: "Jumlah Hadir", type: "number", step: "1" },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      options: toOptions(SESSION_STATUS),
      defaultValue: "draft",
    },
    { name: "behavior_focus", label: "Fokus Perilaku", type: "textarea", wide: true },
    { name: "objective", label: "Tujuan", type: "textarea", wide: true },
    { name: "summary", label: "Ringkasan", type: "textarea", wide: true },
  ];

  const draftCount = data.rows.filter((r) => r.status === "draft").length;
  const finalizedCount = data.rows.filter((r) => r.status === "finalized").length;

  return (
    <HcResourceWorkspace
      title="02 | Reethau Culture Session"
      subtitle="Dokumentasi sesi budaya kerja, studi kasus perilaku, komitmen penerapan, dan evaluasi singkat."
      entityLabel="Sesi Budaya"
      rows={data.rows}
      columns={columns}
      fields={fields}
      stats={[
        { label: "Total Sesi", value: data.rows.length },
        { label: "Draft", value: draftCount, tone: "amber" },
        { label: "Finalized", value: finalizedCount, tone: "green" },
      ]}
      exportFileName="hc-sesi-budaya"
      filters={[
        { key: "status", label: "Status", options: toOptions(SESSION_STATUS) },
        { key: "department_id", label: "Departemen", options: lookups.departments },
      ]}
      canWrite={canWrite}
      canEditRow={(row) => row.status !== "finalized"}
      canDeleteRow={(row) => row.status !== "finalized"}
      rowActions={(row) => (
        <Link
          href={`/hc/culture/${row.id}`}
          className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-primary hover:bg-secondary"
        >
          Buka Dokumen
        </Link>
      )}
      onSave={saveCultureSessionAction}
      onDelete={deleteCultureSessionAction}
    />
  );
}

export function CultureDetail({
  data,
  canWrite,
  canFinalize,
}: {
  data: CultureDetailData;
  canWrite: boolean;
  canFinalize: boolean;
}) {
  const router = useRouter();
  const { session, lookups, actionItems } = data;
  const sessionId = session.id;
  const isFinalized = session.status === "finalized";
  const editable = canWrite && !isFinalized;

  const [tab, setTab] = useState<CultureTab>("info");
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Section A state
  const [title, setTitle] = useState(String(session.title ?? ""));
  const [sessionDate, setSessionDate] = useState(String(session.session_date ?? ""));
  const [monthPeriod, setMonthPeriod] = useState(String(session.month_period ?? ""));
  const [departmentId, setDepartmentId] = useState(String(session.department_id ?? ""));
  const [organizerId, setOrganizerId] = useState(String(session.organizer_profile_id ?? ""));
  const [category, setCategory] = useState(String(session.category ?? ""));
  const [location, setLocation] = useState(String(session.location ?? ""));
  const [themeValue, setThemeValue] = useState(String(session.theme_value ?? ""));
  const [cultureValue, setCultureValue] = useState(String(session.culture_value ?? ""));
  const [behaviorFocus, setBehaviorFocus] = useState(String(session.behavior_focus ?? ""));
  const [objective, setObjective] = useState(String(session.objective ?? ""));
  const [participantGroup, setParticipantGroup] = useState(String(session.participant_group ?? ""));
  const [attendance, setAttendance] = useState(
    session.attendance == null ? "" : String(session.attendance)
  );
  const [summary, setSummary] = useState(String(session.summary ?? ""));

  // Section D state
  const [goodPoints, setGoodPoints] = useState(String(session.good_points ?? ""));
  const [improvementAreas, setImprovementAreas] = useState(
    String(session.improvement_areas ?? "")
  );
  const [nextSessionTopic, setNextSessionTopic] = useState(
    String(session.next_session_topic ?? "")
  );

  // Media attachments state
  const [mediaFiles, setMediaFiles] = useState<GovernanceAttachment[]>(data.mediaFiles);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  function saveInfoDraft() {
    setNotice(null);
    startTransition(async () => {
      const res = await saveCultureSessionSectionAction(
        sessionId,
        {
          title: title.trim(),
          session_date: sessionDate,
          month_period: monthPeriod || null,
          department_id: departmentId || null,
          organizer_profile_id: organizerId || null,
          category: category.trim() || null,
          location: location.trim() || null,
          theme_value: themeValue.trim() || null,
          culture_value: cultureValue.trim() || null,
          behavior_focus: behaviorFocus.trim() || null,
          objective: objective.trim() || null,
          participant_group: participantGroup.trim() || null,
          attendance: attendance.trim() === "" ? null : Number(attendance),
          summary: summary.trim() || null,
          status: "draft",
        },
        "Informasi Sesi"
      );
      setNotice({
        ok: res.success,
        text: (res.success ? res.message : res.error) ?? "",
      });
      if (res.success) router.refresh();
    });
  }

  function saveEvaluation(nextStatus: "draft" | "finalized") {
    if (
      nextStatus === "finalized" &&
      !window.confirm(
        "Finalisasi Culture Session ini? Dokumen akan ditandai Finalized dan terkunci."
      )
    ) {
      return;
    }
    setNotice(null);
    startTransition(async () => {
      const res = await saveCultureSessionSectionAction(
        sessionId,
        {
          good_points: goodPoints.trim() || null,
          improvement_areas: improvementAreas.trim() || null,
          next_session_topic: nextSessionTopic.trim() || null,
          status: nextStatus,
        },
        "Evaluasi Singkat Sesi"
      );
      setNotice({
        ok: res.success,
        text: (res.success ? res.message : res.error) ?? "",
      });
      if (res.success) router.refresh();
    });
  }

  async function handleUploadMedia(file: File | null) {
    if (!file) return;
    setUploadingMedia(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch(`/api/hc/culture/${sessionId}/media`, {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        error?: string;
        message?: string;
        files?: GovernanceAttachment[];
      };
      if (!res.ok) {
        setNotice({ ok: false, text: json.error ?? "Gagal mengunggah media." });
        return;
      }
      if (json.files) setMediaFiles(json.files);
      setNotice({ ok: true, text: json.message ?? "Lampiran berhasil diunggah." });
      router.refresh();
    } catch {
      setNotice({ ok: false, text: "Terjadi kesalahan jaringan saat mengunggah media." });
    } finally {
      setUploadingMedia(false);
    }
  }

  async function handleDeleteMedia(fileId: string) {
    if (!window.confirm("Hapus lampiran media ini?")) return;
    setNotice(null);
    const res = await fetch(
      `/api/hc/culture/${sessionId}/media?fileId=${encodeURIComponent(fileId)}`,
      { method: "DELETE" }
    );
    const json = (await res.json()) as {
      error?: string;
      message?: string;
      files?: GovernanceAttachment[];
    };
    if (res.ok && json.files) setMediaFiles(json.files);
    setNotice({
      ok: res.ok,
      text: (res.ok ? json.message : json.error) ?? "",
    });
    if (res.ok) router.refresh();
  }

  function handlePrintTemplate02() {
    const deptName =
      lookups.departments.find((d) => d.value === departmentId)?.label ??
      String(session.department_name ?? "-");
    const facilitatorName =
      lookups.profiles.find((p) => p.value === organizerId)?.label ??
      String(session.organizer_name ?? "-");

    printOperationalTemplatePdf({
      templateCode: "02 | REETHAU CULTURE SESSION RECORD",
      docRef: `02 | REETHAU CULTURE SESSION RECORD · ${deptName}`,
      title: `Reethau Culture Session Record — ${title}`,
      subtitle: `Departemen: ${deptName} · Status Dokumen: ${isFinalized ? "Finalized" : "Draft"}`,
      sections: [
        {
          heading: "Identitas Dokumen",
          keyValues: [
            { label: "Periode", value: monthPeriod || "-" },
            { label: "Tema / Nilai", value: themeValue || cultureValue || "-" },
            { label: "Fasilitator", value: facilitatorName },
            {
              label: "Tanggal Sesi",
              value: sessionDate ? formatDateId(sessionDate) : "-",
            },
            { label: "Lokasi", value: location || "-" },
            { label: "Status Dokumen", value: isFinalized ? "Finalized" : "Draft" },
          ],
        },
        {
          heading: "A. INFORMASI SESI",
          keyValues: [
            { label: "Tujuan Sesi", value: objective || "-" },
            { label: "Nilai Reethau Culture", value: cultureValue || "-" },
            { label: "Fokus Perilaku", value: behaviorFocus || "-" },
            { label: "Kelompok / Departemen Peserta", value: participantGroup || "-" },
            { label: "Jumlah Peserta Hadir", value: attendance || "-" },
            { label: "Ringkasan Sesi", value: summary || "-" },
          ],
        },
        {
          heading: "B. STUDI KASUS & REFLEKSI",
          headers: [
            "No.",
            "Situasi / Kasus",
            "Perilaku Diharapkan",
            "Perilaku Teramati",
            "Dampak",
            "Pembelajaran Utama",
            "Kesepakatan",
          ],
          rows: data.cases.map((c, idx) => [
            idx + 1,
            String(c.situation ?? "-"),
            String(c.expected_behavior ?? "-"),
            String(c.observed_behavior ?? "-"),
            String(c.impact ?? "-"),
            String(c.key_learning ?? "-"),
            String(c.agreement ?? "-"),
          ]),
        },
        {
          heading: "C. KOMITMEN PENERAPAN",
          headers: [
            "No.",
            "Komitmen Tindakan",
            "Nilai Budaya",
            "PIC",
            "Departemen",
            "Target Penerapan",
            "Tanggal Review",
            "Status",
          ],
          rows: data.commitments.map((c, idx) => [
            idx + 1,
            String(c.action_text ?? "-"),
            String(c.culture_value ?? "-"),
            String(c.pic_name ?? "-"),
            String(c.department_name ?? "-"),
            String(c.target_application ?? "-"),
            c.review_date ? formatDateId(String(c.review_date)) : "-",
            COMMITMENT_STATUS[String(c.status)]?.label ?? String(c.status),
          ]),
        },
        {
          heading: "D. EVALUASI SINGKAT SESI",
          keyValues: [
            { label: "Hal yang Berjalan Baik", value: goodPoints || "-" },
            { label: "Area yang Perlu Diperbaiki", value: improvementAreas || "-" },
            { label: "Tema / Kebutuhan Sesi Berikutnya", value: nextSessionTopic || "-" },
          ],
        },
      ],
      signatures: [
        { role: "Disusun oleh (Fasilitator)", name: facilitatorName !== "-" ? facilitatorName : undefined },
        { role: "Diperiksa oleh" },
        { role: "Disetujui oleh" },
      ],
    });
  }

  const caseColumns: GovernanceColumn[] = [
    { key: "situation", label: "Situasi", className: "min-w-[240px]" },
    { key: "expected_behavior", label: "Perilaku Diharapkan", className: "min-w-[180px]" },
    { key: "observed_behavior", label: "Perilaku Teramati", className: "min-w-[180px]" },
    { key: "key_learning", label: "Pembelajaran Kunci", className: "min-w-[180px]" },
  ];
  const caseFields: GovernanceField[] = [
    { name: "situation", label: "Situasi", type: "textarea", required: true, wide: true },
    { name: "expected_behavior", label: "Perilaku yang Diharapkan", type: "textarea" },
    { name: "observed_behavior", label: "Perilaku yang Teramati", type: "textarea" },
    { name: "impact", label: "Dampak", type: "textarea" },
    { name: "key_learning", label: "Pembelajaran Kunci", type: "textarea" },
    { name: "reflection_questions", label: "Pertanyaan Refleksi", type: "textarea", wide: true },
    { name: "agreement", label: "Kesepakatan", type: "textarea", wide: true },
    { name: "facilitator_notes", label: "Catatan Fasilitator", type: "textarea", wide: true },
  ];

  const commitmentColumns: GovernanceColumn[] = [
    { key: "action_text", label: "Komitmen", className: "min-w-[220px]" },
    { key: "pic_name", label: "PIC" },
    { key: "department_name", label: "Departemen" },
    { key: "linked_action_label", label: "Tautan Action Tracker", className: "min-w-[160px]" },
    { key: "review_date", label: "Review", kind: "date" },
    { key: "status", label: "Status", kind: "badge", tones: COMMITMENT_STATUS },
  ];
  const commitmentFields: GovernanceField[] = [
    { name: "action_text", label: "Komitmen", type: "textarea", required: true, wide: true },
    { name: "culture_value", label: "Nilai Budaya", type: "text" },
    { name: "pic_profile_id", label: "PIC", type: "select", options: lookups.profiles },
    { name: "department_id", label: "Departemen", type: "select", options: lookups.departments },
    {
      name: "linked_action_id",
      label: "Tautan Action Item (Opsional)",
      type: "select",
      options: actionItems,
      wide: true,
    },
    { name: "review_date", label: "Tanggal Review", type: "date" },
    {
      name: "status",
      label: "Status",
      type: "select",
      required: true,
      options: toOptions(COMMITMENT_STATUS),
      defaultValue: "open",
    },
    { name: "target_application", label: "Target Penerapan", type: "textarea", wide: true },
    { name: "evidence_indicator", label: "Indikator Bukti", type: "textarea", wide: true },
    { name: "notes", label: "Catatan", type: "textarea", wide: true },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title={title}
        subtitle={`${sessionDate ? formatDateId(sessionDate) : "-"} · ${cultureValue || "Reethau Culture Session"}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold",
                isFinalized ? TONE_GREEN : TONE_AMBER
              )}
            >
              {isFinalized && <Lock className="h-3 w-3" />}
              {isFinalized ? "Finalized" : "Draft"}
            </span>
            <Button size="sm" variant="outline" onClick={handlePrintTemplate02}>
              <Printer className="h-4 w-4" />
              Cetak PDF (02)
            </Button>
            <Link
              href="/hc/culture"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-secondary"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Semua Sesi
            </Link>
          </div>
        }
      />

      <div className="flex flex-col gap-5 p-6 xl:px-8">
        {/* 4 Document Tabs */}
        <div
          role="tablist"
          aria-label="Bagian Reethau Culture Session"
          className="inline-flex flex-wrap gap-1 self-start rounded-lg border border-border bg-card p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "info"}
            onClick={() => setTab("info")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              tab === "info"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Info className="h-3.5 w-3.5" />
            A. Informasi Sesi
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "cases"}
            onClick={() => setTab("cases")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              tab === "cases"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <BookOpen className="h-3.5 w-3.5" />
            B. Studi Kasus ({data.cases.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "commitments"}
            onClick={() => setTab("commitments")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              tab === "commitments"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            C. Komitmen ({data.commitments.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "evaluation"}
            onClick={() => setTab("evaluation")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors",
              tab === "evaluation"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            D. Evaluasi Singkat
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className={cn(
              "rounded-md border px-3 py-2 text-sm",
              notice.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            )}
          >
            {notice.text}
          </div>
        )}

        {tab === "info" && (
          <div className="space-y-6">
            <section className="space-y-5 rounded-xl border border-border bg-card p-6">
              <div>
                <h2 className="font-display text-base font-bold text-foreground">
                  A. Informasi Sesi
                </h2>
                <p className="text-xs text-muted-foreground">
                  Identitas sesi, nilai budaya Reethau, fokus perilaku, dan ringkasan pelaksanaan.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="cs-title">Judul Sesi *</Label>
                  <Input
                    id="cs-title"
                    disabled={!editable || isPending}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-date">Tanggal Sesi *</Label>
                  <Input
                    id="cs-date"
                    type="date"
                    disabled={!editable || isPending}
                    value={sessionDate}
                    onChange={(e) => setSessionDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-period">Periode Bulan</Label>
                  <Input
                    id="cs-period"
                    type="month"
                    disabled={!editable || isPending}
                    value={monthPeriod}
                    onChange={(e) => setMonthPeriod(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-dept">Departemen</Label>
                  <select
                    id="cs-dept"
                    disabled={!editable || isPending}
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:opacity-60"
                  >
                    <option value="">-</option>
                    {lookups.departments.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-org">Fasilitator</Label>
                  <select
                    id="cs-org"
                    disabled={!editable || isPending}
                    value={organizerId}
                    onChange={(e) => setOrganizerId(e.target.value)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:opacity-60"
                  >
                    <option value="">-</option>
                    {lookups.profiles.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-val">Nilai Reethau Culture</Label>
                  <Input
                    id="cs-val"
                    list="reethau-culture-values"
                    disabled={!editable || isPending}
                    placeholder="Integrity, Ownership, Collaboration..."
                    value={cultureValue}
                    onChange={(e) => setCultureValue(e.target.value)}
                  />
                  <datalist id="reethau-culture-values">
                    {(data.cultureValues.length > 0
                      ? data.cultureValues
                      : REETHAU_CULTURE_VALUES
                    ).map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-theme">Tema</Label>
                  <Input
                    id="cs-theme"
                    disabled={!editable || isPending}
                    value={themeValue}
                    onChange={(e) => setThemeValue(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-cat">Kategori</Label>
                  <Input
                    id="cs-cat"
                    disabled={!editable || isPending}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-loc">Lokasi</Label>
                  <Input
                    id="cs-loc"
                    disabled={!editable || isPending}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-group">Kelompok Peserta</Label>
                  <Input
                    id="cs-group"
                    disabled={!editable || isPending}
                    value={participantGroup}
                    onChange={(e) => setParticipantGroup(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cs-att">Jumlah Hadir</Label>
                  <Input
                    id="cs-att"
                    type="number"
                    min={0}
                    disabled={!editable || isPending}
                    value={attendance}
                    onChange={(e) => setAttendance(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="cs-behavior">Fokus Perilaku</Label>
                  <Textarea
                    id="cs-behavior"
                    rows={2}
                    disabled={!editable || isPending}
                    value={behaviorFocus}
                    onChange={(e) => setBehaviorFocus(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="cs-obj">Tujuan Sesi</Label>
                  <Textarea
                    id="cs-obj"
                    rows={2}
                    disabled={!editable || isPending}
                    value={objective}
                    onChange={(e) => setObjective(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="cs-sum">Ringkasan Sesi</Label>
                  <Textarea
                    id="cs-sum"
                    rows={3}
                    disabled={!editable || isPending}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                  />
                </div>
              </div>

              {editable && (
                <div className="flex justify-end border-t border-border pt-4">
                  <Button
                    type="button"
                    disabled={isPending}
                    onClick={saveInfoDraft}
                  >
                    {isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Save className="h-4 w-4" />
                    )}
                    Simpan Draft
                  </Button>
                </div>
              )}
            </section>

            {/* Lampiran Media Sesi */}
            <section className="space-y-3 rounded-xl border border-border bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-sm font-bold text-foreground">
                    Lampiran Media &amp; Dokumentasi Sesi
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Unggah foto dokumentasi, daftar hadir, atau materi sesi (maks 15 MB, bucket privat).
                  </p>
                </div>
                {editable && (
                  <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-secondary">
                    {uploadingMedia ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Upload className="h-4 w-4" />
                    )}
                    Unggah Media
                    <input
                      type="file"
                      className="hidden"
                      accept={HC_DOCUMENT_ACCEPT_ATTR}
                      disabled={uploadingMedia}
                      onChange={(e) => {
                        void handleUploadMedia(e.target.files?.[0] ?? null);
                        e.target.value = "";
                      }}
                    />
                  </label>
                )}
              </div>

              {mediaFiles.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Belum ada lampiran media untuk sesi ini.
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-lg border border-border">
                  {mediaFiles.map((f) => (
                    <li
                      key={f.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">
                          {f.file_name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatFileSize(f.file_size)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <a
                          href={`/api/hc/culture/${sessionId}/media?fileId=${f.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Lihat file"
                          className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                        <a
                          href={`/api/hc/culture/${sessionId}/media?fileId=${f.id}&mode=download`}
                          title="Unduh file"
                          className="inline-flex size-8 items-center justify-center rounded-md hover:bg-secondary"
                        >
                          <Download className="h-4 w-4" />
                        </a>
                        {editable && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => void handleDeleteMedia(f.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {tab === "cases" && (
          <section className="rounded-xl border border-border bg-card p-5">
            <HcResourceWorkspace
              embedded
              title="B. Studi Kasus & Refleksi"
              subtitle="Situasi, perilaku yang diharapkan vs teramati, dampak, pembelajaran utama, dan kesepakatan diskusi."
              entityLabel="Studi Kasus"
              rows={data.cases}
              columns={caseColumns}
              fields={caseFields}
              canWrite={editable}
              onSave={(values, id) =>
                saveCultureCaseAction({ ...values, session_id: sessionId }, id)
              }
              onDelete={(id) => deleteCultureCaseAction(id, sessionId)}
            />
          </section>
        )}

        {tab === "commitments" && (
          <section className="rounded-xl border border-border bg-card p-5">
            <HcResourceWorkspace
              embedded
              title="C. Komitmen Perilaku"
              subtitle="Komitmen hasil sesi beserta PIC, target penerapan, tanggal review, dan tautan opsional ke Action Tracker."
              entityLabel="Komitmen"
              rows={data.commitments}
              columns={commitmentColumns}
              fields={commitmentFields}
              filters={[
                { key: "status", label: "Status", options: toOptions(COMMITMENT_STATUS) },
              ]}
              canWrite={editable}
              rowActions={(row) =>
                editable && !row.linked_action_id ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={isPending}
                    className="h-8 px-2 text-xs text-primary hover:bg-secondary"
                    onClick={() => {
                      setNotice(null);
                      startTransition(async () => {
                        const res = await createActionFromCultureCommitmentAction(
                          row.id,
                          sessionId
                        );
                        setNotice({
                          ok: res.success,
                          text: (res.success ? res.message : res.error) ?? "",
                        });
                        if (res.success) router.refresh();
                      });
                    }}
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    Buat Action
                  </Button>
                ) : null
              }
              onSave={(values, id) =>
                saveCultureCommitmentAction({ ...values, session_id: sessionId }, id)
              }
              onDelete={(id) => deleteCultureCommitmentAction(id, sessionId)}
            />
          </section>
        )}

        {tab === "evaluation" && (
          <section className="space-y-5 rounded-xl border border-border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-foreground">
                  D. Evaluasi Singkat Sesi
                </h2>
                <p className="text-xs text-muted-foreground">
                  Refleksi penyelenggaraan sesi dan finalisasi dokumen Reethau Culture Session Record.
                </p>
              </div>
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                  isFinalized ? TONE_GREEN : TONE_AMBER
                )}
              >
                {isFinalized && <Lock className="h-3 w-3" />}
                Status: {isFinalized ? "Finalized" : "Draft"}
              </span>
            </div>

            {isFinalized && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
                <Lock className="h-4 w-4 shrink-0" />
                <span>
                  Dokumen sesi budaya ini sudah <strong>Finalized</strong> dan terkunci dari perubahan.
                </span>
              </div>
            )}

            <div className="grid gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="cs-good">Hal yang Berjalan Baik</Label>
                <Textarea
                  id="cs-good"
                  rows={3}
                  disabled={!editable || isPending}
                  value={goodPoints}
                  onChange={(e) => setGoodPoints(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cs-imp">Area yang Perlu Diperbaiki</Label>
                <Textarea
                  id="cs-imp"
                  rows={3}
                  disabled={!editable || isPending}
                  value={improvementAreas}
                  onChange={(e) => setImprovementAreas(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cs-next">Tema / Kebutuhan Sesi Berikutnya</Label>
                <Input
                  id="cs-next"
                  disabled={!editable || isPending}
                  value={nextSessionTopic}
                  onChange={(e) => setNextSessionTopic(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
              {editable && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => saveEvaluation("draft")}
                >
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  Simpan Draft
                </Button>
              )}
              {canFinalize && !isFinalized && (
                <Button
                  type="button"
                  disabled={isPending}
                  onClick={() => saveEvaluation("finalized")}
                >
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  Finalisasi Sesi
                </Button>
              )}
              {canFinalize && isFinalized && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => saveEvaluation("draft")}
                >
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RotateCcw className="h-4 w-4" />
                  )}
                  Buka Kembali ke Draft
                </Button>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
