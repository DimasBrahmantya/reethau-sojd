"use client";

import "@xyflow/react/dist/style.css";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Background,
  BackgroundVariant,
  type Edge,
  MarkerType,
  type NodeMouseHandler,
  type NodeTypes,
  type OnNodeDrag,
  type OnNodesChange,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useViewport,
} from "@xyflow/react";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeftRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  GitFork,
  Hand,
  Loader2,
  Maximize2,
  Minus,
  MousePointer2,
  Plus,
  Search,
  X,
} from "lucide-react";
import {
  reparentPositionAction,
  swapPositionOrderAction,
} from "@/actions/positions";
import { PageTopbar } from "@/components/layout/page-topbar";
import {
  GradeBandsNode,
  OrgChartNode,
  type GradeBandsFlowNode,
  type OrgFlowNode,
} from "@/components/org-chart/org-chart-node";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { computeOrgChartLayout } from "@/lib/org-chart/layout";
import { buildOrgChartTree } from "@/lib/org-chart/tree";
import type {
  OrgChartDepartmentItem,
  OrgChartPositionItem,
} from "@/lib/org-chart/types";
import { cn } from "@/lib/utils/cn";

interface OrgChartViewerProps {
  departments: OrgChartDepartmentItem[];
  positions: OrgChartPositionItem[];
  isAdmin: boolean;
}

interface PendingDropAction {
  source: OrgChartPositionItem;
  target: OrgChartPositionItem;
  areSiblings: boolean;
  canSwap: boolean;
  canReparentToTarget: boolean;
}

type AnyOrgFlowNode = OrgFlowNode | GradeBandsFlowNode;

const NODE_TYPES: NodeTypes = {
  orgNode: OrgChartNode,
  gradeBands: GradeBandsNode,
};

function OrgChartCanvas({
  departments,
  positions,
  isAdmin,
}: OrgChartViewerProps) {
  const router = useRouter();
  const { zoomIn, zoomOut, fitView, getIntersectingNodes } = useReactFlow();
  const { zoom } = useViewport();

  const [rankdir, setRankdir] = useState<"TB" | "LR">("TB");
  const [panMode, setPanMode] = useState<boolean>(!isAdmin);
  const [selectedDeptId, setSelectedDeptId] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showIssues, setShowIssues] = useState(true);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [pendingDrop, setPendingDrop] = useState<PendingDropAction | null>(null);
  const [dragOverrides, setDragOverrides] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [toast, setToast] = useState<{
    type: "success" | "error";
    title: string;
    description: string;
  } | null>(null);
  const [isPending, startTransition] = useTransition();

  const showToast = useCallback(
    (type: "success" | "error", title: string, description: string) => {
      setToast({ type, title, description });
    },
    []
  );

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timer);
  }, [toast]);

  const treeResult = useMemo(
    () => buildOrgChartTree(positions, departments),
    [positions, departments]
  );

  const layoutResult = useMemo(
    () => computeOrgChartLayout(treeResult, { rankdir }),
    [treeResult, rankdir]
  );

  const positionById = useMemo(
    () => new Map(positions.map((p) => [p.positionId, p])),
    [positions]
  );

  const handleOpenJd = useCallback(
    (positionId: string) => {
      router.push(`/job-descriptions?positionId=${encodeURIComponent(positionId)}`);
    },
    [router]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasFilter = selectedDeptId !== "all" || normalizedQuery.length > 0;

  const flowNodes: AnyOrgFlowNode[] = useMemo(() => {
    const orgNodes: OrgFlowNode[] = layoutResult.nodes.map((positioned) => {
      const item = positioned.node.item;
      const matchesDept =
        selectedDeptId === "all" || item.departmentId === selectedDeptId;
      const matchesSearch =
        normalizedQuery.length === 0 ||
        item.positionName.toLowerCase().includes(normalizedQuery) ||
        (item.departmentName ?? "").toLowerCase().includes(normalizedQuery) ||
        item.holderNames.some((h) => h.toLowerCase().includes(normalizedQuery));

      const isMatched = hasFilter && matchesDept && matchesSearch;
      const isDimmed = hasFilter && !isMatched;

      return {
        id: positioned.id,
        type: "orgNode",
        position: { x: positioned.x, y: positioned.y },
        width: positioned.width,
        height: positioned.height,
        draggable: isAdmin && !panMode,
        selectable: true,
        data: {
          treeNode: positioned.node,
          rankdir,
          isAdmin,
          isDraggable: isAdmin && !panMode,
          isDropTarget: dropTargetId === positioned.id,
          isDimmed,
          isMatched,
          onOpenJd: handleOpenJd,
        },
      };
    });

    if (layoutResult.gradeBands.length > 0 && rankdir === "TB") {
      const bgNode: GradeBandsFlowNode = {
        id: "__grade_bands__",
        type: "gradeBands",
        position: { x: 0, y: 0 },
        width: layoutResult.width,
        height: layoutResult.height,
        draggable: false,
        selectable: false,
        focusable: false,
        zIndex: -1,
        data: {
          gradeBands: layoutResult.gradeBands,
          width: layoutResult.width,
          height: layoutResult.height,
        },
      };
      return [bgNode, ...orgNodes];
    }

    return orgNodes;
  }, [
    layoutResult.nodes,
    layoutResult.gradeBands,
    layoutResult.width,
    layoutResult.height,
    selectedDeptId,
    normalizedQuery,
    hasFilter,
    isAdmin,
    panMode,
    rankdir,
    dropTargetId,
    handleOpenJd,
  ]);

  const flowEdges: Edge[] = useMemo(() => {
    const structuralEdges: Edge[] = layoutResult.edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      type: "step",
      animated: false,
      style: {
        stroke: "#1E293B",
        strokeWidth: 1.5,
      },
    }));

    const nodeIds = new Set(layoutResult.nodes.map((n) => n.id));
    const functionalEdges: Edge[] = [];
    for (const pos of positions) {
      if (
        pos.functionalParentId &&
        nodeIds.has(pos.positionId) &&
        nodeIds.has(pos.functionalParentId)
      ) {
        functionalEdges.push({
          id: `func-${pos.functionalParentId}->${pos.positionId}`,
          source: pos.functionalParentId,
          target: pos.positionId,
          type: "default",
          animated: false,
          style: {
            stroke: "#0284C7",
            strokeWidth: 1.5,
            strokeDasharray: "6 4",
          },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 12,
            height: 12,
            color: "#0284C7",
          },
        });
      }
    }

    return [...structuralEdges, ...functionalEdges];
  }, [layoutResult.edges, layoutResult.nodes, positions]);

  const hasFunctionalEdges = useMemo(
    () => positions.some((p) => Boolean(p.functionalParentId)),
    [positions]
  );

  // Overlay temporary drag positions on top of dagre layout (no setState in effect)
  const displayNodes = useMemo(
    () =>
      flowNodes.map((node) => {
        const override = dragOverrides[node.id];
        return override ? { ...node, position: override } : node;
      }),
    [flowNodes, dragOverrides]
  );

  // Refit view cleanly whenever orientation or position count changes
  useEffect(() => {
    if (positions.length === 0) return;
    const raf = requestAnimationFrame(() => {
      fitView({ padding: 0.16, duration: 240, maxZoom: 1.15 });
    });
    return () => cancelAnimationFrame(raf);
  }, [rankdir, positions.length, fitView]);

  const isAncestorOf = useCallback(
    (ancestorId: string, descendantId: string): boolean => {
      let current = positionById.get(descendantId)?.parentPositionId ?? null;
      const visited = new Set<string>();
      while (current) {
        if (current === ancestorId) return true;
        if (visited.has(current)) break;
        visited.add(current);
        current = positionById.get(current)?.parentPositionId ?? null;
      }
      return false;
    },
    [positionById]
  );

  const handleNodeClick: NodeMouseHandler<AnyOrgFlowNode> = useCallback(
    (_event, clickedNode) => {
      if (clickedNode.type !== "orgNode") return;
      const item = clickedNode.data.treeNode.item;
      const canOpenJd = isAdmin || item.activeJdVersion !== null;
      if (canOpenJd) {
        handleOpenJd(item.positionId);
      }
    },
    [isAdmin, handleOpenJd]
  );

  const handleNodesChange: OnNodesChange<AnyOrgFlowNode> = useCallback(
    (changes) => {
      const updated = changes.applyTo(displayNodes);
      const nextOverrides: Record<string, { x: number; y: number }> = {};
      for (const n of updated) {
        if (n.type !== "orgNode") continue;
        const base = flowNodes.find((b) => b.id === n.id);
        if (
          base &&
          (base.position.x !== n.position.x || base.position.y !== n.position.y)
        ) {
          nextOverrides[n.id] = n.position;
        }
      }
      setDragOverrides(nextOverrides);
    },
    [displayNodes, flowNodes]
  );

  const handleNodeDrag: OnNodeDrag<AnyOrgFlowNode> = useCallback(
    (_event, draggedNode) => {
      if (!isAdmin || panMode || draggedNode.type !== "orgNode") return;
      const intersections = getIntersectingNodes(draggedNode).filter(
        (n) => n.id !== draggedNode.id && n.id !== "__grade_bands__"
      );
      setDropTargetId(intersections[0]?.id ?? null);
    },
    [isAdmin, panMode, getIntersectingNodes]
  );

  const handleNodeDragStop: OnNodeDrag<AnyOrgFlowNode> = useCallback(
    (_event, draggedNode) => {
      if (!isAdmin || panMode || draggedNode.type !== "orgNode") return;

      const intersections = getIntersectingNodes(draggedNode).filter(
        (n) => n.id !== draggedNode.id && n.id !== "__grade_bands__"
      );
      const targetFlowNode = intersections[0];
      setDropTargetId(null);

      // Snap back visually to symmetric tree layout while confirming
      setDragOverrides({});

      if (!targetFlowNode) return;

      const source = positionById.get(draggedNode.id);
      const target = positionById.get(targetFlowNode.id);
      if (!source || !target) return;

      const sourceIsAncestor = isAncestorOf(source.positionId, target.positionId);
      const targetIsAncestor = isAncestorOf(target.positionId, source.positionId);

      setPendingDrop({
        source,
        target,
        areSiblings: source.parentPositionId === target.parentPositionId,
        canSwap: !sourceIsAncestor && !targetIsAncestor,
        canReparentToTarget: !sourceIsAncestor,
      });
    },
    [isAdmin, panMode, getIntersectingNodes, positionById, isAncestorOf]
  );

  const handleConfirmSwap = () => {
    if (!pendingDrop) return;
    const { source, target } = pendingDrop;
    setPendingDrop(null);

    startTransition(async () => {
      const res = await swapPositionOrderAction({
        sourceId: source.positionId,
        targetId: target.positionId,
      });
      if (res.success) {
        showToast(
          "success",
          "Urutan Jabatan Disinkronkan",
          res.message ?? "Urutan jabatan berhasil ditukar."
        );
        router.refresh();
      } else {
        showToast(
          "error",
          "Gagal Menukar Urutan",
          res.error ?? "Terjadi kesalahan saat menukar urutan jabatan."
        );
      }
    });
  };

  const handleConfirmReparent = (newParentId: string | null) => {
    if (!pendingDrop) return;
    const { source } = pendingDrop;
    setPendingDrop(null);

    startTransition(async () => {
      const res = await reparentPositionAction({
        id: source.positionId,
        parentPositionId: newParentId,
      });
      if (res.success) {
        showToast(
          "success",
          "Hierarki Disinkronkan",
          res.message ?? "Relasi atasan jabatan berhasil diperbarui."
        );
        router.refresh();
      } else {
        showToast(
          "error",
          "Perubahan Hierarki Ditolak",
          res.error ?? "Gagal memperbarui atasan langsung."
        );
      }
    });
  };

  const zoomPercent = Math.round(zoom * 100);
  const errorCount = treeResult.issues.filter(
    (i) => i.severity === "error"
  ).length;
  const warningCount = treeResult.issues.filter(
    (i) => i.severity === "warning"
  ).length;

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title="Bagan Struktur Organisasi (SO)"
        subtitle="Layout hierarki otomatis (dagre) · Zoom, pan, fit view · Klik kotak untuk membuka Job Description"
        actions={
          <div className="flex items-center gap-2">
            {isAdmin && (
              <Button asChild variant="outline" size="sm" className="h-9">
                <Link href="/positions">Kelola Jabatan</Link>
              </Button>
            )}
            <Button asChild size="sm" className="h-9 gap-1.5">
              <Link href="/export?type=so">
                <Download className="h-4 w-4" />
                Export Bagan SO
              </Link>
            </Button>
          </div>
        }
      />

      <div className="flex w-full flex-1 flex-col gap-4 px-6 py-5 xl:px-8">
        {/* Validation Diagnostics Panel (shown only when structural issues/warnings exist) */}
        {treeResult.issues.length > 0 && (
          <div
            className={cn(
              "rounded-xl border px-4 py-3",
              treeResult.hasErrors
                ? "border-danger-border bg-danger-soft/70"
                : "border-warning-border/60 bg-warning-surface"
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <AlertTriangle
                  className={cn(
                    "h-4 w-4 shrink-0",
                    treeResult.hasErrors ? "text-destructive" : "text-warning"
                  )}
                />
                <p
                  className={cn(
                    "text-[13px] font-semibold",
                    treeResult.hasErrors
                      ? "text-danger-title"
                      : "text-warning-foreground"
                  )}
                >
                  Validasi Struktur Organisasi:{" "}
                  {errorCount > 0 && `${errorCount} struktur tidak valid`}
                  {errorCount > 0 && warningCount > 0 && " · "}
                  {warningCount > 0 && `${warningCount} peringatan root`}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <Link
                    href="/positions"
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Perbaiki di Master Jabatan →
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setShowIssues((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-slate-700 hover:bg-secondary"
                >
                  {showIssues ? "Sembunyikan" : "Lihat Detail"}
                  {showIssues ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {showIssues && (
              <ul className="mt-2.5 space-y-1.5 border-t border-border/60 pt-2.5 text-xs">
                {treeResult.issues.map((issue, idx) => (
                  <li
                    key={`${issue.code}-${issue.positionId ?? idx}`}
                    className="flex items-start gap-2 text-slate-700"
                  >
                    <span
                      className={cn(
                        "mt-0.5 inline-flex shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
                        issue.severity === "error"
                          ? "bg-danger-circle text-destructive"
                          : "bg-warning-soft text-warning-foreground"
                      )}
                    >
                      {issue.severity === "error" ? "Error" : "Info"}
                    </span>
                    <span>{issue.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari jabatan, divisi, pemegang..."
                className="h-9 bg-card pl-8 pr-8 text-[13px]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter divisi"
              value={selectedDeptId}
              onChange={(e) => setSelectedDeptId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-card px-3 text-[13px] font-medium text-foreground focus:border-primary focus:outline-none"
            >
              <option value="all">
                Semua Divisi ({treeResult.stats.total} Jabatan)
              </option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name}
                </option>
              ))}
            </select>

            {hasFilter && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDeptId("all");
                  setSearchQuery("");
                }}
                className="cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium text-primary hover:bg-brand-soft"
              >
                Reset Filter
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRankdir((d) => (d === "TB" ? "LR" : "TB"))}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-input bg-card px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-secondary"
              title="Ubah orientasi layout dagre"
            >
              {rankdir === "TB" ? (
                <>
                  <ArrowDownUp className="h-3.5 w-3.5 text-primary" />
                  Vertikal (Atas-Bawah)
                </>
              ) : (
                <>
                  <ArrowLeftRight className="h-3.5 w-3.5 text-primary" />
                  Horizontal (Kiri-Kanan)
                </>
              )}
            </button>
          </div>
        </div>

        {/* Org Chart Canvas — Crisp white background for maximum readability */}
        <div className="relative h-[calc(100vh-250px)] min-h-[540px] w-full overflow-hidden rounded-xl border border-input bg-white">
          {positions.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-soft text-primary">
                <GitFork className="h-7 w-7" />
              </div>
              <h2 className="mt-4 font-display text-[17px] font-bold text-foreground">
                Belum Ada Data Struktur Organisasi
              </h2>
              <p className="mt-1.5 max-w-md text-[13px] text-muted-foreground">
                Tambahkan data jabatan beserta relasi atasan langsung untuk
                menampilkan bagan hierarki perusahaan secara otomatis.
              </p>
              {isAdmin && (
                <Button asChild className="mt-5 h-9">
                  <Link href="/positions">+ Tambah Jabatan Pertama</Link>
                </Button>
              )}
            </div>
          ) : (
            <>
              <ReactFlow
                className="bg-white"
                style={{ backgroundColor: "#FFFFFF", colorScheme: "light" }}
                nodes={displayNodes}
                edges={flowEdges}
                nodeTypes={NODE_TYPES}
                onNodesChange={handleNodesChange}
                onNodeClick={handleNodeClick}
                onNodeDrag={handleNodeDrag}
                onNodeDragStop={handleNodeDragStop}
                fitView
                fitViewOptions={{ padding: 0.16, maxZoom: 1.15 }}
                minZoom={0.25}
                maxZoom={1.75}
                panOnDrag
                nodesDraggable={isAdmin && !panMode}
                nodesConnectable={false}
                elementsSelectable
                proOptions={{ hideAttribution: true }}
              >
                <Background
                  variant={BackgroundVariant.Dots}
                  gap={20}
                  size={1}
                  color="#CBD5E1"
                  bgColor="#FFFFFF"
                />
              </ReactFlow>

              {/* Top-Left Pill — Admin Sync Info or User Read-Only */}
              <div className="pointer-events-none absolute top-3.5 left-3.5 z-10 max-w-[calc(100%-240px)]">
                {isAdmin ? (
                  <div className="inline-flex items-center gap-2 rounded-full border border-brand-secondary/50 bg-card/95 px-3.5 py-1.5 text-xs font-medium text-brand-dark backdrop-blur-xs">
                    {isPending ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-primary" />
                    )}
                    <span className="truncate">
                      Atur Posisi (Drag &amp; Tukar): tersinkronisasi otomatis ke
                      Jabatan
                    </span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/95 px-3.5 py-1.5 text-xs font-medium text-slate-600 backdrop-blur-xs">
                    <span className="h-2 w-2 rounded-full bg-slate-400" />
                    <span>Klik kotak jabatan untuk membuka JD aktif</span>
                  </div>
                )}
              </div>

              {/* Top-Right Pill — Legend (Terisi / Kosong / Koordinasi) per docs/design.md §5.6 */}
              <div className="pointer-events-none absolute top-3.5 right-3.5 z-10">
                <div className="inline-flex h-[34px] items-center gap-3.5 rounded-full border border-border bg-card/95 px-4 text-xs font-semibold backdrop-blur-xs">
                  <span className="inline-flex items-center gap-1.5 text-primary">
                    <span className="h-2 w-2 rounded-full bg-primary" />
                    Terisi ({treeResult.stats.filled})
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-warning">
                    <span className="h-2 w-2 rounded-full bg-warning" />
                    Kosong ({treeResult.stats.vacant})
                  </span>
                  {hasFunctionalEdges && (
                    <span className="inline-flex items-center gap-1.5 text-sky-700">
                      <span className="h-0.5 w-3.5 border-t-2 border-dashed border-sky-600" />
                      Koordinasi
                    </span>
                  )}
                </div>
              </div>

              {/* Bottom-Left Controls Bar — + | - | 100% | Fit View | Pan per docs/design.md §5.6 */}
              <div className="absolute bottom-3.5 left-3.5 z-10">
                <div className="inline-flex h-10 items-center divide-x divide-border rounded-lg border border-input bg-card text-xs font-medium text-slate-700">
                  <button
                    type="button"
                    onClick={() => zoomIn({ duration: 180 })}
                    aria-label="Perbesar"
                    title="Perbesar (Zoom In)"
                    className="flex h-full w-9 cursor-pointer items-center justify-center rounded-l-lg transition-colors hover:bg-secondary"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => zoomOut({ duration: 180 })}
                    aria-label="Perkecil"
                    title="Perkecil (Zoom Out)"
                    className="flex h-full w-9 cursor-pointer items-center justify-center transition-colors hover:bg-secondary"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="flex h-full min-w-[54px] items-center justify-center px-2 font-semibold text-foreground tabular-nums">
                    {zoomPercent}%
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      fitView({ padding: 0.16, duration: 240, maxZoom: 1.15 })
                    }
                    className="flex h-full cursor-pointer items-center gap-1.5 px-3 transition-colors hover:bg-secondary"
                    title="Sesuaikan tampilan bagan ke layar"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>Fit View</span>
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setPanMode((p) => !p)}
                      className={cn(
                        "flex h-full cursor-pointer items-center gap-1.5 rounded-r-lg px-3 transition-colors",
                        panMode
                          ? "bg-brand-soft font-semibold text-brand-text"
                          : "hover:bg-secondary"
                      )}
                      title={
                        panMode
                          ? "Mode Pan aktif — klik untuk beralih ke mode Drag & Tukar"
                          : "Mode Drag & Tukar aktif — klik untuk beralih ke mode Pan"
                      }
                    >
                      {panMode ? (
                        <>
                          <Hand className="h-3.5 w-3.5" />
                          <span>Pan</span>
                        </>
                      ) : (
                        <>
                          <MousePointer2 className="h-3.5 w-3.5" />
                          <span>Atur</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Admin Drag & Drop Sync Confirmation Dialog */}
      <Dialog
        open={Boolean(pendingDrop)}
        onOpenChange={(open) => {
          if (!open) setPendingDrop(null);
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[17px]">
              Sinkronkan Perubahan Posisi Bagan
            </DialogTitle>
            <DialogDescription className="text-[13px]">
              {pendingDrop && (
                <>
                  Anda menarik jabatan{" "}
                  <span className="font-semibold text-foreground">
                    {pendingDrop.source.positionName}
                  </span>{" "}
                  ke atas{" "}
                  <span className="font-semibold text-foreground">
                    {pendingDrop.target.positionName}
                  </span>
                  . Pilih perubahan yang akan disimpan ke Master Jabatan:
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {pendingDrop && (
            <div className="space-y-2.5 py-2">
              {pendingDrop.canSwap && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleConfirmSwap}
                  className="flex w-full cursor-pointer items-start gap-3 rounded-lg border border-primary bg-brand-tint p-3.5 text-left transition-colors hover:bg-brand-soft"
                >
                  <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-[13px] font-semibold text-brand-dark">
                      {pendingDrop.areSiblings
                        ? "Tukar Posisi Sejajar (Kiri–Kanan)"
                        : "Tukar Posisi & Atasan"}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {pendingDrop.areSiblings
                        ? `Menukar posisi kiri–kanan antara ${pendingDrop.source.positionName} dan ${pendingDrop.target.positionName}. Langsung tersinkronisasi ke Jabatan & Pemegang.`
                        : `Menukar posisi dan atasan langsung antara ${pendingDrop.source.positionName} dan ${pendingDrop.target.positionName}. Langsung tersinkronisasi ke Jabatan & Pemegang.`}
                    </p>
                  </div>
                </button>
              )}

              {pendingDrop.canReparentToTarget && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() =>
                    handleConfirmReparent(pendingDrop.target.positionId)
                  }
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-3 rounded-lg border p-3.5 text-left transition-colors",
                    pendingDrop.canSwap
                      ? "border-border bg-card hover:border-primary/60 hover:bg-secondary/50"
                      : "border-primary bg-brand-tint hover:bg-brand-soft"
                  )}
                >
                  <GitFork className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="text-[13px] font-semibold text-foreground">
                      Jadikan Bawahan dari &ldquo;
                      {pendingDrop.target.positionName}&rdquo;
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Memperbarui atasan langsung di Jabatan &amp; Pemegang
                      (validasi anti-siklus aktif).
                    </p>
                  </div>
                </button>
              )}

              {!pendingDrop.canSwap && !pendingDrop.canReparentToTarget && (
                <div className="rounded-lg border border-warning-border/60 bg-warning-surface p-3 text-xs text-warning-foreground">
                  Tidak dapat memindahkan atau menukar{" "}
                  <span className="font-semibold">
                    {pendingDrop.source.positionName}
                  </span>{" "}
                  dengan bawahannya langsung (
                  <span className="font-semibold">
                    {pendingDrop.target.positionName}
                  </span>
                  ) karena akan membentuk siklus hierarki.
                </div>
              )}

              {pendingDrop.source.parentPositionId !== null && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleConfirmReparent(null)}
                  className="flex w-full cursor-pointer items-start gap-3 rounded-lg border border-border bg-card p-3 text-left transition-colors hover:bg-secondary/50"
                >
                  <div>
                    <p className="text-[13px] font-medium text-slate-700">
                      Lepas Atasan (Jadikan Root Bagan)
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Mengosongkan atasan langsung untuk{" "}
                      {pendingDrop.source.positionName}.
                    </p>
                  </div>
                </button>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingDrop(null)}
              disabled={isPending}
            >
              Batal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bottom-Right Toast per docs/design.md §7 */}
      {toast && (
        <div
          role="status"
          className={cn(
            "fixed right-6 bottom-6 z-50 flex w-[392px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border bg-card shadow-sm",
            toast.type === "success" ? "border-primary" : "border-destructive"
          )}
        >
          <div
            className={cn(
              "w-1.5 shrink-0",
              toast.type === "success" ? "bg-primary" : "bg-destructive"
            )}
          />
          <div className="flex flex-1 items-start gap-3 p-3.5">
            {toast.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-display text-[13px] font-bold text-foreground">
                {toast.title}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {toast.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
              aria-label="Tutup notifikasi"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function OrgChartViewer(props: OrgChartViewerProps) {
  return (
    <ReactFlowProvider>
      <OrgChartCanvas {...props} />
    </ReactFlowProvider>
  );
}
