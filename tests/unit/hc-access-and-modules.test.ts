import { describe, expect, it } from "vitest";
import {
  getEffectiveHcRole,
  hasHcAccess,
  isHcHeadAccess,
  isHcValidatorAccess,
} from "@/lib/auth/roles";
import {
  getAccessibleModules,
  getModuleByPathname,
  getModuleDefinition,
} from "@/lib/modules/registry";
import {
  createUserSchema,
  updateUserHcRoleSchema,
} from "@/lib/validators/users";
import type { AuthenticatedUser } from "@/types/domain";

function makeUser(overrides: Partial<AuthenticatedUser>): AuthenticatedUser {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    email: "user@reethau.com",
    fullName: "Test User",
    role: "user",
    hcRole: null,
    ...overrides,
  };
}

describe("HC role access helpers", () => {
  it("grants full HC Head access automatically to superadmin even when hcRole is null", () => {
    expect(getEffectiveHcRole("superadmin", null)).toBe("hc_head");
    expect(hasHcAccess("superadmin", null)).toBe(true);
    expect(isHcHeadAccess("superadmin", null)).toBe(true);
    expect(isHcValidatorAccess("superadmin", null)).toBe(true);
  });

  it("denies HC access to non-HC users regardless of SO & JD role", () => {
    for (const role of ["admin_od", "leader_approval", "user"] as const) {
      expect(getEffectiveHcRole(role, null)).toBeNull();
      expect(hasHcAccess(role, null)).toBe(false);
      expect(isHcHeadAccess(role, null)).toBe(false);
      expect(isHcValidatorAccess(role, null)).toBe(false);
    }
  });

  it("differentiates hc_head, hc_supervisor, and hc_pic permissions", () => {
    expect(hasHcAccess("user", "hc_pic")).toBe(true);
    expect(isHcValidatorAccess("user", "hc_pic")).toBe(false);
    expect(isHcHeadAccess("user", "hc_pic")).toBe(false);

    expect(hasHcAccess("user", "hc_supervisor")).toBe(true);
    expect(isHcValidatorAccess("user", "hc_supervisor")).toBe(true);
    expect(isHcHeadAccess("user", "hc_supervisor")).toBe(false);

    expect(hasHcAccess("user", "hc_head")).toBe(true);
    expect(isHcValidatorAccess("user", "hc_head")).toBe(true);
    expect(isHcHeadAccess("user", "hc_head")).toBe(true);
  });
});

describe("Module registry and navigation isolation", () => {
  it("exposes only SO & JD to non-HC users", () => {
    const nonHc = makeUser({ role: "admin_od", hcRole: null });
    const modules = getAccessibleModules(nonHc);
    expect(modules.map((m) => m.id)).toEqual(["so-jd"]);
  });

  it("exposes both SO & JD and HC Planning to HC members and superadmin", () => {
    const pic = makeUser({ role: "user", hcRole: "hc_pic" });
    const superadmin = makeUser({ role: "superadmin", hcRole: null });

    expect(getAccessibleModules(pic).map((m) => m.id)).toEqual([
      "so-jd",
      "hc-planning",
    ]);
    expect(getAccessibleModules(superadmin).map((m) => m.id)).toEqual([
      "so-jd",
      "hc-planning",
    ]);
  });

  it("tailors HC sidebar navigation items by HC role", () => {
    const hcModule = getModuleDefinition("hc-planning");

    const picHrefs = hcModule
      .getNavGroups(makeUser({ hcRole: "hc_pic" }))
      .flatMap((g) => g.items.map((i) => i.href));
    expect(picHrefs).toContain("/hc");
    expect(picHrefs).not.toContain("/hc/validations");
    expect(picHrefs).not.toContain("/hc/settings");

    const supHrefs = hcModule
      .getNavGroups(makeUser({ hcRole: "hc_supervisor" }))
      .flatMap((g) => g.items.map((i) => i.href));
    expect(supHrefs).toContain("/hc/validations");
    expect(supHrefs).not.toContain("/hc/settings");

    const headHrefs = hcModule
      .getNavGroups(makeUser({ hcRole: "hc_head" }))
      .flatMap((g) => g.items.map((i) => i.href));
    expect(headHrefs).toContain("/hc/validations");
    expect(headHrefs).toContain("/hc/settings");
  });

  it("resolves active module from pathname", () => {
    expect(getModuleByPathname("/")).toBe("so-jd");
    expect(getModuleByPathname("/departments")).toBe("so-jd");
    expect(getModuleByPathname("/hc")).toBe("hc-planning");
    expect(getModuleByPathname("/hc/planning")).toBe("hc-planning");
  });
});

describe("User HC role validators", () => {
  it("defaults hcRole to none on createUserSchema when omitted", () => {
    const parsed = createUserSchema.parse({
      email: "staff@reethau.com",
      fullName: "Staff HC",
      password: "password123",
      role: "user",
    });
    expect(parsed.hcRole).toBe("none");
  });

  it("validates updateUserHcRoleSchema options", () => {
    const ok = updateUserHcRoleSchema.safeParse({
      userId: "00000000-0000-4000-8000-000000000001",
      hcRole: "hc_supervisor",
    });
    expect(ok.success).toBe(true);

    const bad = updateUserHcRoleSchema.safeParse({
      userId: "00000000-0000-4000-8000-000000000001",
      hcRole: "invalid_role",
    });
    expect(bad.success).toBe(false);
  });
});
