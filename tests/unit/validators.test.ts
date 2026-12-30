import { describe, expect, it } from "vitest";
import {
  createDepartmentSchema,
  deleteDepartmentSchema,
  updateDepartmentSchema,
} from "@/lib/validators/departments";
import {
  exportRequestSchema,
  updateCompanySettingsSchema,
} from "@/lib/validators/export";
import {
  createJobDescriptionDraftSchema,
  updateJobDescriptionDraftSchema,
} from "@/lib/validators/job-descriptions";
import {
  createEmployeeSchema,
  createPositionSchema,
  reparentPositionSchema,
  swapPositionOrderSchema,
  updatePositionSchema,
} from "@/lib/validators/positions";
import {
  createUserSchema,
  resetUserPasswordSchema,
  updateUserRoleSchema,
} from "@/lib/validators/users";

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";

describe("Department Validators", () => {
  it("accepts valid department and trims whitespace", () => {
    const res = createDepartmentSchema.safeParse({
      name: "  Operasional  ",
      description: "  Mengelola operasional pembangkit  ",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.name).toBe("Operasional");
      expect(res.data.description).toBe("Mengelola operasional pembangkit");
    }
  });

  it("normalizes empty description to null", () => {
    const res = createDepartmentSchema.safeParse({
      name: "Keuangan",
      description: "   ",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.description).toBeNull();
    }
  });

  it("rejects too-short department name and invalid UUID on update/delete", () => {
    expect(createDepartmentSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(
      updateDepartmentSchema.safeParse({ id: "not-a-uuid", name: "HRGA" }).success
    ).toBe(false);
    expect(deleteDepartmentSchema.safeParse({ id: "123" }).success).toBe(false);
  });
});

describe("Position & Employee Validators", () => {
  it("coerces empty parentPositionId to null and parses numeric strings", () => {
    const res = createPositionSchema.safeParse({
      name: "Direktur Utama",
      departmentId: VALID_UUID_1,
      parentPositionId: "",
      level: "1",
      sortOrder: "10",
      holderNames: ["  Budi Santoso  "],
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.parentPositionId).toBeNull();
      expect(res.data.level).toBe(1);
      expect(res.data.sortOrder).toBe(10);
      expect(res.data.holderNames).toEqual(["Budi Santoso"]);
    }
  });

  it("rejects out-of-range level, negative sortOrder, and invalid UUIDs", () => {
    expect(
      createPositionSchema.safeParse({
        name: "Manajer",
        departmentId: VALID_UUID_1,
        level: 0,
        sortOrder: 0,
      }).success
    ).toBe(false);

    expect(
      createPositionSchema.safeParse({
        name: "Manajer",
        departmentId: VALID_UUID_1,
        level: 2,
        sortOrder: -1,
      }).success
    ).toBe(false);

    expect(
      updatePositionSchema.safeParse({
        id: VALID_UUID_1,
        name: "Manajer",
        departmentId: "invalid",
        parentPositionId: "bad-parent",
        level: 2,
        sortOrder: 1,
      }).success
    ).toBe(false);
  });

  it("validates employee, reparent, and swap schemas", () => {
    expect(
      createEmployeeSchema.safeParse({
        positionId: VALID_UUID_1,
        fullName: "Andi Pratama",
      }).success
    ).toBe(true);

    expect(
      reparentPositionSchema.safeParse({
        id: VALID_UUID_1,
        parentPositionId: null,
      }).success
    ).toBe(true);

    expect(
      swapPositionOrderSchema.safeParse({
        sourceId: VALID_UUID_1,
        targetId: VALID_UUID_2,
      }).success
    ).toBe(true);
  });
});

describe("Job Description Validators", () => {
  const validPayload = {
    positionId: VALID_UUID_1,
    jobPurpose: "Memimpin seluruh kegiatan operasional pembangkit secara aman dan efisien.",
    responsibilities: ["Menyusun rencana kerja tahunan", "  "],
    authorities: ["Menyetujui anggaran operasional rutin"],
    qualifications: ["S1 Teknik Elektro / Mesin"],
    workRelationships: {
      internal: ["Direksi", ""],
      external: ["PLN", "Vendor Pemeliharaan"],
    },
    performanceIndicators: ["Availability pembangkit >= 95%"],
    documentCode: "JD-OPS-001",
    effectiveDate: "2026-01-01",
  };

  it("cleans blank items and accepts valid JD draft payload", () => {
    const res = createJobDescriptionDraftSchema.safeParse(validPayload);
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.responsibilities).toEqual(["Menyusun rencana kerja tahunan"]);
      expect(res.data.workRelationships.internal).toEqual(["Direksi"]);
    }
  });

  it("accepts structured Mercer IPE JD fields and normalizes empty profile to null", () => {
    const res = createJobDescriptionDraftSchema.safeParse({
      ...validPayload,
      responsibilities: [
        {
          area: "Operasi Pembangkit",
          description: "Memastikan keandalan operasi harian",
          output: "Availability >= 95%",
        },
        { area: "", description: "Tugas rutin tanpa area", output: "" },
      ],
      keyChallenges: ["Optimalisasi biaya pemeliharaan tanpa menurunkan K3", "  "],
      workRelationships: {
        internal: [{ party: "Direksi", purpose: "Pelaporan strategis bulanan" }],
        external: [{ party: "PLN", purpose: "Koordinasi jaringan & PPA" }],
      },
      workingConditions: "70% kantor, 30% kunjungan lapangan ke site.",
      mercerIpeProfile: {
        positionClass: "PC 52",
        impact: "Operational — berdampak langsung pada kinerja divisi",
        communication: "Influence — negosiasi lintas divisi & mitra",
        innovation: "Improve — perbaikan prosedur operasi",
        knowledge: "Specialized + Team Management",
        risk: "Moderate — paparan area pembangkit",
      },
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.responsibilities).toEqual([
        {
          area: "Operasi Pembangkit",
          description: "Memastikan keandalan operasi harian",
          output: "Availability >= 95%",
        },
        "Tugas rutin tanpa area",
      ]);
      expect(res.data.keyChallenges).toEqual([
        "Optimalisasi biaya pemeliharaan tanpa menurunkan K3",
      ]);
      expect(res.data.mercerIpeProfile?.positionClass).toBe("PC 52");
    }

    const emptyIpe = createJobDescriptionDraftSchema.safeParse({
      ...validPayload,
      mercerIpeProfile: {
        positionClass: "  ",
        impact: "",
        communication: "",
        innovation: "",
        knowledge: "",
        risk: "",
      },
    });
    expect(emptyIpe.success).toBe(true);
    if (emptyIpe.success) {
      expect(emptyIpe.data.mercerIpeProfile).toBeNull();
    }
  });

  it("rejects empty mandatory lists and invalid date format", () => {
    expect(
      createJobDescriptionDraftSchema.safeParse({
        ...validPayload,
        responsibilities: ["   "],
      }).success
    ).toBe(false);

    expect(
      createJobDescriptionDraftSchema.safeParse({
        ...validPayload,
        effectiveDate: "01-01-2026",
      }).success
    ).toBe(false);

    expect(
      updateJobDescriptionDraftSchema.safeParse({
        ...validPayload,
        id: "invalid",
      }).success
    ).toBe(false);
  });
});

describe("User & Role Validators", () => {
  it("normalizes email to lowercase and enforces 4-role enum", () => {
    const res = createUserSchema.safeParse({
      email: "  Admin.Test@Reethau.COM ",
      fullName: "Admin Uji",
      password: "Password123",
      role: "superadmin",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.email).toBe("admin.test@reethau.com");
    }

    for (const validRole of [
      "superadmin",
      "admin_od",
      "leader_approval",
      "user",
    ]) {
      expect(
        updateUserRoleSchema.safeParse({ userId: VALID_UUID_1, role: validRole })
          .success
      ).toBe(true);
    }

    expect(
      updateUserRoleSchema.safeParse({ userId: VALID_UUID_1, role: "admin" })
        .success
    ).toBe(false);

    expect(
      resetUserPasswordSchema.safeParse({ userId: VALID_UUID_1, newPassword: "123" })
        .success
    ).toBe(false);
  });
});

describe("Export & Branding Validators", () => {
  it("accepts valid export requests and applies defaults", () => {
    const res = exportRequestSchema.safeParse({
      type: "so",
      format: "pdf",
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.showHolders).toBe(true);
      expect(res.data.includeSignatures).toBe(true);
      expect(res.data.rankdir).toBe("TB");
    }

    expect(
      exportRequestSchema.safeParse({
        type: "jd",
        format: "xlsx",
        positionId: "all",
      }).success
    ).toBe(true);

    expect(
      exportRequestSchema.safeParse({
        type: "bundle",
        format: "csv",
      }).success
    ).toBe(false);
  });

  it("validates hex primary color and optional signatories in company settings", () => {
    const ok = updateCompanySettingsSchema.safeParse({
      companyName: "PT Reethau Cipta Energi",
      address: "Jl. Darmawangsa Raya No. 8",
      primaryColor: "#007643",
      preparedBy: "HRGA Manager",
      reviewedBy: "",
      approvedBy: "Direktur Utama",
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.reviewedBy).toBeNull();
    }

    const badColor = updateCompanySettingsSchema.safeParse({
      companyName: "PT Reethau Cipta Energi",
      primaryColor: "green",
    });
    expect(badColor.success).toBe(false);
  });
});
