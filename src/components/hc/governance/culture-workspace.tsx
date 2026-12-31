"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import {
  deleteCultureCaseAction,
  deleteCultureCommitmentAction,
  deleteCultureSessionAction,
  saveCultureCaseAction,
  saveCultureCommitmentAction,
  saveCultureSessionAction,
} from "@/actions/hc-culture";
import { PageTopbar } from "@/components/layout/page-topbar";
import type {
  CultureDetailData,
  CultureListData,
} from "@/lib/queries/hc-governance-docs";
import { formatDateId } from "@/lib/utils/format";
import { HcResourceWorkspace } from "./resource-workspace";
import {
  TONE_AMBER,
  TONE_BLUE,
  TONE_GRAY,
  TONE_GREEN,
  type GovernanceColumn,
  type GovernanceField,
  type GovernanceOption,
  type GovernanceTone,
} from "./types";

const SESSION_STATUS: Record<string, GovernanceTone> = {
  draft: { label: "Draft", className: TONE_AMBER },
  finalized: { label: "Final", className: TONE_GREEN },
};

const COMMITMENT_STATUS: Record<string, GovernanceTone> = {
  open: { label: "Open", className: TONE_GRAY },
  in_progress: { label: "Berjalan", className: TONE_BLUE },
  completed: { label: "Selesai", className: TONE_GREEN },
  verified: { label: "Terverifikasi", className: TONE_GREEN },
};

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
    { name: "culture_value", label: "Nilai Budaya", type: "text" },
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
    { name: "good_points", label: "Hal Baik", type: "textarea" },
    { name: "improvement_areas", label: "Area Perbaikan", type: "textarea" },
    { name: "next_session_topic", label: "Topik Sesi Berikutnya", type: "text", wide: true },
  ];

  const draftCount = data.rows.filter((r) => r.status === "draft").length;
  const finalizedCount = data.rows.filter((r) => r.status === "finalized").length;

  return (
    <HcResourceWorkspace
      title="Budaya Kerja"
      subtitle="Sesi budaya kerja, studi kasus, dan komitmen perilaku yang bisa ditinjau berkala."
      entityLabel="Sesi Budaya"
      rows={data.rows}
      columns={columns}
      fields={fields}
      stats={[
        { label: "Total Sesi", value: data.rows.length },
        { label: "Draft", value: draftCount, tone: "amber" },
        { label: "Final", value: finalizedCount, tone: "green" },
      ]}
      exportFileName="hc-sesi-budaya"
      filters={[
        { key: "status", label: "Status", options: toOptions(SESSION_STATUS) },
        { key: "department_id", label: "Departemen", options: lookups.departments },
      ]}
      canWrite={canWrite}
      rowActions={(row) => (
        <Link
          href={`/hc/culture/${row.id}`}
          className="inline-flex h-8 items-center rounded-md px-2 text-xs font-medium text-primary hover:bg-secondary"
        >
          Kasus & Komitmen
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
}: {
  data: CultureDetailData;
  canWrite: boolean;
}) {
  const { session, lookups } = data;
  const sessionId = session.id;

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
    { key: "action_text", label: "Komitmen", className: "min-w-[240px]" },
    { key: "pic_name", label: "PIC" },
    { key: "department_name", label: "Departemen" },
    { key: "review_date", label: "Review", kind: "date" },
    { key: "status", label: "Status", kind: "badge", tones: COMMITMENT_STATUS },
  ];
  const commitmentFields: GovernanceField[] = [
    { name: "action_text", label: "Komitmen", type: "textarea", required: true, wide: true },
    { name: "culture_value", label: "Nilai Budaya", type: "text" },
    { name: "pic_profile_id", label: "PIC", type: "select", options: lookups.profiles },
    { name: "department_id", label: "Departemen", type: "select", options: lookups.departments },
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
        title={String(session.title)}
        subtitle={`${formatDateId(String(session.session_date))} · ${session.culture_value ?? "Budaya kerja"}`}
        actions={
          <Link
            href="/hc/culture"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground hover:bg-secondary"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Semua Sesi
          </Link>
        }
      />
      <div className="flex flex-col gap-8 p-6 xl:px-8">
        {(session.objective || session.summary) && (
          <section className="space-y-2 rounded-lg border border-border bg-card p-4 text-sm">
            {session.objective && (
              <p><strong>Tujuan:</strong> {session.objective}</p>
            )}
            {session.summary && (
              <p><strong>Ringkasan:</strong> {session.summary}</p>
            )}
          </section>
        )}

        <HcResourceWorkspace
          embedded
          title="Studi Kasus"
          subtitle="Situasi, perilaku yang diharapkan vs teramati, dan pembelajaran."
          entityLabel="Studi Kasus"
          rows={data.cases}
          columns={caseColumns}
          fields={caseFields}
          canWrite={canWrite}
          onSave={(values, id) =>
            saveCultureCaseAction({ ...values, session_id: sessionId }, id)
          }
          onDelete={(id) => deleteCultureCaseAction(id, sessionId)}
        />

        <HcResourceWorkspace
          embedded
          title="Komitmen Perilaku"
          subtitle="Komitmen hasil sesi beserta PIC, tanggal review, dan indikator bukti."
          entityLabel="Komitmen"
          rows={data.commitments}
          columns={commitmentColumns}
          fields={commitmentFields}
          canWrite={canWrite}
          onSave={(values, id) =>
            saveCultureCommitmentAction({ ...values, session_id: sessionId }, id)
          }
          onDelete={(id) => deleteCultureCommitmentAction(id, sessionId)}
        />
      </div>
    </div>
  );
}
