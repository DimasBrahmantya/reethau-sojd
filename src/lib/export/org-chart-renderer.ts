import "server-only";

import fs from "node:fs";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { buildOrgChartTree } from "@/lib/org-chart/tree";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
  OrgChartTreeNode,
} from "@/lib/org-chart/types";
import {
  buildOrgChartSvgFromTree,
  selectJdOrgChartPositions,
  type OrgChartSvgOptions,
} from "./org-chart-svg";
import { loadCompanyLogoPng } from "./template-config";
import type { RenderedChartImage } from "./types";

let cachedFontFiles: string[] | null = null;

function getBundledFontFiles(): string[] {
  if (cachedFontFiles !== null) return cachedFontFiles;
  const fontDir = path.join(process.cwd(), "public", "fonts");
  const candidates = [
    "Geist-Regular.ttf",
    "Geist-Bold.ttf",
    "Inter-Regular.ttf",
    "Inter-Bold.ttf",
  ];
  cachedFontFiles = candidates
    .map((file) => path.join(fontDir, file))
    .filter((filePath) => fs.existsSync(/* turbopackIgnore: true */ filePath));
  return cachedFontFiles;
}

function getResvgFontOptions() {
  const fontFiles = getBundledFontFiles();
  return {
    fontFiles,
    loadSystemFonts: true,
    defaultFontFamily: fontFiles.length > 0 ? "Geist" : "Segoe UI",
    sansSerifFamily: fontFiles.length > 0 ? "Geist" : "Arial",
  };
}

function renderSvgToPngBuffer(
  svg: string,
  logicalWidth: number
): { pngBuffer: Buffer; width: number; height: number } {
  // Render at 2x DPI (capped at 2600px wide) so printed output is sharp without excessive memory
  const targetWidth = Math.min(Math.max(Math.round(logicalWidth * 2), 900), 2600);

  const resvg = new Resvg(svg, {
    fitTo: {
      mode: "width",
      value: targetWidth,
    },
    background: "#FFFFFF",
    font: getResvgFontOptions(),
  });

  const pngData = resvg.render();
  const pngBuffer = Buffer.from(pngData.asPng());

  return {
    pngBuffer,
    width: pngData.width,
    height: pngData.height,
  };
}

function collectSubtreePositions(
  node: OrgChartTreeNode,
  out: OrgChartPositionItem[]
) {
  out.push(node.item);
  for (const child of node.children) {
    collectSubtreePositions(child, out);
  }
}

export interface RenderedOrgChartBundle {
  overview: RenderedChartImage;
  /** Additional per-branch detail charts when the full org chart is very large */
  branchCharts: RenderedChartImage[];
}

/**
 * Renders the organization chart to high-resolution PNG on the server using dagre + resvg.
 * If the org chart is large (> 18 nodes or wide layout), also renders readable per-branch
 * subtree PNGs so multi-page PDF/DOCX exports remain legible on A4 Landscape.
 */
export function renderOrgChartImages(
  positions: OrgChartPositionItem[],
  departments: OrgChartDepartmentItem[],
  options: OrgChartSvgOptions & { logoPath?: string | null }
): RenderedOrgChartBundle {
  let resolvedOptions: OrgChartSvgOptions = options;
  if (options.sheetFrame && !options.sheetFrame.logoHref) {
    const logoBuf = loadCompanyLogoPng(options.logoPath ?? null);
    if (logoBuf) {
      resolvedOptions = {
        ...options,
        sheetFrame: {
          ...options.sheetFrame,
          logoHref: `data:image/png;base64,${logoBuf.toString("base64")}`,
        },
      };
    }
  }

  const fullTree = buildOrgChartTree(positions, departments);
  const fullSvg = buildOrgChartSvgFromTree(fullTree, resolvedOptions);
  const fullPng = renderSvgToPngBuffer(fullSvg.svg, fullSvg.width);

  const overview: RenderedChartImage = {
    pngBuffer: fullPng.pngBuffer,
    svg: fullSvg.svg,
    width: fullPng.width,
    height: fullPng.height,
    title: "Struktur Organisasi Lengkap",
  };

  const branchCharts: RenderedChartImage[] = [];

  // Split into readable sub-branch pages only when the full chart is very large
  const isLargeChart =
    fullTree.flatNodes.length > 45 || fullSvg.width > 3600 || fullSvg.height > 2000;

  if (isLargeChart && fullTree.roots.length > 0) {
    for (const root of fullTree.roots) {
      for (const child of root.children) {
        const subItems: OrgChartPositionItem[] = [];
        collectSubtreePositions(child, subItems);

        // Only create a dedicated detail page for branches with 3+ positions
        if (subItems.length < 3) continue;

        const normalizedSubItems = subItems.map((item) =>
          item.positionId === child.item.positionId
            ? { ...item, parentPositionId: null }
            : item
        );

        const subTree = buildOrgChartTree(normalizedSubItems, departments);
        const subSvg = buildOrgChartSvgFromTree(subTree, options);
        const subPng = renderSvgToPngBuffer(subSvg.svg, subSvg.width);

        branchCharts.push({
          pngBuffer: subPng.pngBuffer,
          svg: subSvg.svg,
          width: subPng.width,
          height: subPng.height,
          title: `Detail Sub-Struktur: ${child.item.positionName} (${child.item.departmentName ?? "Divisi"})`,
        });
      }
    }
  }

  return {
    overview,
    branchCharts,
  };
}

/**
 * Renders the structural context org chart for a specific Job Description:
 * shows ALL positions (when <= 20 nodes) or full ancestor chain + all peers + all direct reports
 * with the target position highlighted, rendered at high DPI for crisp readability.
 */
export function renderMiniPositionChart(
  positionId: string,
  allPositions: OrgChartPositionItem[],
  departments: OrgChartDepartmentItem[],
  options: Omit<OrgChartSvgOptions, "rankdir" | "highlightPositionId">
): RenderedChartImage | null {
  const target = allPositions.find((p) => p.positionId === positionId);
  if (!target) return null;

  const subset = selectJdOrgChartPositions(positionId, allPositions);
  if (subset.length < 2) return null;

  const miniTree = buildOrgChartTree(subset, departments);
  const miniSvg = buildOrgChartSvgFromTree(miniTree, {
    ...options,
    rankdir: "TB",
    compact: true,
    highlightPositionId: target.positionId,
  });

  const targetWidth = Math.min(Math.max(Math.round(miniSvg.width * 2), 900), 2200);
  const resvg = new Resvg(miniSvg.svg, {
    fitTo: { mode: "width", value: targetWidth },
    background: "#FFFFFF",
    font: getResvgFontOptions(),
  });
  const pngData = resvg.render();

  return {
    pngBuffer: Buffer.from(pngData.asPng()),
    svg: miniSvg.svg,
    width: pngData.width,
    height: pngData.height,
    title: `Posisi dalam Struktur: ${target.positionName}`,
  };
}
