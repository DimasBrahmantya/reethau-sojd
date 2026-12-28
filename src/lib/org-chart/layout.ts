import dagre from "@dagrejs/dagre";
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
 * Computes deterministic top-down (or left-right) hierarchy coordinates using dagre.
 * Pure function reusable by both React Flow UI and Phase 6 server-side SVG/PNG export.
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

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir,
    nodesep,
    ranksep,
    marginx,
    marginy,
    align: "UL",
  });

  // Register nodes in deterministic pre-order traversal so sibling order stays stable
  const orderedNodes: OrgChartTreeNode[] = [];
  const collectPreOrder = (node: OrgChartTreeNode) => {
    orderedNodes.push(node);
    for (const child of node.children) {
      collectPreOrder(child);
    }
  };
  for (const root of graphData.roots) {
    collectPreOrder(root);
  }

  const dimMap = new Map<string, { width: number; height: number }>();
  for (const node of orderedNodes) {
    const dim = getOrgNodeDimensions(node);
    dimMap.set(node.item.positionId, dim);
    g.setNode(node.item.positionId, {
      width: dim.width,
      height: dim.height,
    });
  }

  for (const edge of graphData.edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const positionedNodes: PositionedOrgNode[] = orderedNodes.map((node) => {
    const pos = g.node(node.item.positionId);
    const dim = dimMap.get(node.item.positionId) ?? getOrgNodeDimensions(node);
    return {
      id: node.item.positionId,
      node,
      // Dagre returns center coordinates; convert to top-left for React Flow & SVG
      x: Math.round(pos.x - dim.width / 2),
      y: Math.round(pos.y - dim.height / 2),
      width: dim.width,
      height: dim.height,
    };
  });

  const graphMeta = g.graph();

  return {
    nodes: positionedNodes,
    edges: graphData.edges,
    width: Math.ceil(graphMeta.width ?? 0),
    height: Math.ceil(graphMeta.height ?? 0),
  };
}
