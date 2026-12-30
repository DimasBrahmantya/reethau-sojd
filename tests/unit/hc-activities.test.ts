import { describe, expect, it } from "vitest";
import {
  calculateBudgetVariance,
  calculateWeightedProgramProgress,
  canSubmitActivityProgress,
  canValidateActivityUpdate,
} from "@/lib/hc/activity-rules";
import {
  buildEvidenceStoragePath,
  HC_EVIDENCE_MAX_BYTES,
  isPreviewableEvidence,
  sanitizeEvidenceFileName,
  validateEvidenceFileMeta,
  verifyEvidenceMagicBytes,
} from "@/lib/hc/evidence-rules";
import { getModuleDefinition } from "@/lib/modules/registry";
import {
  submitActivityProgressSchema,
  validateActivityUpdateSchema,
} from "@/lib/validators/hc-activities";
import type { AuthenticatedUser } from "@/types/domain";

const UUID_1 = "00000000-0000-4000-8000-000000000001";
const UUID_2 = "00000000-0000-4000-8000-000000000002";

describe("HC Phase 3 — Activity execution & validation rules", () => {
  it("allows only the assigned PIC to submit progress when activity is not pending or completed", () => {
    expect(
      canSubmitActivityProgress({
        picProfileId: UUID_1,
        status: "not_started",
        currentUserId: UUID_1,
      }).allowed
    ).toBe(true);

    expect(
      canSubmitActivityProgress({
        picProfileId: UUID_1,
        status: "in_progress",
        currentUserId: UUID_1,
      }).allowed
    ).toBe(true);

    expect(
      canSubmitActivityProgress({
        picProfileId: UUID_1,
        status: "needs_correction",
        currentUserId: UUID_1,
      }).allowed
    ).toBe(true);

    // Different user blocked
    expect(
      canSubmitActivityProgress({
        picProfileId: UUID_1,
        status: "in_progress",
        currentUserId: UUID_2,
      }).allowed
    ).toBe(false);

    // Unassigned activity blocked
    expect(
      canSubmitActivityProgress({
        picProfileId: null,
        status: "not_started",
        currentUserId: UUID_1,
      }).allowed
    ).toBe(false);

    // Already waiting validation or completed blocked
    expect(
      canSubmitActivityProgress({
        picProfileId: UUID_1,
        status: "submitted_for_validation",
        currentUserId: UUID_1,
      }).allowed
    ).toBe(false);

    expect(
      canSubmitActivityProgress({
        picProfileId: UUID_1,
        status: "completed",
        currentUserId: UUID_1,
      }).allowed
    ).toBe(false);
  });

  it("allows only validators to validate pending activity updates", () => {
    expect(
      canValidateActivityUpdate({
        validationStatus: "pending",
        isValidator: true,
      })
    ).toBe(true);
    expect(
      canValidateActivityUpdate({
        validationStatus: "pending",
        isValidator: false,
      })
    ).toBe(false);
    expect(
      canValidateActivityUpdate({
        validationStatus: "approved",
        isValidator: true,
      })
    ).toBe(false);
    expect(
      canValidateActivityUpdate({
        validationStatus: "returned",
        isValidator: true,
      })
    ).toBe(false);
  });

  it("calculates budget variance and weighted program progress accurately", () => {
    const under = calculateBudgetVariance(10_000_000, 7_500_000);
    expect(under.diff).toBe(-2_500_000);
    expect(under.utilizationPct).toBe(75);
    expect(under.isOverBudget).toBe(false);

    const over = calculateBudgetVariance(10_000_000, 12_500_000);
    expect(over.diff).toBe(2_500_000);
    expect(over.utilizationPct).toBe(125);
    expect(over.isOverBudget).toBe(true);

    // Weighted progress mirror of SQL recalculate_hc_program_rollups
    expect(
      calculateWeightedProgramProgress([
        { progress_pct: 100, weight: 2 },
        { progress_pct: 50, weight: 1 },
        { progress_pct: 0, weight: 1 },
      ])
    ).toBe(62.5);

    expect(calculateWeightedProgramProgress([])).toBe(0);
  });
});

describe("HC Phase 3 — Evidence file validation & magic bytes", () => {
  it("accepts valid Photo (JPG/PNG/WEBP), PDF, and Excel (XLSX/XLS) up to 10 MB", () => {
    const validCases = [
      { fileName: "foto.jpg", fileType: "image/jpeg", fileSize: 1024 },
      { fileName: "foto.jpeg", fileType: "image/jpeg", fileSize: HC_EVIDENCE_MAX_BYTES },
      { fileName: "bukti.png", fileType: "image/png", fileSize: 2048 },
      { fileName: "capture.webp", fileType: "image/webp", fileSize: 4096 },
      { fileName: "laporan.pdf", fileType: "application/pdf", fileSize: 500_000 },
      {
        fileName: "realisasi.xlsx",
        fileType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        fileSize: 80_000,
      },
      {
        fileName: "rekapan.xls",
        fileType: "application/vnd.ms-excel",
        fileSize: 40_000,
      },
    ];

    for (const c of validCases) {
      const res = validateEvidenceFileMeta(c);
      expect(res.valid).toBe(true);
    }
  });

  it("rejects empty files, files over 10 MB, disallowed MIME types, and mismatched extensions", () => {
    expect(
      validateEvidenceFileMeta({
        fileName: "kosong.pdf",
        fileType: "application/pdf",
        fileSize: 0,
      }).valid
    ).toBe(false);

    expect(
      validateEvidenceFileMeta({
        fileName: "besar.pdf",
        fileType: "application/pdf",
        fileSize: HC_EVIDENCE_MAX_BYTES + 1,
      }).valid
    ).toBe(false);

    expect(
      validateEvidenceFileMeta({
        fileName: "script.exe",
        fileType: "application/x-msdownload",
        fileSize: 1000,
      }).valid
    ).toBe(false);

    expect(
      validateEvidenceFileMeta({
        fileName: "dokumen.docx",
        fileType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        fileSize: 1000,
      }).valid
    ).toBe(false);

    // Extension mismatch (PDF mime with .png filename)
    expect(
      validateEvidenceFileMeta({
        fileName: "spoof.png",
        fileType: "application/pdf",
        fileSize: 1000,
      }).valid
    ).toBe(false);
  });

  it("verifies magic bytes for supported formats and rejects spoofed content", () => {
    expect(
      verifyEvidenceMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")
    ).toBe(true);
    expect(
      verifyEvidenceMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), "image/png")
    ).toBe(true);
    expect(
      verifyEvidenceMagicBytes(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
        "image/webp"
      )
    ).toBe(true);
    expect(
      verifyEvidenceMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), "application/pdf")
    ).toBe(true);
    expect(
      verifyEvidenceMagicBytes(
        new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      )
    ).toBe(true);
    expect(
      verifyEvidenceMagicBytes(
        new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]),
        "application/vnd.ms-excel"
      )
    ).toBe(true);

    // Plain text masquerading as PDF
    expect(
      verifyEvidenceMagicBytes(new Uint8Array([0x48, 0x65, 0x6c, 0x6c]), "application/pdf")
    ).toBe(false);
  });

  it("sanitizes storage paths and classifies previewable types", () => {
    expect(sanitizeEvidenceFileName("../../evil name (1).pdf")).toBe(
      "evil_name_1.pdf"
    );
    expect(
      buildEvidenceStoragePath({
        activityId: UUID_1,
        activityUpdateId: UUID_2,
        fileName: "Laporan Q1.xlsx",
        uniqueToken: "abc123",
      })
    ).toBe(`activities/${UUID_1}/${UUID_2}/abc123-Laporan_Q1.xlsx`);

    expect(isPreviewableEvidence("image/png")).toBe(true);
    expect(isPreviewableEvidence("application/pdf")).toBe(true);
    expect(
      isPreviewableEvidence(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      )
    ).toBe(false);
  });
});

describe("HC Phase 3 — Zod validators & module registry", () => {
  it("validates progress submission inputs strictly", () => {
    expect(
      submitActivityProgressSchema.safeParse({
        activityId: UUID_1,
        reportedProgressPct: 75,
        reportedBudgetActual: 5_000_000,
        progressNote: "Pelatihan batch 1 selesai dilaksanakan.",
      }).success
    ).toBe(true);

    expect(
      submitActivityProgressSchema.safeParse({
        activityId: UUID_1,
        reportedProgressPct: 120,
        reportedBudgetActual: 0,
        progressNote: "Over 100%",
      }).success
    ).toBe(false);

    expect(
      submitActivityProgressSchema.safeParse({
        activityId: UUID_1,
        reportedProgressPct: 50,
        reportedBudgetActual: -100,
        progressNote: "Negative budget",
      }).success
    ).toBe(false);
  });

  it("requires correction note when returning update, allows empty note on approve", () => {
    expect(
      validateActivityUpdateSchema.safeParse({
        updateId: UUID_1,
        decision: "approved",
      }).success
    ).toBe(true);

    expect(
      validateActivityUpdateSchema.safeParse({
        updateId: UUID_1,
        decision: "returned",
        validationNote: "",
      }).success
    ).toBe(false);

    expect(
      validateActivityUpdateSchema.safeParse({
        updateId: UUID_1,
        decision: "returned",
        validationNote: "Mohon lampirkan daftar hadir peserta dalam PDF.",
      }).success
    ).toBe(true);
  });

  it("marks /hc/activities and /hc/validations as implemented in module registry", () => {
    const hcModule = getModuleDefinition("hc-planning");
    const validatorUser: AuthenticatedUser = {
      id: UUID_1,
      email: "sup@reethau.com",
      fullName: "HC Supervisor",
      role: "user",
      hcRole: "hc_supervisor",
    };

    const items = hcModule.getNavGroups(validatorUser).flatMap((g) => g.items);
    const activitiesItem = items.find((i) => i.href === "/hc/activities");
    const validationsItem = items.find((i) => i.href === "/hc/validations");

    expect(activitiesItem?.implemented).toBe(true);
    expect(validationsItem?.implemented).toBe(true);
  });
});