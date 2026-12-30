"use client";

import { useState, useTransition } from "react";
import {
  FolderKanban,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Target,
  Trash2,
} from "lucide-react";
import {
  createObjectiveAction,
  createWorkstreamAction,
  deleteObjectiveAction,
  deleteWorkstreamAction,
  updateObjectiveAction,
  updateWorkstreamAction,
} from "@/actions/hc-planning";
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
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  formatIdr,
  OBJECTIVE_PRIORITY_CLASSES,
  OBJECTIVE_PRIORITY_LABELS,
} from "@/lib/hc/planning-rules";
import type { HcWorkstreamWithObjective } from "@/lib/queries/hc-planning";
import { cn } from "@/lib/utils/cn";
import type { HcObjectivePriority, HcObjectiveRow } from "@/types/database";

interface HcStrategySectionProps {
  planningYearId: string;
  objectives: HcObjectiveRow[];
  workstreams: HcWorkstreamWithObjective[];
  canEditStructure: boolean;
  isYearLocked: boolean;
  onFeedback: (feedback: { type: "success" | "error"; text: string }) => void;
}

export function HcStrategySection({
  planningYearId,
  objectives,
  workstreams,
  canEditStructure,
  isYearLocked,
  onFeedback,
}: HcStrategySectionProps) {
  const [isPending, startTransition] = useTransition();

  // Objective Dialog State
  const [objOpen, setObjOpen] = useState(false);
  const [editingObj, setEditingObj] = useState<HcObjectiveRow | null>(null);
  const [objCode, setObjCode] = useState("");
  const [objTitle, setObjTitle] = useState("");
  const [objDesc, setObjDesc] = useState("");
  const [objPriority, setObjPriority] = useState<HcObjectivePriority>("medium");
  const [objSort, setObjSort] = useState("10");
  const [objError, setObjError] = useState<string | null>(null);
  const [deleteObjTarget, setDeleteObjTarget] = useState<HcObjectiveRow | null>(
    null
  );

  // Workstream Dialog State
  const [wsOpen, setWsOpen] = useState(false);
  const [editingWs, setEditingWs] = useState<HcWorkstreamWithObjective | null>(
    null
  );
  const [wsCode, setWsCode] = useState("");
  const [wsName, setWsName] = useState("");
  const [wsObjectiveId, setWsObjectiveId] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [wsSort, setWsSort] = useState("10");
  const [wsError, setWsError] = useState<string | null>(null);
  const [deleteWsTarget, setDeleteWsTarget] =
    useState<HcWorkstreamWithObjective | null>(null);

  function openCreateObjective() {
    setEditingObj(null);
    setObjCode("");
    setObjTitle("");
    setObjDesc("");
    setObjPriority("medium");
    setObjSort(String((objectives.length + 1) * 10));
    setObjError(null);
    setObjOpen(true);
  }

  function openEditObjective(obj: HcObjectiveRow) {
    setEditingObj(obj);
    setObjCode(obj.code ?? "");
    setObjTitle(obj.title);
    setObjDesc(obj.description ?? "");
    setObjPriority(obj.priority);
    setObjSort(String(obj.sort_order));
    setObjError(null);
    setObjOpen(true);
  }

  function handleSaveObjective(e: React.FormEvent) {
    e.preventDefault();
    setObjError(null);
    startTransition(async () => {
      const result = editingObj
        ? await updateObjectiveAction({
            id: editingObj.id,
            code: objCode || null,
            title: objTitle,
            description: objDesc || null,
            priority: objPriority,
            sortOrder: Number(objSort) || 10,
          })
        : await createObjectiveAction({
            planningYearId,
            code: objCode || null,
            title: objTitle,
            description: objDesc || null,
            priority: objPriority,
            sortOrder: Number(objSort) || 10,
          });

      if (!result.success) {
        setObjError(result.error);
        return;
      }

      setObjOpen(false);
      onFeedback({
        type: "success",
        text: result.message ?? "Objective tersimpan.",
      });
    });
  }

  function handleDeleteObjective() {
    if (!deleteObjTarget) return;
    startTransition(async () => {
      const result = await deleteObjectiveAction({ id: deleteObjTarget.id });
      setDeleteObjTarget(null);
      if (!result.success) {
        onFeedback({ type: "error", text: result.error });
        return;
      }
      onFeedback({
        type: "success",
        text: result.message ?? "Objective berhasil dihapus.",
      });
    });
  }

  function openCreateWorkstream() {
    setEditingWs(null);
    setWsCode("");
    setWsName("");
    setWsObjectiveId(objectives[0]?.id ?? "");
    setWsDesc("");
    setWsSort(String((workstreams.length + 1) * 10));
    setWsError(null);
    setWsOpen(true);
  }

  function openEditWorkstream(ws: HcWorkstreamWithObjective) {
    setEditingWs(ws);
    setWsCode(ws.code ?? "");
    setWsName(ws.name);
    setWsObjectiveId(ws.objective_id ?? "");
    setWsDesc(ws.description ?? "");
    setWsSort(String(ws.sort_order));
    setWsError(null);
    setWsOpen(true);
  }

  function handleSaveWorkstream(e: React.FormEvent) {
    e.preventDefault();
    setWsError(null);
    startTransition(async () => {
      const result = editingWs
        ? await updateWorkstreamAction({
            id: editingWs.id,
            objectiveId: wsObjectiveId || null,
            code: wsCode || null,
            name: wsName,
            description: wsDesc || null,
            sortOrder: Number(wsSort) || 10,
          })
        : await createWorkstreamAction({
            planningYearId,
            objectiveId: wsObjectiveId || null,
            code: wsCode || null,
            name: wsName,
            description: wsDesc || null,
            sortOrder: Number(wsSort) || 10,
          });

      if (!result.success) {
        setWsError(result.error);
        return;
      }

      setWsOpen(false);
      onFeedback({
        type: "success",
        text: result.message ?? "Workstream tersimpan.",
      });
    });
  }

  function handleDeleteWorkstream() {
    if (!deleteWsTarget) return;
    startTransition(async () => {
      const result = await deleteWorkstreamAction({ id: deleteWsTarget.id });
      setDeleteWsTarget(null);
      if (!result.success) {
        onFeedback({ type: "error", text: result.error });
        return;
      }
      onFeedback({
        type: "success",
        text: result.message ?? "Workstream berhasil dihapus.",
      });
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* HC Objectives & Priorities */}
      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-primary">
              <Target className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-foreground">
                HC Objectives &amp; Priorities
              </h3>
              <p className="text-xs text-muted-foreground">
                {objectives.length} objective strategis terdaftar
              </p>
            </div>
          </div>
          {canEditStructure && (
            <Button size="sm" onClick={openCreateObjective}>
              <Plus className="h-3.5 w-3.5" />
              Objective
            </Button>
          )}
        </div>

        <div className="divide-y divide-border">
          {objectives.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-muted-foreground">
              Belum ada HC Objective untuk tahun ini.
              {canEditStructure && (
                <div className="mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={openCreateObjective}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Objective Pertama
                  </Button>
                </div>
              )}
            </div>
          ) : (
            objectives.map((obj) => (
              <div
                key={obj.id}
                className="flex items-start justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {obj.code && (
                      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-secondary-foreground">
                        {obj.code}
                      </span>
                    )}
                    <span className="text-sm font-semibold text-foreground">
                      {obj.title}
                    </span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
                        OBJECTIVE_PRIORITY_CLASSES[obj.priority]
                      )}
                    >
                      Prioritas {OBJECTIVE_PRIORITY_LABELS[obj.priority]}
                    </span>
                  </div>
                  {obj.description && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {obj.description}
                    </p>
                  )}
                </div>

                {canEditStructure && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      title="Edit Objective"
                      onClick={() => openEditObjective(obj)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      title="Hapus Objective"
                      onClick={() => setDeleteObjTarget(obj)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Workstreams */}
      <section className="rounded-xl border border-border bg-card">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-primary">
              <FolderKanban className="h-4 w-4" />
            </div>
            <div>
              <h3 className="font-display text-sm font-bold text-foreground">
                Workstreams HC
              </h3>
              <p className="text-xs text-muted-foreground">
                {workstreams.length} workstream terhubung ke objective
              </p>
            </div>
          </div>
          {canEditStructure && (
            <Button size="sm" onClick={openCreateWorkstream}>
              <Plus className="h-3.5 w-3.5" />
              Workstream
            </Button>
          )}
        </div>

        <div className="divide-y divide-border">
          {workstreams.length === 0 ? (
            <div className="px-5 py-10 text-center text-xs text-muted-foreground">
              Belum ada Workstream untuk tahun ini.
              {canEditStructure && (
                <div className="mt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={openCreateWorkstream}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Workstream Pertama
                  </Button>
                </div>
              )}
            </div>
          ) : (
            workstreams.map((ws) => (
              <div
                key={ws.id}
                className="flex items-start justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {ws.code && (
                      <span className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] font-semibold text-secondary-foreground">
                        {ws.code}
                      </span>
                    )}
                    <span className="text-sm font-semibold text-foreground">
                      {ws.name}
                    </span>
                  </div>
                  {ws.objectiveTitle && (
                    <p className="text-[11px] font-medium text-brand-text">
                      Objective:{" "}
                      {ws.objectiveCode ? `[${ws.objectiveCode}] ` : ""}
                      {ws.objectiveTitle}
                    </p>
                  )}
                  {ws.description && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {ws.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-muted-foreground">
                    <span>{ws.programCount} program</span>
                    <span>•</span>
                    <span className="font-medium text-foreground">
                      Budget: {formatIdr(ws.budgetPlanTotal)}
                    </span>
                  </div>
                </div>

                {canEditStructure ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      title="Edit Workstream"
                      onClick={() => openEditWorkstream(ws)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      title="Hapus Workstream"
                      onClick={() => setDeleteWsTarget(ws)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ) : (
                  isYearLocked && (
                    <Lock className="mt-1 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  )
                )}
              </div>
            ))
          )}
        </div>
      </section>

      {/* Objective Create/Edit Dialog */}
      <Dialog open={objOpen} onOpenChange={setObjOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingObj ? "Edit HC Objective" : "Tambah HC Objective"}
            </DialogTitle>
            <DialogDescription>
              Tetapkan tujuan strategis tahunan HC beserta tingkat prioritasnya.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveObjective} className="space-y-4">
            {objError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {objError}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="obj-code">Kode (Opsional)</Label>
                <Input
                  id="obj-code"
                  placeholder="OBJ-01"
                  value={objCode}
                  onChange={(e) => setObjCode(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="obj-priority">Prioritas</Label>
                <select
                  id="obj-priority"
                  value={objPriority}
                  onChange={(e) =>
                    setObjPriority(e.target.value as HcObjectivePriority)
                  }
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <option value="high">Tinggi (High)</option>
                  <option value="medium">Sedang (Medium)</option>
                  <option value="low">Rendah (Low)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="obj-sort">Urutan</Label>
                <Input
                  id="obj-sort"
                  type="number"
                  min={0}
                  max={9999}
                  value={objSort}
                  onChange={(e) => setObjSort(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="obj-title">Judul Objective *</Label>
              <Input
                id="obj-title"
                required
                placeholder="Contoh: Penguatan Kapabilitas Organisasi & Talenta Inti"
                value={objTitle}
                onChange={(e) => setObjTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="obj-desc">Deskripsi</Label>
              <Textarea
                id="obj-desc"
                rows={3}
                placeholder="Jelaskan sasaran strategis dan ruang lingkup objective..."
                value={objDesc}
                onChange={(e) => setObjDesc(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setObjOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan Objective
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Objective Delete Dialog */}
      <Dialog
        open={Boolean(deleteObjTarget)}
        onOpenChange={(open) => !open && setDeleteObjTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus HC Objective?</DialogTitle>
            <DialogDescription>
              Objective &ldquo;{deleteObjTarget?.title}&rdquo; akan dihapus.
              Workstream yang terhubung akan dilepaskan keterkaitannya (tidak
              ikut terhapus).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteObjTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteObjective}
              disabled={isPending}
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Workstream Create/Edit Dialog */}
      <Dialog open={wsOpen} onOpenChange={setWsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingWs ? "Edit Workstream" : "Tambah Workstream"}
            </DialogTitle>
            <DialogDescription>
              Kelompokkan program HC ke dalam workstream dan hubungkan ke HC
              Objective terkait.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveWorkstream} className="space-y-4">
            {wsError && (
              <div className="rounded-lg border border-danger-border bg-danger-soft px-3 py-2 text-xs text-danger-title">
                {wsError}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="ws-code">Kode (Opsional)</Label>
                <Input
                  id="ws-code"
                  placeholder="WS-OD"
                  value={wsCode}
                  onChange={(e) => setWsCode(e.target.value)}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ws-obj">Terhubung ke Objective</Label>
                <select
                  id="ws-obj"
                  value={wsObjectiveId}
                  onChange={(e) => setWsObjectiveId(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <option value="">— Tanpa Objective —</option>
                  {objectives.map((obj) => (
                    <option key={obj.id} value={obj.id}>
                      {obj.code ? `[${obj.code}] ` : ""}
                      {obj.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1.5 sm:col-span-3">
                <Label htmlFor="ws-name">Nama Workstream *</Label>
                <Input
                  id="ws-name"
                  required
                  placeholder="Contoh: Organization Development"
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ws-sort">Urutan</Label>
                <Input
                  id="ws-sort"
                  type="number"
                  min={0}
                  max={9999}
                  value={wsSort}
                  onChange={(e) => setWsSort(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ws-desc">Deskripsi</Label>
              <Textarea
                id="ws-desc"
                rows={3}
                placeholder="Ruang lingkup workstream..."
                value={wsDesc}
                onChange={(e) => setWsDesc(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setWsOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan Workstream
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Workstream Delete Dialog */}
      <Dialog
        open={Boolean(deleteWsTarget)}
        onOpenChange={(open) => !open && setDeleteWsTarget(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Workstream?</DialogTitle>
            <DialogDescription>
              Workstream &ldquo;{deleteWsTarget?.name}&rdquo; hanya dapat
              dihapus jika tidak memiliki program terkait.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteWsTarget(null)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteWorkstream}
              disabled={isPending}
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
