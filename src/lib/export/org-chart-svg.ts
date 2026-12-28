import { computeOrgChartLayout } from "@/lib/org-chart/layout";
import { buildOrgChartTree } from "@/lib/org-chart/tree";
import type {
  OrgChartBuildResult,
  OrgChartDepartmentItem,
  OrgChartPositionItem,
  PositionedOrgNode,
} from "@/lib/org-chart/types";
import type { ExportBranding, ExportRankdir } from "./types";

export interface OrgChartSvgOptions {
  showHolders: boolean;
  rankdir: ExportRankdir;
  branding: Pick<
    ExportBranding,
    | "primaryColor"
    | "primaryDarkColor"
    | "primarySoftColor"
    | "secondaryColor"
    | "accentColor"
  >;
}

export interface OrgChartSvgResult {
  svg: string;
  width: number;
  height: number;
  nodeCount: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapTextLines(
  text: string,
  maxCharsPerLine: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
      }
      if (lines.length >= maxLines) {
        break;
      }
      current =
        word.length > maxCharsPerLine
          ? `${word.slice(0, maxCharsPerLine - 1)}…`
          : word;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  // Ellipsize last line if input was truncated
  const consumed = lines.join(" ");
  if (
    lines.length === maxLines &&
    consumed.length < text.trim().length &&
    !lines[maxLines - 1].endsWith("…")
  ) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] =
      last.length >= maxCharsPerLine
        ? `${last.slice(0, maxCharsPerLine - 1)}…`
        : `${last}…`;
  }

  return lines;
}

/**
 * Generates a clean orthogonal stepped path between parent and child nodes.
 */
function buildOrthogonalEdgePath(
  source: PositionedOrgNode,
  target: PositionedOrgNode,
  rankdir: ExportRankdir
): string {
  if (rankdir === "LR") {
    const sx = source.x + source.width;
    const sy = source.y + source.height / 2;
    const tx = target.x;
    const ty = target.y + target.height / 2;
    const midX = Math.round((sx + tx) / 2);
    return `M ${sx} ${sy} L ${midX} ${sy} L ${midX} ${ty} L ${tx - 4} ${ty}`;
  }

  const sx = source.x + source.width / 2;
  const sy = source.y + source.height;
  const tx = target.x + target.width / 2;
  const ty = target.y;
  const midY = Math.round((sy + ty) / 2);
  return `M ${sx} ${sy} L ${sx} ${midY} L ${tx} ${midY} L ${tx} ${ty - 4}`;
}

/**
 * Builds a print-ready SVG string of the organization chart using the exact same
 * dagre layout engine as the interactive React Flow viewer.
 */
export function buildOrgChartSvgFromTree(
  treeResult: OrgChartBuildResult,
  options: OrgChartSvgOptions
): OrgChartSvgResult {
  const { showHolders, rankdir, branding } = options;

  const layout = computeOrgChartLayout(treeResult, {
    rankdir,
    nodesep: 34,
    ranksep: 60,
    marginx: 28,
    marginy: 28,
  });

  if (layout.nodes.length === 0) {
    const emptyW = 640;
    const emptyH = 180;
    return {
      width: emptyW,
      height: emptyH,
      nodeCount: 0,
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${emptyW}" height="${emptyH}" viewBox="0 0 ${emptyW} ${emptyH}">
  <rect width="100%" height="100%" fill="#FFFFFF" />
  <text x="${emptyW / 2}" y="${emptyH / 2}" text-anchor="middle" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="14" fill="#64748B">Belum ada data jabatan untuk ditampilkan.</text>
</svg>`,
    };
  }

  const width = Math.max(layout.width, 320);
  const height = Math.max(layout.height, 180);
  const nodeMap = new Map(layout.nodes.map((n) => [n.id, n]));

  const edgeElements: string[] = [];
  for (const edge of layout.edges) {
    const source = nodeMap.get(edge.source);
    const target = nodeMap.get(edge.target);
    if (!source || !target) continue;

    const d = buildOrthogonalEdgePath(source, target, rankdir);
    edgeElements.push(
      `    <path d="${d}" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" marker-end="url(#org-arrow)" />`
    );
  }

  const nodeElements: string[] = [];
  for (const pNode of layout.nodes) {
    const { x, y, width: w, height: h, node } = pNode;
    const { item, depth } = node;
    const isRoot = depth === 0;
    const isLevel2 = depth === 1;
    const showVacantState = showHolders && item.isVacant;

    const fill = isRoot
      ? "#F2FAF5"
      : showVacantState
        ? "#FFFBEB"
        : "#FFFFFF";
    const stroke = isRoot
      ? branding.primaryDarkColor
      : showVacantState
        ? "#F59E0B"
        : isLevel2
          ? branding.primaryColor
          : "#CBD5E1";
    const strokeWidth = isRoot || isLevel2 ? 1.5 : 1.25;

    const topBarColor = isRoot
      ? branding.primaryDarkColor
      : showVacantState
        ? "#D97706"
        : isLevel2
          ? branding.secondaryColor
          : branding.accentColor;

    const deptLabel = (item.departmentName ?? "Tanpa Divisi").toUpperCase();
    const deptColor = showVacantState ? "#92400E" : branding.primaryColor;

    const titleLines = wrapTextLines(
      item.positionName,
      isRoot ? 26 : isLevel2 ? 25 : 23,
      2
    );
    const titleFontSize = isRoot ? 13.5 : isLevel2 ? 12.5 : 11.5;
    const titleLineHeight = isRoot ? 16 : 15;

    const parts: string[] = [];
    parts.push(`  <g transform="translate(${x}, ${y})">`);

    // Root triangle accent above node
    if (isRoot) {
      const cx = w / 2;
      parts.push(
        `    <polygon points="${cx - 7},-10 ${cx + 7},-10 ${cx},-1" fill="${branding.accentColor}" />`
      );
    }

    // Card rectangle
    parts.push(
      `    <rect x="0" y="0" width="${w}" height="${h}" rx="8" ry="8" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" />`
    );

    // Top accent bar (clipped cleanly via top rounded path)
    parts.push(
      `    <path d="M 8 0 L ${w - 8} 0 Q ${w} 0 ${w} 6 L 0 6 Q 0 0 8 0 Z" fill="${topBarColor}" />`
    );

    // Department label
    const deptText =
      deptLabel.length > 30 ? `${deptLabel.slice(0, 29)}…` : deptLabel;
    parts.push(
      `    <text x="12" y="22" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="9.5" font-weight="700" letter-spacing="0.4" fill="${deptColor}">${escapeXml(deptText)}</text>`
    );

    // Position name (1 or 2 lines)
    let cursorY = 39;
    for (const line of titleLines) {
      parts.push(
        `    <text x="12" y="${cursorY}" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="${titleFontSize}" font-weight="700" fill="#0F172A">${escapeXml(line)}</text>`
      );
      cursorY += titleLineHeight;
    }

    // Holder section
    if (showHolders) {
      const dividerY = cursorY + 2;
      parts.push(
        `    <line x1="12" y1="${dividerY}" x2="${w - 12}" y2="${dividerY}" stroke="#E2E8F0" stroke-width="1" />`
      );

      if (item.isVacant) {
        const pillY = dividerY + 7;
        parts.push(
          `    <rect x="12" y="${pillY}" width="58" height="18" rx="9" ry="9" fill="#FEF3C7" stroke="#F59E0B" stroke-width="0.75" />`
        );
        parts.push(
          `    <text x="41" y="${pillY + 12.5}" text-anchor="middle" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="9.5" font-weight="700" fill="#92400E">Kosong</text>`
        );
      } else {
        const visibleHolders = item.holderNames.slice(0, 3);
        const remaining = item.holderNames.length - visibleHolders.length;
        let holderY = dividerY + 15;
        for (const holder of visibleHolders) {
          const text = holder.length > 29 ? `${holder.slice(0, 28)}…` : holder;
          parts.push(
            `    <text x="12" y="${holderY}" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="10.5" font-weight="500" fill="#475569">${escapeXml(text)}</text>`
          );
          holderY += 14;
        }
        if (remaining > 0) {
          parts.push(
            `    <text x="12" y="${holderY}" font-family="Segoe UI, Arial, Helvetica, sans-serif" font-size="9.5" font-weight="600" fill="${branding.primaryColor}">+${remaining} pemegang lainnya</text>`
          );
        }
      }
    }

    parts.push(`  </g>`);
    nodeElements.push(parts.join("\n"));
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <marker id="org-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
    </marker>
  </defs>
  <rect width="100%" height="100%" fill="#FFFFFF" />
  <g id="edges">
${edgeElements.join("\n")}
  </g>
  <g id="nodes">
${nodeElements.join("\n")}
  </g>
</svg>`;

  return {
    svg,
    width,
    height,
    nodeCount: layout.nodes.length,
  };
}

export function buildOrgChartSvg(
  positions: OrgChartPositionItem[],
  departments: OrgChartDepartmentItem[],
  options: OrgChartSvgOptions
): OrgChartSvgResult {
  const tree = buildOrgChartTree(positions, departments);
  return buildOrgChartSvgFromTree(tree, options);
}
