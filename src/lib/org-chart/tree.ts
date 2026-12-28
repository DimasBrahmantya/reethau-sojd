import type {
  OrgChartBuildResult,
  OrgChartDepartmentItem,
  OrgChartGraphEdge,
  OrgChartIssueCode,
  OrgChartPositionItem,
  OrgChartTreeNode,
  OrgChartValidationIssue,
} from "./types";

function comparePositions(
  a: OrgChartPositionItem,
  b: OrgChartPositionItem
): number {
  if (a.sortOrder !== b.sortOrder) {
    return a.sortOrder - b.sortOrder;
  }
  return a.positionName.localeCompare(b.positionName, "id", {
    sensitivity: "base",
  });
}

/**
 * Builds a validated hierarchy tree from flat positions and departments.
 * Detects invalid structures (self-parent, orphan parent, cycles, missing
 * department, missing root, and multiple root nodes without parent) while
 * still returning an acyclic graph safe for dagre layout and rendering.
 */
export function buildOrgChartTree(
  positions: OrgChartPositionItem[],
  departments: OrgChartDepartmentItem[]
): OrgChartBuildResult {
  const issues: OrgChartValidationIssue[] = [];
  const nodeIssueCodes = new Map<string, Set<OrgChartIssueCode>>();

  const addNodeIssue = (
    positionId: string | null,
    issue: OrgChartValidationIssue
  ) => {
    issues.push(issue);
    if (positionId) {
      const set = nodeIssueCodes.get(positionId) ?? new Set<OrgChartIssueCode>();
      set.add(issue.code);
      nodeIssueCodes.set(positionId, set);
    }
  };

  if (positions.length === 0) {
    return {
      roots: [],
      flatNodes: [],
      edges: [],
      issues: [],
      hasErrors: false,
      hasWarnings: false,
      stats: {
        total: 0,
        filled: 0,
        vacant: 0,
        rootCount: 0,
        maxDepth: 0,
      },
    };
  }

  const deptSet = new Set(departments.map((d) => d.id));
  const sortedPositions = [...positions].sort(comparePositions);
  const posMap = new Map(sortedPositions.map((p) => [p.positionId, p]));

  const childrenMap = new Map<string, OrgChartPositionItem[]>();
  const naturalRoots: OrgChartPositionItem[] = [];
  const detachedRoots: OrgChartPositionItem[] = [];

  for (const pos of sortedPositions) {
    if (!deptSet.has(pos.departmentId) || !pos.departmentName) {
      addNodeIssue(pos.positionId, {
        code: "INVALID_DEPARTMENT",
        severity: "error",
        positionId: pos.positionId,
        positionName: pos.positionName,
        message: `Jabatan "${pos.positionName}" merujuk pada divisi yang tidak ditemukan.`,
      });
    }

    if (pos.parentPositionId === null) {
      naturalRoots.push(pos);
      continue;
    }

    if (pos.parentPositionId === pos.positionId) {
      addNodeIssue(pos.positionId, {
        code: "SELF_PARENT",
        severity: "error",
        positionId: pos.positionId,
        positionName: pos.positionName,
        message: `Jabatan "${pos.positionName}" menunjuk dirinya sendiri sebagai atasan langsung.`,
      });
      detachedRoots.push(pos);
      continue;
    }

    if (!posMap.has(pos.parentPositionId)) {
      addNodeIssue(pos.positionId, {
        code: "ORPHAN_PARENT",
        severity: "error",
        positionId: pos.positionId,
        positionName: pos.positionName,
        message: `Atasan langsung untuk jabatan "${pos.positionName}" tidak ditemukan di data jabatan.`,
      });
      detachedRoots.push(pos);
      continue;
    }

    const siblings = childrenMap.get(pos.parentPositionId) ?? [];
    siblings.push(pos);
    childrenMap.set(pos.parentPositionId, siblings);
  }

  // Validate root count
  if (naturalRoots.length === 0) {
    addNodeIssue(null, {
      code: "NO_ROOT",
      severity: "error",
      positionId: null,
      positionName: null,
      message:
        "Tidak ditemukan jabatan root (jabatan tanpa atasan langsung). Pastikan minimal satu jabatan puncak tidak memiliki atasan.",
    });
  } else if (naturalRoots.length > 1) {
    const names = naturalRoots.map((r) => r.positionName).join(", ");
    addNodeIssue(null, {
      code: "MULTIPLE_ROOTS",
      severity: "warning",
      positionId: null,
      positionName: null,
      message: `Terdapat ${naturalRoots.length} jabatan tanpa atasan langsung (root): ${names}. Periksa apakah jabatan selain puncak seharusnya memiliki atasan.`,
    });
  }

  const visited = new Set<string>();
  const edges: OrgChartGraphEdge[] = [];
  const flatNodes: OrgChartTreeNode[] = [];
  let maxDepth = 0;

  const buildBranch = (
    item: OrgChartPositionItem,
    depth: number,
    ancestors: Set<string>
  ): OrgChartTreeNode => {
    visited.add(item.positionId);
    if (depth > maxDepth) {
      maxDepth = depth;
    }

    const nextAncestors = new Set(ancestors);
    nextAncestors.add(item.positionId);

    const rawChildren = childrenMap.get(item.positionId) ?? [];
    const childNodes: OrgChartTreeNode[] = [];

    for (const child of rawChildren) {
      if (nextAncestors.has(child.positionId)) {
        addNodeIssue(child.positionId, {
          code: "CYCLE",
          severity: "error",
          positionId: child.positionId,
          positionName: child.positionName,
          message: `Terdeteksi siklus hierarki pada relasi "${item.positionName}" → "${child.positionName}".`,
        });
        continue;
      }

      if (visited.has(child.positionId)) {
        continue;
      }

      edges.push({
        id: `e-${item.positionId}-${child.positionId}`,
        source: item.positionId,
        target: child.positionId,
      });

      childNodes.push(buildBranch(child, depth + 1, nextAncestors));
    }

    const codes = Array.from(nodeIssueCodes.get(item.positionId) ?? []);
    const treeNode: OrgChartTreeNode = {
      item,
      depth,
      children: childNodes,
      hasError: codes.some(
        (c) =>
          c === "SELF_PARENT" ||
          c === "ORPHAN_PARENT" ||
          c === "CYCLE" ||
          c === "INVALID_DEPARTMENT"
      ),
      issueCodes: codes,
    };

    flatNodes.push(treeNode);
    return treeNode;
  };

  const roots: OrgChartTreeNode[] = [];
  for (const rootItem of [...naturalRoots, ...detachedRoots]) {
    if (!visited.has(rootItem.positionId)) {
      roots.push(buildBranch(rootItem, 0, new Set()));
    }
  }

  // Any remaining unvisited positions are trapped in disconnected cycles
  for (const pos of sortedPositions) {
    if (visited.has(pos.positionId)) continue;

    addNodeIssue(pos.positionId, {
      code: "CYCLE",
      severity: "error",
      positionId: pos.positionId,
      positionName: pos.positionName,
      message: `Jabatan "${pos.positionName}" berada di dalam siklus hierarki yang tidak terhubung ke root.`,
    });

    roots.push(buildBranch(pos, 0, new Set()));
  }

  // Refresh hasError/issueCodes on flatNodes in case a cycle issue was added during traversal
  for (const node of flatNodes) {
    const codes = Array.from(nodeIssueCodes.get(node.item.positionId) ?? []);
    node.issueCodes = codes;
    node.hasError = codes.some(
      (c) =>
        c === "SELF_PARENT" ||
        c === "ORPHAN_PARENT" ||
        c === "CYCLE" ||
        c === "INVALID_DEPARTMENT"
    );
  }

  const filled = sortedPositions.filter((p) => !p.isVacant).length;
  const vacant = sortedPositions.length - filled;

  return {
    roots,
    flatNodes,
    edges,
    issues,
    hasErrors: issues.some((i) => i.severity === "error"),
    hasWarnings: issues.some((i) => i.severity === "warning"),
    stats: {
      total: sortedPositions.length,
      filled,
      vacant,
      rootCount: naturalRoots.length,
      maxDepth,
    },
  };
}
