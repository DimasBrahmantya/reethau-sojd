import type {
  OrgChartBuildResult,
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
}

/**
 * Standard node dimensions aligned with docs/design.md §5.6:
 * - Root (depth 0): 256 × 104
 * - Level 2 (depth 1): 250 × 110
 * - Level 3+ (depth >= 2): 220 × 92
 */
export function getOrgNodeDimensions(node: OrgChartTreeNode): {
  width: number;
  height: number;
} {
  const extraHolderLines = Math.max(0, node.item.holderNames.length - 1);
  const extraHeight = Math.min(extraHolderLines, 3) * 18;

  if (node.depth === 0) {
    return { width: 256, height: 108 + extraHeight };
  }
  if (node.depth === 1) {
    return { width: 250, height: 114 + extraHeight };
  }
  return { width: 224, height: 96 + extraHeight };
}

/**
 * Computes deterministic, symmetric top-down (TB) or left-right (LR) tree coordinates.
 * Every parent node (including Direktur Utama at root) is centered directly over
 * the midpoint of its children so branches spread cleanly left and right.
 * Pure function reusable by both React Flow UI and server-side SVG/PNG export.
 */
export function computeOrgChartLayout(
  graphData: OrgChartBuildResult,
  options: OrgChartLayoutOptions = {}
): OrgChartLayoutResult {
  const {
    rankdir = "TB",
    nodesep = 36,
    ranksep = 64,
    marginx = 32,
    marginy = 32,
  } = options;

  if (graphData.flatNodes.length === 0) {
    return {
      nodes: [],
      edges: [],
      width: 0,
      height: 0,
    };
  }

  const isHorizontal = rankdir === "LR";

  // Precompute dimensions, max rank size per depth, and subtree span along the breadth axis
  const dimMap = new Map<string, { width: number; height: number }>();
  const subtreeSpanMap = new Map<string, number>();
  const maxDepthSize: number[] = [];

  const measureSubtree = (node: OrgChartTreeNode): number => {
    const dim = getOrgNodeDimensions(node);
    dimMap.set(node.item.positionId, dim);

    const depthAxisSize = isHorizontal ? dim.width : dim.height;
    const breadthAxisSize = isHorizontal ? dim.height : dim.width;

    maxDepthSize[node.depth] = Math.max(
      maxDepthSize[node.depth] ?? 0,
      depthAxisSize
    );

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

  // Compute starting coordinate for each depth level along the hierarchy axis
  const depthOffsets: number[] = [];
  let cursorDepth = isHorizontal ? marginx : marginy;
  for (let d = 0; d < maxDepthSize.length; d++) {
    depthOffsets[d] = cursorDepth;
    cursorDepth += maxDepthSize[d] + ranksep;
  }

  const positionedNodes: PositionedOrgNode[] = [];
  const rootGap = Math.round(nodesep * 1.5);

  // Place each subtree and return the placed center along the breadth axis
  const placeSubtree = (
    node: OrgChartTreeNode,
    breadthStart: number
  ): number => {
    const dim = dimMap.get(node.item.positionId) ?? getOrgNodeDimensions(node);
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

      // Center parent exactly over the midpoint of its first and last child
      nodeCenterBreadth =
        (childCenters[0] + childCenters[childCenters.length - 1]) / 2;
    }

    const breadthPos = Math.round(nodeCenterBreadth - breadthSize / 2);
    const depthPos = Math.round(depthOffsets[node.depth] ?? 0);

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

  let rootCursor = isHorizontal ? marginy : marginx;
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

  return {
    nodes: positionedNodes,
    edges: graphData.edges,
    width: Math.ceil(maxX + marginx),
    height: Math.ceil(maxY + marginy),
  };
}
