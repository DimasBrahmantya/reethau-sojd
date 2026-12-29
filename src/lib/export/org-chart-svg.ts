import { computeOrgChartLayout } from "@/lib/org-chart/layout";
import { buildOrgChartTree } from "@/lib/org-chart/tree";
import type {
  OrgChartBuildResult,
  OrgChartDepartmentItem,
  OrgChartPositionItem,
  PositionedOrgNode,
} from "@/lib/org-chart/types";
import type { ExportBranding, ExportRankdir } from "./types";

export interface SoSheetApprover {
  roleLabel: string; // e.g. "DISUSUN OLEH" | "DISETUJUI OLEH"
  name: string;
  positionTitle: string;
}

export interface SoSheetFrameOptions {
  /** Sheet title under logo, e.g. "STRUKTUR ORGANISASI" */
  title?: string;
  /** Subtitle under title, e.g. "HUMAN CAPITAL" or company name */
  subtitle?: string;
  /** Document code, e.g. "RDA-FRM-ODC-04 R.00" */
  documentNumber?: string | null;
  /** Formatted effective date, e.g. "01 Oktober 2026" */
  effectiveDateLabel?: string | null;
  /** Image href (URL on client or base64 data URI on server) for top-right logo */
  logoHref?: string | null;
  /** Whether to draw the top-left 4-column Approval Table & bottom-left Paraf box */
  includeSignatures?: boolean;
  /** Optional custom approval columns; auto-derived from branding & org chart if omitted */
  approvers?: SoSheetApprover[];
}

export interface OrgChartSvgOptions {
  showHolders: boolean;
  rankdir: ExportRankdir;
  highlightPositionId?: string;
  compact?: boolean;
  /** When set, wraps the org chart in the official framed Reethau SO sheet */
  sheetFrame?: SoSheetFrameOptions;
  branding: Pick<
    ExportBranding,
    | "primaryColor"
    | "primaryDarkColor"
    | "primarySoftColor"
    | "secondaryColor"
    | "accentColor"
    | "companyName"
    | "preparedBy"
    | "reviewedBy"
    | "approvedBy"
    | "soVersion"
    | "soEffectiveDate"
  >;
}

/**
 * Selects the positions to display in the Job Description structural context chart.
 * - Shows ALL positions when the org chart has <= 20 positions so nothing is omitted.
 * - For very large org charts (> 20 positions), shows the full ancestor chain + target +
 *   all peers + all direct reports so every related position remains visible and readable.
 */
export function selectJdOrgChartPositions(
  positionId: string,
  allPositions: OrgChartPositionItem[]
): OrgChartPositionItem[] {
  if (allPositions.length < 2) return [];
  const target = allPositions.find((p) => p.positionId === positionId);
  if (!target) return [];

  if (allPositions.length <= 20) {
    return allPositions;
  }

  const byId = new Map(allPositions.map((p) => [p.positionId, p]));
  const includedIds = new Set<string>([target.positionId]);

  let curParentId = target.parentPositionId;
  while (curParentId && !includedIds.has(curParentId)) {
    const parent = byId.get(curParentId);
    if (!parent) break;
    includedIds.add(parent.positionId);
    curParentId = parent.parentPositionId;
  }

  for (const pos of allPositions) {
    if (
      target.parentPositionId &&
      pos.parentPositionId === target.parentPositionId
    ) {
      includedIds.add(pos.positionId);
    }
    if (pos.parentPositionId === target.positionId) {
      includedIds.add(pos.positionId);
    }
  }

  return allPositions
    .filter((p) => includedIds.has(p.positionId))
    .map((p) => ({
      ...p,
      parentPositionId:
        p.parentPositionId && includedIds.has(p.parentPositionId)
          ? p.parentPositionId
          : null,
      functionalParentId:
        p.functionalParentId && includedIds.has(p.functionalParentId)
          ? p.functionalParentId
          : null,
    }));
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
 * Derives 4 official approval columns matching the Reethau SO standard:
 * DISUSUN OLEH | DISETUJUI OLEH | DISETUJUI OLEH | DISETUJUI OLEH
 */
function resolveApprovers(
  treeResult: OrgChartBuildResult,
  branding: OrgChartSvgOptions["branding"],
  custom?: SoSheetApprover[]
): SoSheetApprover[] {
  if (custom && custom.length > 0) return custom;

  const findByTitle = (pattern: RegExp) =>
    treeResult.flatNodes.find((n) => pattern.test(n.item.positionName))?.item;

  const odNode = findByTitle(/organization\s+development|od\s+supervisor/i);
  const headHcNode = findByTitle(/head\s+of\s+human\s+capital/i);
  const directorNode = findByTitle(/natural\s+gas\s+director/i);
  const presDirNode =
    findByTitle(/president\s+director|direktur\s+utama/i) ??
    treeResult.roots[0]?.item;

  return [
    {
      roleLabel: "DISUSUN OLEH",
      name: (
        branding.preparedBy ||
        odNode?.holderNames[0] ||
        "........................"
      ).toUpperCase(),
      positionTitle: (odNode ? "OD SUPERVISOR" : "PENYUSUN").toUpperCase(),
    },
    {
      roleLabel: "DISETUJUI OLEH",
      name: (
        branding.reviewedBy ||
        headHcNode?.holderNames[0] ||
        "........................"
      ).toUpperCase(),
      positionTitle: (
        headHcNode?.positionName || "KEPALA DIVISI"
      ).toUpperCase(),
    },
    {
      roleLabel: "DISETUJUI OLEH",
      name: (
        directorNode?.holderNames[0] || "........................"
      ).toUpperCase(),
      positionTitle: (
        directorNode?.positionName || "DIREKTUR TERKAIT"
      ).toUpperCase(),
    },
    {
      roleLabel: "DISETUJUI OLEH",
      name: (
        branding.approvedBy ||
        presDirNode?.holderNames[0] ||
        "........................"
      ).toUpperCase(),
      positionTitle: (
        presDirNode?.positionName || "PRESIDENT DIRECTOR"
      ).toUpperCase(),
    },
  ];
}

/**
 * Resolves the subtitle shown inside the top-right title box (e.g. "HUMAN CAPITAL").
 */
function resolveSheetSubtitle(
  treeResult: OrgChartBuildResult,
  branding: OrgChartSvgOptions["branding"],
  explicit?: string
): string {
  if (explicit && explicit.trim()) return explicit.trim().toUpperCase();

  const nonDirDepts = new Set<string>();
  for (const n of treeResult.flatNodes) {
    const name = n.item.departmentName?.trim();
    if (name && name.toLowerCase() !== "direksi") {
      nonDirDepts.add(name);
    }
  }
  if (nonDirDepts.size === 1) {
    return Array.from(nonDirDepts)[0].toUpperCase();
  }
  return branding.companyName.toUpperCase();
}

/**
 * Builds crisp 90-degree orthogonal bus-bar paths grouped by parent node.
 */
function buildOrthogonalBusEdges(
  nodes: PositionedOrgNode[],
  edges: Array<{ source: string; target: string }>,
  rankdir: ExportRankdir
): string[] {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const childrenByParent = new Map<string, PositionedOrgNode[]>();

  for (const edge of edges) {
    const target = nodeMap.get(edge.target);
    if (!target) continue;
    const list = childrenByParent.get(edge.source) ?? [];
    list.push(target);
    childrenByParent.set(edge.source, list);
  }

  const paths: string[] = [];

  for (const [parentId, children] of childrenByParent.entries()) {
    const parent = nodeMap.get(parentId);
    if (!parent || children.length === 0) continue;

    if (rankdir === "LR") {
      const sx = parent.x + parent.width;
      const sy = Math.round(parent.y + parent.height / 2);
      const minChildX = Math.min(...children.map((c) => c.x));
      const busX = Math.round((sx + minChildX) / 2);
      const ys = children.map((c) => Math.round(c.y + c.height / 2));
      const minY = Math.min(sy, ...ys);
      const maxY = Math.max(sy, ...ys);

      paths.push(`M ${sx} ${sy} L ${busX} ${sy}`);
      if (maxY > minY) {
        paths.push(`M ${busX} ${minY} L ${busX} ${maxY}`);
      }
      for (const child of children) {
        const ty = Math.round(child.y + child.height / 2);
        paths.push(`M ${busX} ${ty} L ${child.x} ${ty}`);
      }
      continue;
    }

    // TB orthogonal bus bar
    const sx = Math.round(parent.x + parent.width / 2);
    const sy = parent.y + parent.height;
    const minChildY = Math.min(...children.map((c) => c.y));
    // Place bus cleanly between parent bottom and shallowest child top (max 22px below parent if multi-grade jump)
    const gap = Math.max(12, minChildY - sy);
    const busY = Math.round(sy + Math.min(gap / 2, 24));

    const xs = children.map((c) => Math.round(c.x + c.width / 2));
    const minX = Math.min(sx, ...xs);
    const maxX = Math.max(sx, ...xs);

    // Stem down from parent to busY
    paths.push(`M ${sx} ${sy} L ${sx} ${busY}`);
    // Horizontal bus bar
    if (maxX > minX) {
      paths.push(`M ${minX} ${busY} L ${maxX} ${busY}`);
    }
    // Vertical drops straight down into each child's top-center
    for (const child of children) {
      const tx = Math.round(child.x + child.width / 2);
      paths.push(`M ${tx} ${busY} L ${tx} ${child.y}`);
    }
  }

  return paths;
}

/**
 * Builds a print-ready SVG string of the organization chart matching the official
 * Reethau Clean Energy SO template (with optional framed A4 header, 4-column Approval
 * table, top-right Logo & No Doc box, Grade Swimlanes, and bottom-left Paraf box).
 */
export function buildOrgChartSvgFromTree(
  treeResult: OrgChartBuildResult,
  options: OrgChartSvgOptions
): OrgChartSvgResult {
  const { showHolders, rankdir, highlightPositionId, compact, sheetFrame, branding } =
    options;

  const layout = computeOrgChartLayout(treeResult, {
    rankdir,
    compact,
    nodesep: compact ? 18 : 22,
    ranksep: compact ? 38 : 48,
    marginx: compact ? 16 : 24,
    marginy: compact ? 18 : 24,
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

  const font = "Segoe UI, Arial, Helvetica, sans-serif";
  const useFrame = Boolean(sheetFrame);

  // Compute outer sheet frame geometry when sheetFrame is enabled
  const framePad = useFrame ? 14 : 0;
  const innerPadX = useFrame ? 18 : 0;
  const approvalTableW = 468;
  const titleBoxW = 248;
  const headerBoxH = 124;
  const parafH = useFrame && sheetFrame?.includeSignatures !== false ? 54 : 16;

  // Minimum sheet width so top-left approval table and top-right title box never collide
  const minFrameInnerW = useFrame ? approvalTableW + titleBoxW + 260 : 320;
  const innerW = Math.max(layout.width, minFrameInnerW);
  const totalW = innerW + (framePad + innerPadX) * 2;

  // Center the chart horizontally inside innerW
  const chartOffsetX =
    framePad + innerPadX + Math.max(0, Math.round((innerW - layout.width) / 2));

  // Decide if top executive nodes can sit neatly between approval table & title box
  let chartOffsetY = framePad;
  if (useFrame) {
    const topNodes = layout.nodes.filter((n) => n.y < headerBoxH + 20);
    const leftEdgeX = framePad + innerPadX + approvalTableW + 18;
    const rightEdgeX = totalW - framePad - innerPadX - titleBoxW - 18;
    const fitsBetweenHeaders =
      rankdir === "TB" &&
      topNodes.length > 0 &&
      topNodes.every(
        (n) =>
          chartOffsetX + n.x >= leftEdgeX &&
          chartOffsetX + n.x + n.width <= rightEdgeX
      );

    chartOffsetY = fitsBetweenHeaders
      ? framePad + 44
      : framePad + headerBoxH + 28;
  }

  const totalH = chartOffsetY + layout.height + parafH + framePad;

  const elements: string[] = [];

  // 1. White canvas + optional outer corporate border frame
  elements.push(`  <rect width="100%" height="100%" fill="#FFFFFF" />`);
  if (useFrame) {
    elements.push(
      `  <rect x="${framePad}" y="${framePad}" width="${totalW - framePad * 2}" height="${totalH - framePad * 2}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8" />`
    );
  }

  // 2. Top-Left 4-Column Approval Table & Top-Right Logo/Title/No Doc Box
  if (useFrame && sheetFrame) {
    const headerY = framePad + 14;
    const leftX = framePad + innerPadX;

    if (sheetFrame.includeSignatures !== false) {
      const approvers = resolveApprovers(treeResult, branding, sheetFrame.approvers);
      const colCount = approvers.length;
      const colW = Math.floor(approvalTableW / colCount);
      const tableW = colW * colCount;
      const r1H = 20;
      const r2H = 18;
      const r3H = 62;
      const r4H = 18;
      const tableH = r1H + r2H + r3H + r4H;

      elements.push(`  <g id="approval-table">`);
      elements.push(
        `    <rect x="${leftX}" y="${headerY}" width="${tableW}" height="${tableH}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.2" />`
      );
      // Horizontal dividers
      elements.push(
        `    <line x1="${leftX}" y1="${headerY + r1H}" x2="${leftX + tableW}" y2="${headerY + r1H}" stroke="#0F172A" stroke-width="1" />`
      );
      elements.push(
        `    <line x1="${leftX}" y1="${headerY + r1H + r2H}" x2="${leftX + tableW}" y2="${headerY + r1H + r2H}" stroke="#0F172A" stroke-width="1" />`
      );
      elements.push(
        `    <line x1="${leftX}" y1="${headerY + r1H + r2H + r3H}" x2="${leftX + tableW}" y2="${headerY + r1H + r2H + r3H}" stroke="#0F172A" stroke-width="1" />`
      );

      approvers.forEach((ap, idx) => {
        const cx = leftX + idx * colW;
        const midX = cx + colW / 2;
        if (idx > 0) {
          elements.push(
            `    <line x1="${cx}" y1="${headerY}" x2="${cx}" y2="${headerY + tableH}" stroke="#0F172A" stroke-width="1" />`
          );
        }
        const shortName = ap.name.length > 21 ? `${ap.name.slice(0, 20)}…` : ap.name;
        const shortTitle =
          ap.positionTitle.length > 22
            ? `${ap.positionTitle.slice(0, 21)}…`
            : ap.positionTitle;

        elements.push(
          `    <text x="${midX}" y="${headerY + 13.5}" text-anchor="middle" font-family="${font}" font-size="9" font-weight="700" fill="#0F172A">${escapeXml(ap.roleLabel)}</text>`
        );
        elements.push(
          `    <text x="${midX}" y="${headerY + r1H + 12.5}" text-anchor="middle" font-family="${font}" font-size="8" font-weight="700" fill="#0F172A">${escapeXml(shortName)}</text>`
        );
        elements.push(
          `    <text x="${midX}" y="${headerY + r1H + r2H + r3H + 12.5}" text-anchor="middle" font-family="${font}" font-size="7.5" font-weight="500" fill="#334155">${escapeXml(shortTitle)}</text>`
        );
      });
      elements.push(`  </g>`);
    }

    // Top-Right Logo + Title + Document Control Box
    const rightX = totalW - framePad - innerPadX - titleBoxW;
    const logoRowH = 56;
    const titleRowH = 34;
    const metaRowH = 32;
    const boxTotalH = logoRowH + titleRowH + metaRowH;

    const sheetTitle = (sheetFrame.title || "STRUKTUR ORGANISASI").toUpperCase();
    const sheetSubtitle = resolveSheetSubtitle(
      treeResult,
      branding,
      sheetFrame.subtitle
    );
    const docNum =
      sheetFrame.documentNumber || branding.soVersion || "RDA-FRM-ODC-04 R.00";
    const effDate = sheetFrame.effectiveDateLabel || "-";

    elements.push(`  <g id="title-block">`);
    elements.push(
      `    <rect x="${rightX}" y="${headerY}" width="${titleBoxW}" height="${boxTotalH}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.2" />`
    );
    elements.push(
      `    <line x1="${rightX}" y1="${headerY + logoRowH}" x2="${rightX + titleBoxW}" y2="${headerY + logoRowH}" stroke="#0F172A" stroke-width="1" />`
    );
    elements.push(
      `    <line x1="${rightX}" y1="${headerY + logoRowH + titleRowH}" x2="${rightX + titleBoxW}" y2="${headerY + logoRowH + titleRowH}" stroke="#0F172A" stroke-width="1" />`
    );

    if (sheetFrame.logoHref) {
      elements.push(
        `    <image href="${escapeXml(sheetFrame.logoHref)}" x="${rightX + 24}" y="${headerY + 7}" width="${titleBoxW - 48}" height="${logoRowH - 14}" preserveAspectRatio="xMidYMid meet" />`
      );
    } else {
      elements.push(
        `    <text x="${rightX + titleBoxW / 2}" y="${headerY + 34}" text-anchor="middle" font-family="${font}" font-size="16" font-weight="800" fill="${branding.primaryDarkColor}">Reethau</text>`
      );
    }

    const subtitleTrim =
      sheetSubtitle.length > 32 ? `${sheetSubtitle.slice(0, 31)}…` : sheetSubtitle;
    elements.push(
      `    <text x="${rightX + titleBoxW / 2}" y="${headerY + logoRowH + 14}" text-anchor="middle" font-family="${font}" font-size="9.5" font-weight="700" fill="#0F172A">${escapeXml(sheetTitle)}</text>`
    );
    elements.push(
      `    <text x="${rightX + titleBoxW / 2}" y="${headerY + logoRowH + 27}" text-anchor="middle" font-family="${font}" font-size="9.5" font-weight="700" fill="#0F172A">${escapeXml(subtitleTrim)}</text>`
    );
    elements.push(
      `    <text x="${rightX + titleBoxW / 2}" y="${headerY + logoRowH + titleRowH + 13}" text-anchor="middle" font-family="${font}" font-size="8.5" font-weight="700" fill="#0F172A">${escapeXml(`No Doc: ${docNum}`)}</text>`
    );
    elements.push(
      `    <text x="${rightX + titleBoxW / 2}" y="${headerY + logoRowH + titleRowH + 25.5}" text-anchor="middle" font-family="${font}" font-size="8.5" font-weight="700" fill="#0F172A">${escapeXml(`Berlaku: ${effDate}`)}</text>`
    );
    elements.push(`  </g>`);
  }

  // 3. Horizontal Dotted Grade Swimlanes
  if (layout.gradeBands.length > 0 && rankdir === "TB") {
    const lineStartX = useFrame ? framePad + 14 : 10;
    const lineEndX = useFrame ? totalW - framePad - 14 : totalW - 10;
    const labelX = useFrame ? framePad + 24 : 18;

    elements.push(`  <g id="grade-bands">`);
    layout.gradeBands.forEach((band, idx) => {
      const yTop = chartOffsetY + band.yTop;
      const yBottom = chartOffsetY + band.yBottom;
      const labelY = chartOffsetY + band.labelY;

      elements.push(
        `    <line x1="${lineStartX}" y1="${yTop}" x2="${lineEndX}" y2="${yTop}" stroke="#64748B" stroke-width="1.25" stroke-dasharray="2 6" />`
      );
      elements.push(
        `    <text x="${labelX}" y="${labelY + 4}" font-family="${font}" font-size="${compact ? 10 : 12}" font-weight="600" fill="#334155">${escapeXml(band.label)}</text>`
      );

      if (idx === layout.gradeBands.length - 1) {
        elements.push(
          `    <line x1="${lineStartX}" y1="${yBottom}" x2="${lineEndX}" y2="${yBottom}" stroke="#64748B" stroke-width="1.25" stroke-dasharray="2 6" />`
        );
      }
    });
    elements.push(`  </g>`);
  }

  // 4. Orthogonal Bus-Bar Structural Edges + Optional Functional Dashed Edges
  const busPaths = buildOrthogonalBusEdges(layout.nodes, layout.edges, rankdir);
  elements.push(`  <g id="edges" transform="translate(${chartOffsetX}, ${chartOffsetY})">`);
  for (const d of busPaths) {
    elements.push(
      `    <path d="${d}" fill="none" stroke="#1E293B" stroke-width="1.35" stroke-linejoin="miter" stroke-linecap="square" />`
    );
  }

  const nodeMap = new Map(layout.nodes.map((n) => [n.id, n]));
  for (const pNode of layout.nodes) {
    const funcParentId = pNode.node.item.functionalParentId;
    if (!funcParentId) continue;
    const source = nodeMap.get(funcParentId);
    if (!source) continue;
    const sx = source.x + source.width / 2;
    const sy = source.y + source.height;
    const tx = pNode.x + pNode.width / 2;
    const ty = pNode.y;
    const ctrlY = Math.round((sy + ty) / 2);
    elements.push(
      `    <path d="M ${sx} ${sy} C ${sx} ${ctrlY}, ${tx} ${ctrlY}, ${tx} ${ty}" fill="none" stroke="#0284C7" stroke-width="1.3" stroke-dasharray="5 4" />`
    );
  }
  elements.push(`  </g>`);

  // 5. Reethau Official Green Nodes
  elements.push(`  <g id="nodes" transform="translate(${chartOffsetX}, ${chartOffsetY})">`);
  for (const pNode of layout.nodes) {
    const { x, y, width: w, height: h, node } = pNode;
    const { item } = node;
    const isHighlighted = Boolean(
      highlightPositionId && item.positionId === highlightPositionId
    );
    const isAssistant = item.nodeType === "assistant";

    const fill = isHighlighted
      ? "#CBE9D6"
      : isAssistant
        ? "#F0F9FF"
        : "#DCEEE3";
    const stroke = isHighlighted
      ? branding.primaryColor
      : isAssistant
        ? "#0284C7"
        : "#1E293B";
    const strokeWidth = isHighlighted ? 2.2 : 1.25;
    const strokeDashAttr =
      isAssistant && !isHighlighted ? ` stroke-dasharray="4 3"` : "";

    const holderLines: Array<{ text: string; color: string }> = [];
    if (showHolders) {
      if (item.isVacant) {
        holderLines.push({ text: "Vacant", color: "#DC2626" });
      } else {
        const visible = item.holderNames.slice(0, 4);
        const multi = item.holderNames.length > 1;
        visible.forEach((hName, idx) => {
          const raw = multi ? `${idx + 1}. ${hName}` : hName;
          const clipped = raw.length > 26 ? `${raw.slice(0, 25)}…` : raw;
          holderLines.push({ text: clipped, color: "#0F172A" });
        });
        if (item.holderNames.length > visible.length) {
          holderLines.push({
            text: `+${item.holderNames.length - visible.length} lainnya`,
            color: branding.primaryDarkColor,
          });
        }
      }
    }

    const titleLines = wrapTextLines(item.positionName, compact ? 22 : 25, 2);
    const holderFontSize = compact ? 9 : 10;
    const holderLineH = compact ? 11.5 : 13;
    const titleFontSize = compact ? 8.8 : 9.8;
    const titleLineH = compact ? 11 : 12.5;

    const totalTextH =
      holderLines.length * holderLineH +
      (holderLines.length > 0 ? 2 : 0) +
      titleLines.length * titleLineH;

    let cursorY = Math.round((h - totalTextH) / 2) + holderFontSize - 1;
    const cx = Math.round(w / 2);

    const parts: string[] = [];
    parts.push(`    <g transform="translate(${x}, ${y})">`);
    parts.push(
      `      <rect x="0" y="0" width="${w}" height="${h}" rx="2" ry="2" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}"${strokeDashAttr} />`
    );

    for (const hLine of holderLines) {
      parts.push(
        `      <text x="${cx}" y="${cursorY}" text-anchor="middle" font-family="${font}" font-size="${holderFontSize}" font-weight="700" fill="${hLine.color}">${escapeXml(hLine.text)}</text>`
      );
      cursorY += holderLineH;
    }

    if (holderLines.length > 0) {
      cursorY += 2;
    }

    for (const tLine of titleLines) {
      parts.push(
        `      <text x="${cx}" y="${cursorY}" text-anchor="middle" font-family="${font}" font-size="${titleFontSize}" font-weight="${showHolders ? "400" : "700"}" fill="#1E293B">${escapeXml(tLine)}</text>`
      );
      cursorY += titleLineH;
    }

    parts.push(`    </g>`);
    elements.push(parts.join("\n"));
  }
  elements.push(`  </g>`);

  // 6. Bottom-Left Paraf Box (4 small cells)
  if (useFrame && sheetFrame?.includeSignatures !== false) {
    const parafX = framePad + innerPadX;
    const parafY = totalH - framePad - 40;
    const cellW = 34;
    const cellH = 16;

    elements.push(`  <g id="paraf-box">`);
    elements.push(
      `    <text x="${parafX}" y="${parafY + 9}" font-family="${font}" font-size="10" font-weight="600" fill="#0F172A">Paraf</text>`
    );
    elements.push(
      `    <rect x="${parafX}" y="${parafY + 14}" width="${cellW * 4}" height="${cellH}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.2" />`
    );
    for (let i = 1; i < 4; i++) {
      elements.push(
        `    <line x1="${parafX + i * cellW}" y1="${parafY + 14}" x2="${parafX + i * cellW}" y2="${parafY + 14 + cellH}" stroke="#0F172A" stroke-width="1" />`
      );
    }
    elements.push(`  </g>`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" preserveAspectRatio="xMidYMid meet">
${elements.join("\n")}
</svg>`;

  return {
    svg,
    width: totalW,
    height: totalH,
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
