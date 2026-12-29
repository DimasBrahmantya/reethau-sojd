"use client";

import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { AlertTriangle, FileText } from "lucide-react";
import type {
  OrgChartGradeBand,
  OrgChartTreeNode,
} from "@/lib/org-chart/types";
import { cn } from "@/lib/utils/cn";

export interface OrgFlowNodeData extends Record<string, unknown> {
  treeNode: OrgChartTreeNode;
  rankdir: "TB" | "LR";
  isAdmin: boolean;
  isDraggable: boolean;
  isDropTarget: boolean;
  isDimmed: boolean;
  isMatched: boolean;
  onOpenJd: (positionId: string) => void;
}

export interface GradeBandsNodeData extends Record<string, unknown> {
  gradeBands: OrgChartGradeBand[];
  width: number;
  height: number;
}

export type OrgFlowNode = Node<OrgFlowNodeData, "orgNode">;
export type GradeBandsFlowNode = Node<GradeBandsNodeData, "gradeBands">;

function GradeBandsNodeComponent({ data }: NodeProps<GradeBandsFlowNode>) {
  const { gradeBands, width, height } = data;
  if (gradeBands.length === 0) return null;

  return (
    <div
      style={{ width, height }}
      className="pointer-events-none relative select-none"
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible"
      >
        {gradeBands.map((band, idx) => (
          <g key={band.label}>
            <line
              x1={12}
              y1={band.yTop}
              x2={width - 12}
              y2={band.yTop}
              stroke="#64748B"
              strokeWidth={1.25}
              strokeDasharray="2 5"
            />
            <text
              x={22}
              y={band.labelY + 4}
              fontSize={12}
              fontWeight={600}
              fill="#334155"
              fontFamily="var(--font-inter), system-ui, sans-serif"
            >
              {band.label}
            </text>
            {idx === gradeBands.length - 1 && (
              <line
                x1={12}
                y1={band.yBottom}
                x2={width - 12}
                y2={band.yBottom}
                stroke="#64748B"
                strokeWidth={1.25}
                strokeDasharray="2 5"
              />
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

export const GradeBandsNode = memo(GradeBandsNodeComponent);

function OrgChartNodeComponent({ data, selected }: NodeProps<OrgFlowNode>) {
  const {
    treeNode,
    rankdir,
    isAdmin,
    isDraggable,
    isDropTarget,
    isDimmed,
    isMatched,
    onOpenJd,
  } = data;
  const { item, hasError } = treeNode;
  const isAssistant = item.nodeType === "assistant";

  const targetPos = rankdir === "LR" ? Position.Left : Position.Top;
  const sourcePos = rankdir === "LR" ? Position.Right : Position.Bottom;

  const displayedHolders = item.holderNames.slice(0, 3);
  const extraHoldersCount = Math.max(0, item.holderNames.length - 3);
  const hasMultipleHolders = item.holderNames.length > 1;
  const canOpenJd = isAdmin || item.activeJdVersion !== null;

  return (
    <div
      role="button"
      tabIndex={0}
      title={`${item.positionName}${item.departmentName ? ` · ${item.departmentName}` : ""}${item.grade ? ` · ${item.grade}` : ""}`}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && canOpenJd) {
          e.preventDefault();
          onOpenJd(item.positionId);
        }
      }}
      className={cn(
        "group relative flex h-full w-full flex-col items-center justify-center rounded-[4px] border px-2.5 py-2 text-center transition-all duration-150 select-none",
        isDraggable
          ? "cursor-grab active:cursor-grabbing"
          : canOpenJd
            ? "cursor-pointer"
            : "cursor-default",
        hasError
          ? "border-destructive bg-danger-soft/70"
          : isDropTarget
            ? "border-primary bg-brand-soft ring-2 ring-primary ring-offset-2"
            : selected || isMatched
              ? "border-primary bg-[#CBE9D6] ring-2 ring-primary/40"
              : isAssistant
                ? "border-dashed border-sky-600 bg-sky-50 hover:border-sky-700"
                : "border-slate-800 bg-[#DCEEE3] hover:border-primary hover:bg-[#CFE8D8]",
        isDimmed && "opacity-30"
      )}
    >
      {/* Invalid structure badge */}
      {hasError && (
        <span
          title="Struktur hierarki atau divisi pada node ini tidak valid"
          className="absolute -top-2.5 right-1.5 inline-flex items-center gap-0.5 rounded-full border border-danger-border bg-danger-soft px-1.5 py-0.5 text-[9px] font-bold text-destructive"
        >
          <AlertTriangle className="h-2.5 w-2.5" />
          Invalid
        </span>
      )}

      {/* Subtle active JD indicator on top-right corner */}
      {!hasError && item.activeJdVersion !== null && (
        <span
          title={`Buka JD Aktif v${item.activeJdVersion}`}
          className="absolute -top-2 right-1.5 inline-flex items-center gap-0.5 rounded bg-primary px-1.5 py-0.25 text-[9px] font-semibold text-white shadow-xs"
        >
          <FileText className="h-2.5 w-2.5" />v{item.activeJdVersion}
        </span>
      )}

      {/* Holder name(s) or red Vacant label (Reethau SO model) */}
      <div className="w-full space-y-0.5">
        {item.isVacant ? (
          <p className="text-[11px] font-bold leading-tight text-red-600">
            Vacant
          </p>
        ) : (
          <>
            {displayedHolders.map((name, idx) => (
              <p
                key={`${item.positionId}-h-${idx}`}
                className="truncate text-[11px] font-bold leading-tight text-slate-900"
              >
                {hasMultipleHolders ? `${idx + 1}. ${name}` : name}
              </p>
            ))}
            {extraHoldersCount > 0 && (
              <p className="text-[10px] font-semibold leading-tight text-brand-text">
                +{extraHoldersCount} lainnya
              </p>
            )}
          </>
        )}

        {/* Position Title */}
        <p className="line-clamp-2 text-[10.5px] font-normal leading-tight text-slate-800">
          {item.positionName}
        </p>
      </div>

      {/* Handles for crisp orthogonal connectors */}
      <Handle
        type="target"
        position={targetPos}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-transparent !opacity-0"
      />
      <Handle
        type="source"
        position={sourcePos}
        isConnectable={false}
        className="!h-1.5 !w-1.5 !border-0 !bg-transparent !opacity-0"
      />
    </div>
  );
}

export const OrgChartNode = memo(OrgChartNodeComponent);
