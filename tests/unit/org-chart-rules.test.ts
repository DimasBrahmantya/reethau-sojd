import { describe, expect, it } from "vitest";
import { computeOrgChartLayout, getOrgNodeDimensions } from "@/lib/org-chart/layout";
import { buildOrgChartTree } from "@/lib/org-chart/tree";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
} from "@/lib/org-chart/types";

const DEPTS: OrgChartDepartmentItem[] = [
  { id: "d-dir", name: "Direksi" },
  { id: "d-ops", name: "Operasional" },
  { id: "d-fin", name: "Keuangan" },
];

function makePos(
  overrides: Partial<OrgChartPositionItem> & {
    positionId: string;
    positionName: string;
  }
): OrgChartPositionItem {
  const holders = overrides.holderNames ?? [];
  return {
    departmentId: "d-ops",
    departmentName: "Operasional",
    parentPositionId: null,
    level: 2,
    sortOrder: 0,
    holderNames: holders,
    isVacant: holders.length === 0,
    activeJdVersion: 1,
    activeJdCode: "JD-001",
    draftJdVersion: null,
    ...overrides,
  };
}

describe("Org Chart Tree Business Rules", () => {
  it("handles empty position list gracefully", () => {
    const result = buildOrgChartTree([], DEPTS);
    expect(result.roots).toHaveLength(0);
    expect(result.flatNodes).toHaveLength(0);
    expect(result.edges).toHaveLength(0);
    expect(result.hasErrors).toBe(false);
    expect(result.stats.total).toBe(0);
  });

  it("builds deterministic hierarchy sorted by sortOrder then Indonesian locale name", () => {
    const positions = [
      makePos({
        positionId: "p-root",
        positionName: "Direktur Utama",
        departmentId: "d-dir",
        departmentName: "Direksi",
        parentPositionId: null,
        sortOrder: 0,
        holderNames: ["Hendri Wijaya"],
      }),
      makePos({
        positionId: "p-b",
        positionName: "Manajer Operasional",
        parentPositionId: "p-root",
        sortOrder: 2,
        holderNames: ["Siti Rahma"],
      }),
      makePos({
        positionId: "p-a",
        positionName: "Manajer Keuangan",
        departmentId: "d-fin",
        departmentName: "Keuangan",
        parentPositionId: "p-root",
        sortOrder: 1,
        holderNames: [],
      }),
      makePos({
        positionId: "p-c",
        positionName: "Supervisor Lapangan",
        parentPositionId: "p-b",
        sortOrder: 1,
        holderNames: ["Agus", "Dina"],
      }),
    ];

    const result = buildOrgChartTree(positions, DEPTS);
    expect(result.hasErrors).toBe(false);
    expect(result.hasWarnings).toBe(false);
    expect(result.roots).toHaveLength(1);
    expect(result.roots[0].children.map((c) => c.item.positionId)).toEqual([
      "p-a",
      "p-b",
    ]);
    expect(result.edges).toHaveLength(3);
    expect(result.stats).toEqual({
      total: 4,
      filled: 3,
      vacant: 1,
      rootCount: 1,
      maxDepth: 2,
    });
  });

  it("detects SELF_PARENT, ORPHAN_PARENT, INVALID_DEPARTMENT, and CYCLE errors", () => {
    const positions = [
      makePos({
        positionId: "p-self",
        positionName: "Jabatan Self",
        parentPositionId: "p-self",
      }),
      makePos({
        positionId: "p-orphan",
        positionName: "Jabatan Orphan",
        parentPositionId: "missing-parent",
        departmentId: "missing-dept",
        departmentName: null,
      }),
      makePos({
        positionId: "p-cyc-1",
        positionName: "Siklus A",
        parentPositionId: "p-cyc-2",
      }),
      makePos({
        positionId: "p-cyc-2",
        positionName: "Siklus B",
        parentPositionId: "p-cyc-1",
      }),
    ];

    const result = buildOrgChartTree(positions, DEPTS);
    const codes = new Set(result.issues.map((i) => i.code));

    expect(result.hasErrors).toBe(true);
    expect(codes.has("NO_ROOT")).toBe(true);
    expect(codes.has("SELF_PARENT")).toBe(true);
    expect(codes.has("ORPHAN_PARENT")).toBe(true);
    expect(codes.has("INVALID_DEPARTMENT")).toBe(true);
    expect(codes.has("CYCLE")).toBe(true);
    // Must still return an acyclic renderable graph for every position
    expect(result.flatNodes).toHaveLength(4);
  });

  it("emits MULTIPLE_ROOTS warning when more than one root exists", () => {
    const positions = [
      makePos({ positionId: "r1", positionName: "Direktur Utama", parentPositionId: null }),
      makePos({ positionId: "r2", positionName: "Komisaris", parentPositionId: null }),
    ];

    const result = buildOrgChartTree(positions, DEPTS);
    expect(result.hasErrors).toBe(false);
    expect(result.hasWarnings).toBe(true);
    expect(result.issues.some((i) => i.code === "MULTIPLE_ROOTS")).toBe(true);
  });
});

describe("Dagre Org Chart Layout", () => {
  it("computes positive coordinates in both TB and LR orientations and expands height for multiple holders", () => {
    const positions = [
      makePos({
        positionId: "r",
        positionName: "Direktur Utama",
        departmentId: "d-dir",
        departmentName: "Direksi",
        parentPositionId: null,
        holderNames: ["A", "B", "C"],
      }),
      makePos({
        positionId: "c1",
        positionName: "Manajer Ops",
        parentPositionId: "r",
        holderNames: ["D"],
      }),
      makePos({
        positionId: "c2",
        positionName: "Manajer Fin",
        parentPositionId: "r",
        holderNames: [],
      }),
    ];

    const tree = buildOrgChartTree(positions, DEPTS);
    const rootDim = getOrgNodeDimensions(tree.roots[0]);
    expect(rootDim.width).toBe(256);
    expect(rootDim.height).toBeGreaterThan(108); // expanded for 3 holders

    const tb = computeOrgChartLayout(tree, { rankdir: "TB" });
    expect(tb.nodes).toHaveLength(3);
    expect(tb.width).toBeGreaterThan(0);
    expect(tb.height).toBeGreaterThan(0);

    const rootTb = tb.nodes.find((n) => n.id === "r")!;
    const childTb = tb.nodes.find((n) => n.id === "c1")!;
    expect(childTb.y).toBeGreaterThan(rootTb.y);

    const lr = computeOrgChartLayout(tree, { rankdir: "LR" });
    const rootLr = lr.nodes.find((n) => n.id === "r")!;
    const childLr = lr.nodes.find((n) => n.id === "c1")!;
    expect(childLr.x).toBeGreaterThan(rootLr.x);
  });
});
