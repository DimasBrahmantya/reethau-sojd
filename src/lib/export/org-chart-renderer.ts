import "server-only";

import { Resvg } from "@resvg/resvg-js";
import { buildOrgChartTree } from "@/lib/org-chart/tree";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
  OrgChartTreeNode,
} from "@/lib/org-chart/types";
import {
  buildOrgChartSvgFromTree,
  type OrgChartSvgOptions,
} from "./org-chart-svg";
import type { RenderedChartImage } from "./types";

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
    font: {
      loadSystemFonts: true,
      defaultFontFamily: "Segoe UI",
      sansSerifFamily: "Arial",
    },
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
  options: OrgChartSvgOptions
): RenderedOrgChartBundle {
  const fullTree = buildOrgChartTree(positions, departments);
  const fullSvg = buildOrgChartSvgFromTree(fullTree, options);
  const fullPng = renderSvgToPngBuffer(fullSvg.svg, fullSvg.width);

  const overview: RenderedChartImage = {
    pngBuffer: fullPng.pngBuffer,
    svg: fullSvg.svg,
    width: fullPng.width,
    height: fullPng.height,
    title: "Struktur Organisasi Lengkap",
  };

  const branchCharts: RenderedChartImage[] = [];

  // Split into readable sub-branch pages when the full chart is large
  const isLargeChart =
    fullTree.flatNodes.length > 18 || fullSvg.width > 2200 || fullSvg.height > 1500;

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
