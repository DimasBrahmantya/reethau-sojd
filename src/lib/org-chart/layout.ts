import type {
  OrgChartBuildResult,
  OrgChartGradeBand,
  OrgChartLayoutResult,
  OrgChartTreeNode,
  PositionedOrgNode,
} from "./types";

export interface OrgChartLayoutOptions {
  rankdir?: "TB" | "LR";
  nodesep?: number;
  ranksep?: number;
  marginx?: number;
  marginy?: number;
  compact?: boolean;
}

/**
 * Parses numeric grade from strings like "Grade 5", "G4", "5", etc.
 * Returns null when no numeric grade is present.
 */
export function parseGradeNumber(grade: string | null | undefined): number | null {
  if (!grade) return null;
  const match = grade.trim().match(/(?:grade|g|gr)?\s*(\d+)/i);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

/**
 * Compact corporate node dimensions aligned with the official Reethau SO model.
 */
export function getOrgNodeDimensions(
  node: OrgChartTreeNode,
  compact = false
): { width: number; height: number } {
  const holderCount = node.item.holderNames.length;
  const extraHolderLines = Math.max(0, Math.min(holderCount, 4) - 1);
  const titleLines = node.item.positionName.length > 24 ? 2 : 1;

  if (compact) {
    return {
      width: 158,
      height: 50 + (titleLines - 1) * 12 + extraHolderLines * 13,
    };
  }

  return {
    width: 176,
    height: 60 + (titleLines - 1) * 14 + extraHolderLines * 15,
  };
}

/**
 * Computes deterministic, symmetric top-down (TB) or left-right (LR) tree coordinates.
 * When positions carry numeric grades (e.g. Grade 5 .. Grade 1) in TB orientation,
 * nodes are automatically aligned into horizontal Grade Swimlanes so every position
 * sits in its official grade band while preserving clean vertical connectors.
 */
export function computeOrgChartLayout(
  graphData: OrgChartBuildResult,
  options: OrgChartLayoutOptions = {}
): OrgChartLayoutResult {
  const {
    rankdir = "TB",
    nodesep = 24,
    ranksep = 48,
    marginx = 28,
    marginy = 28,
    compact = false,
  } = options;

  if (graphData.flatNodes.length === 0) {
    return {
      nodes: [],
      edges: [],
      gradeBands: [],
      width: 0,
      height: 0,
    };
  }

  const isHorizontal = rankdir === "LR";

  // Detect distinct numeric grades for TB swimlane alignment
  const numericGradesSet = new Set<number>();
  if (!isHorizontal) {
    for (const n of graphData.flatNodes) {
      const g = parseGradeNumber(n.item.grade);
      if (g !== null) numericGradesSet.add(g);
    }
  }
  const sortedGradesDesc = Array.from(numericGradesSet).sort((a, b) => b - a);
  const useGradeSwimlanes = !isHorizontal && sortedGradesDesc.length > 0;
  const gradeGutter = useGradeSwimlanes ? (compact ? 72 : 96) : 0;

  // Assign each node a vertical rank index
  // When using grade swimlanes:
  //   - Ungraded nodes above graded nodes sit at rows 0..(ungradedRows-1) by their depth
  //   - Graded nodes sit at row (ungradedRows + indexInSortedGradesDesc)
  //   - Ungraded nodes below graded nodes fall back to (parentRow + 1)
  const nodeRowMap = new Map<string, number>();
  let ungradedTopRowCount = 0;

  if (useGradeSwimlanes) {
    for (const n of graphData.flatNodes) {
      const g = parseGradeNumber(n.item.grade);
      if (g === null) {
        // Check if this node has any graded ancestor; if not, it belongs to the top executive section
        let hasGradedAncestor = false;
        let pId = n.item.parentPositionId;
        const byId = new Map(graphData.flatNodes.map((x) => [x.item.positionId, x]));
        const visited = new Set<string>();
        while (pId && !visited.has(pId)) {
          visited.add(pId);
          const parent = byId.get(pId);
          if (!parent) break;
          if (parseGradeNumber(parent.item.grade) !== null) {
            hasGradedAncestor = true;
            break;
          }
          pId = parent.item.parentPositionId;
        }
        if (!hasGradedAncestor) {
          ungradedTopRowCount = Math.max(ungradedTopRowCount, n.depth + 1);
        }
      }
    }

    const gradeToRow = new Map<number, number>();
    sortedGradesDesc.forEach((g, idx) => {
      gradeToRow.set(g, ungradedTopRowCount + idx);
    });

    const assignRows = (node: OrgChartTreeNode, parentRow: number) => {
      const g = parseGradeNumber(node.item.grade);
      let row: number;
      if (g !== null) {
        row = gradeToRow.get(g) ?? parentRow + 1;
      } else if (parentRow < ungradedTopRowCount) {
        row = node.depth;
      } else {
        row = parentRow + 1;
      }
      nodeRowMap.set(node.item.positionId, row);
      for (const child of node.children) {
        assignRows(child, row);
      }
    };

    for (const root of graphData.roots) {
      assignRows(root, -1);
    }
  } else {
    for (const n of graphData.flatNodes) {
      nodeRowMap.set(n.item.positionId, n.depth);
    }
  }

  // Precompute dimensions, max size per rank row, and subtree span along breadth axis
  const dimMap = new Map<string, { width: number; height: number }>();
  const subtreeSpanMap = new Map<string, number>();
  const maxRowSize: number[] = [];

  const measureSubtree = (node: OrgChartTreeNode): number => {
    const dim = getOrgNodeDimensions(node, compact);
    dimMap.set(node.item.positionId, dim);

    const rowIdx = nodeRowMap.get(node.item.positionId) ?? node.depth;
    const depthAxisSize = isHorizontal ? dim.width : dim.height;
    const breadthAxisSize = isHorizontal ? dim.height : dim.width;

    maxRowSize[rowIdx] = Math.max(maxRowSize[rowIdx] ?? 0, depthAxisSize);

    if (node.children.length === 0) {
      subtreeSpanMap.set(node.item.positionId, breadthAxisSize);
      return breadthAxisSize;
    }

    let childrenSpan = 0;
    for (let i = 0; i < node.children.length; i++) {
      if (i > 0) childrenSpan += nodesep;
      childrenSpan += measureSubtree(node.children[i]);
    }

    const totalSpan = Math.max(breadthAxisSize, childrenSpan);
    subtreeSpanMap.set(node.item.positionId, totalSpan);
    return totalSpan;
  };

  for (const root of graphData.roots) {
    measureSubtree(root);
  }

  // Ensure every row up to maxRowSize.length has a sensible height
  const defaultRowH = compact ? 52 : 62;
  for (let r = 0; r < maxRowSize.length; r++) {
    if (!maxRowSize[r]) maxRowSize[r] = defaultRowH;
  }

  // Compute starting coordinate for each rank row
  const rowOffsets: number[] = [];
  let cursorDepth = isHorizontal ? marginx : marginy;
  for (let r = 0; r < maxRowSize.length; r++) {
    rowOffsets[r] = cursorDepth;
    cursorDepth += maxRowSize[r] + ranksep;
  }

  // Build Grade Swimlane metadata for TB graded layouts
  const gradeBands: OrgChartGradeBand[] = [];
  if (useGradeSwimlanes) {
    const halfGap = Math.round(ranksep / 2);
    sortedGradesDesc.forEach((gradeNumber, idx) => {
      const rowIdx = ungradedTopRowCount + idx;
      const rowY = rowOffsets[rowIdx] ?? marginy;
      const rowH = maxRowSize[rowIdx] ?? defaultRowH;
      const yTop = Math.max(8, rowY - halfGap);
      const yBottom = rowY + rowH + halfGap;
      gradeBands.push({
        label: `Grade ${gradeNumber}`,
        gradeNumber,
        yTop,
        yBottom,
        labelY: Math.round((yTop + yBottom) / 2),
      });
    });
  }

  const positionedNodes: PositionedOrgNode[] = [];
  const rootGap = Math.round(nodesep * 1.6);

  const placeSubtree = (
    node: OrgChartTreeNode,
    breadthStart: number
  ): number => {
    const dim = dimMap.get(node.item.positionId) ?? getOrgNodeDimensions(node, compact);
    const breadthSize = isHorizontal ? dim.height : dim.width;
    const subtreeSpan = subtreeSpanMap.get(node.item.positionId) ?? breadthSize;

    let nodeCenterBreadth: number;

    if (node.children.length === 0) {
      nodeCenterBreadth = breadthStart + subtreeSpan / 2;
    } else {
      let childrenTotalSpan = 0;
      for (let i = 0; i < node.children.length; i++) {
        if (i > 0) childrenTotalSpan += nodesep;
        childrenTotalSpan +=
          subtreeSpanMap.get(node.children[i].item.positionId) ?? 0;
      }

      let childCursor = breadthStart + (subtreeSpan - childrenTotalSpan) / 2;
      const childCenters: number[] = [];

      for (const child of node.children) {
        const childSpan = subtreeSpanMap.get(child.item.positionId) ?? 0;
        const center = placeSubtree(child, childCursor);
        childCenters.push(center);
        childCursor += childSpan + nodesep;
      }

      nodeCenterBreadth =
        (childCenters[0] + childCenters[childCenters.length - 1]) / 2;
    }

    const rowIdx = nodeRowMap.get(node.item.positionId) ?? node.depth;
    const rowH = maxRowSize[rowIdx] ?? dim.height;
    const breadthPos = Math.round(nodeCenterBreadth - breadthSize / 2);
    // Vertically center node inside its grade band / row
    const depthPos = isHorizontal
      ? Math.round(rowOffsets[rowIdx] ?? 0)
      : Math.round((rowOffsets[rowIdx] ?? 0) + (rowH - dim.height) / 2);

    positionedNodes.push({
      id: node.item.positionId,
      node,
      x: isHorizontal ? depthPos : breadthPos,
      y: isHorizontal ? breadthPos : depthPos,
      width: dim.width,
      height: dim.height,
    });

    return nodeCenterBreadth;
  };

  let rootCursor = isHorizontal ? marginy : marginx + gradeGutter;
  for (let i = 0; i < graphData.roots.length; i++) {
    if (i > 0) rootCursor += rootGap;
    const root = graphData.roots[i];
    const span = subtreeSpanMap.get(root.item.positionId) ?? 0;
    placeSubtree(root, rootCursor);
    rootCursor += span;
  }

  let maxX = 0;
  let maxY = 0;
  for (const n of positionedNodes) {
    maxX = Math.max(maxX, n.x + n.width);
    maxY = Math.max(maxY, n.y + n.height);
  }
  if (gradeBands.length > 0) {
    maxY = Math.max(maxY, gradeBands[gradeBands.length - 1].yBottom);
  }

  return {
    nodes: positionedNodes,
    edges: graphData.edges,
    gradeBands,
    width: Math.ceil(maxX + marginx),
    height: Math.ceil(maxY + marginy),
  };
}
