"use client";

import { memo } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { AlertTriangle, FileText } from "lucide-react";
import type { OrgChartTreeNode } from "@/lib/org-chart/types";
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

export type OrgFlowNode = Node<OrgFlowNodeData, "orgNode">;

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
  const { item, depth, hasError } = treeNode;

  const isRoot = depth === 0;
  const isLevel2 = depth === 1;
  const isCompact = depth >= 2;
  const isAssistant = item.nodeType === "assistant";

  const targetPos = rankdir === "LR" ? Position.Left : Position.Top;
  const sourcePos = rankdir === "LR" ? Position.Right : Position.Bottom;

  const displayedHolders = item.holderNames.slice(0, 3);
  const extraHoldersCount = Math.max(0, item.holderNames.length - 3);

  const jdHint = item.activeJdVersion
    ? `JD Aktif v${item.activeJdVersion} · Klik buka JD`
    : isAdmin && item.draftJdVersion
      ? `Draft JD v${item.draftJdVersion} · Klik kelola JD`
      : "Belum ada JD aktif";

  const canOpenJd = isAdmin || item.activeJdVersion !== null;

  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if ((e.key === "Enter" || e.key === " ") && canOpenJd) {
          e.preventDefault();
          onOpenJd(item.positionId);
        }
      }}
      className={cn(
        "group relative flex h-full w-full flex-col overflow-visible rounded-[10px] border text-left transition-all duration-150 select-none",
        isDraggable
          ? "cursor-grab active:cursor-grabbing"
          : canOpenJd
            ? "cursor-pointer"
            : "cursor-default",
        // Base border & background per tier (docs/design.md §5.6)
        hasError
          ? "border-destructive bg-danger-soft/50"
          : isDropTarget
            ? "border-primary bg-brand-tint ring-2 ring-primary ring-offset-2"
            : selected || isMatched
              ? "border-primary bg-brand-tint"
              : item.isVacant
                ? "border-warning-border bg-card hover:border-warning"
                : isRoot
                  ? "border-brand-dark bg-card hover:border-primary"
                  : isAssistant
                    ? "border-dashed border-sky-400 bg-sky-50/40 hover:border-sky-600"
                    : "border-input bg-card hover:border-primary/70",
        isDimmed && "opacity-35"
      )}
    >
      {/* Root inverted green triangle marker per docs/design.md §2.5 & §5.6 */}
      {isRoot && !hasError && rankdir === "TB" && (
        <svg
          aria-hidden="true"
          viewBox="0 0 16 12"
          className="pointer-events-none absolute -top-3.5 left-1/2 h-3 w-4 -translate-x-1/2"
        >
          <polygon points="0,0 16,0 8,12" fill="var(--brand-accent)" />
        </svg>
      )}

      {/* Top accent bar for Root and Level 2 */}
      {(isRoot || isLevel2) && (
        <div
          className={cn(
            "h-[6px] w-full shrink-0 rounded-t-[9px]",
            hasError
              ? "bg-destructive"
              : isRoot
                ? "bg-brand-dark"
                : item.isVacant
                  ? "bg-warning"
                  : selected || isMatched
                    ? "bg-brand-secondary"
                    : "bg-brand-accent"
          )}
        />
      )}

      {/* Invalid structure badge */}
      {hasError && (
        <span
          title="Struktur hierarki atau divisi pada node ini tidak valid"
          className="absolute -top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full border border-danger-border bg-danger-soft px-2 py-0.5 text-[10px] font-bold text-destructive"
        >
          <AlertTriangle className="h-3 w-3" />
          Tidak Valid
        </span>
      )}

      {/* Card Body */}
      <div
        className={cn(
          "flex flex-1 flex-col justify-between",
          isCompact ? "px-3.5 py-2.5" : "px-4 py-3"
        )}
      >
        <div>
          {/* Department label + optional Assistant / Multi-holder badges */}
          <div className="flex items-center justify-between gap-1.5">
            <p
              className={cn(
                "truncate font-bold tracking-wider uppercase",
                isRoot
                  ? "text-[11px] text-primary"
                  : isLevel2
                    ? "text-[10px] text-primary/90"
                    : "text-[10px] text-muted-foreground"
              )}
            >
              {item.departmentName ?? "Divisi Tidak Valid"}
            </p>
            <div className="flex shrink-0 items-center gap-1">
              {isAssistant && (
                <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-sky-700 uppercase">
                  Asisten
                </span>
              )}
              {item.holderNames.length > 1 && (
                <span
                  title={`${item.holderNames.length} pemegang jabatan`}
                  className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand-text tabular-nums"
                >
                  {item.holderNames.length}
                </span>
              )}
            </div>
          </div>

          {/* Position title */}
          <p
            className={cn(
              "mt-0.5 line-clamp-2 leading-snug font-bold text-foreground",
              isRoot
                ? "font-display text-[15px]"
                : isLevel2
                  ? "text-[14px]"
                  : "text-[13px]"
            )}
          >
            {item.positionName}
          </p>
        </div>

        {/* Holder(s) or Kosong pill */}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
          {item.isVacant ? (
            <span className="inline-flex items-center rounded-full bg-warning-soft px-2.5 py-0.5 text-[11px] font-semibold text-warning-foreground">
              Kosong
            </span>
          ) : (
            <div className="min-w-0 flex-1 space-y-0.5">
              {displayedHolders.map((name, idx) => (
                <p
                  key={`${item.positionId}-h-${idx}`}
                  className={cn(
                    "truncate text-slate-600",
                    isCompact ? "text-[11.5px]" : "text-[12.5px]"
                  )}
                >
                  {name}
                </p>
              ))}
              {extraHoldersCount > 0 && (
                <p className="text-[11px] font-medium text-muted-foreground">
                  +{extraHoldersCount} pemegang lainnya
                </p>
              )}
            </div>
          )}

          {isCompact && item.activeJdVersion !== null && (
            <span
              title={`Buka JD Aktif v${item.activeJdVersion}`}
              className="inline-flex shrink-0 items-center gap-0.5 rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-semibold text-brand-text"
            >
              <FileText className="h-2.5 w-2.5" />v{item.activeJdVersion}
            </span>
          )}
        </div>

        {/* JD Click Hint on Level 2 (and Root when JD exists) */}
        {isLevel2 && (
          <p
            className={cn(
              "mt-2 truncate border-t border-border/70 pt-1.5 text-[11px] font-medium",
              selected || isMatched
                ? "text-primary"
                : item.activeJdVersion
                  ? "text-muted-foreground group-hover:text-primary"
                  : "text-slate-400"
            )}
          >
            {jdHint}
          </p>
        )}
      </div>

      {/* Handles for orthogonal connectors */}
      <Handle
        type="target"
        position={targetPos}
        isConnectable={false}
        className="!h-2 !w-2 !border-0 !bg-slate-400 !opacity-0"
      />
      <Handle
        type="source"
        position={sourcePos}
        isConnectable={false}
        className="!h-2 !w-2 !border-0 !bg-slate-400 !opacity-0"
      />
    </div>
  );
}

export const OrgChartNode = memo(OrgChartNodeComponent);
