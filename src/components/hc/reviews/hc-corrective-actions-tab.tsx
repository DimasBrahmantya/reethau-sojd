"use client";

import { useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  User,
} from "lucide-react";
import {
  closeCorrectiveActionAction,
  escalateCorrectiveActionAction,
  updateCorrectiveActionProgressAction,
} from "@/actions/hc-reviews";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CORRECTIVE_ACTION_STATUS_CLASSES,
  CORRECTIVE_ACTION_STATUS_LABELS,
  CORRECTIVE_ACTION_TYPE_CLASSES,
  CORRECTIVE_ACTION_TYPE_LABELS,
  CORRECTIVE_TRIGGER_STATUS_LABELS,
  isCorrectiveActionOverdue,
} from "@/lib/hc/kpi-status";
import type { HcMemberOption } from "@/lib/queries/hc-planning";
import type { HcCorrectiveActionDetailed } from "@/lib/queries/hc-reviews";
import { cn } from "@/lib/utils/cn";
import { formatDateId, formatDateTimeId } from "@/lib/utils/format";
import type {
  HcCorrectiveActionStatus,
  HcCorrectiveActionType,
} from "@/types/database";

interface HcCorrectiveActionsTabProps {
  actions: HcCorrectiveActionDetailed[];
  hcMembers: HcMemberOption[];
  currentUserId: string;
  isValidator: boolean;
  isHead: boolean;
  onOpenCreateDialog: (defaultType: HcCorrectiveActionType) => void;
  onFeedback: (feedback: { type: "success" | "error"; text: string }) => void;
}

export function HcCorrectiveActionsTab({
  actions,
  hcMembers,
  currentUserId,
  isValidator,
  isHead,
  onOpenCreateDialog,
  onFeedback,
}: HcCorrectiveActionsTabProps) {
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | HcCorrectiveActionStatus
  >("all");
  const [typeFilter, setTypeFilter] = useState<"all" | HcCorrectiveActionType>(
    "all"
  );
  const [ownerFilter, setOwnerFilter] = useState<string>("all");

  // Update progress dialog
  const [progressTarget, setProgressTarget] =
    useState<HcCorrectiveActionDetailed | null>(null);
  const [progressStatus, setProgressStatus] = useState<
    "open" | "in_progress" | "resolved_pending_check"
  >("in_progress");
  const [progressNote, setProgressNote] = useState<string>("");
  const [isUpdatingProgress, setIsUpdatingProgress] = useState(false);
  const [progressError, setProgressError] = useState<string | null>(null);

  // Close action dialog (Issue Resolved = Yes)
  const [closeTarget, setCloseTarget] =
    useState<HcCorrectiveActionDetailed | null>(null);
  const [closeNote, setCloseNote] = useState<string>("");
  const [isClosing, setIsClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  // Escalate action dialog (Issue Resolved = No)
  const [escalateTarget, setEscalateTarget] =
    useState<HcCorrectiveActionDetailed | null>(null);
  const [escalateNote, setEscalateNote] = useState<string>("");
  const [isEscalating, setIsEscalating] = useState(false);
  const [escalateError, setEscalateError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const active = actions.filter((a) => a.status !== "closed");
    const escalated = active.filter(
      (a) => a.status === "escalated" || a.escalated_to_hc_head
    );
    const overdue = active.filter((a) =>
      isCorrectiveActionOverdue(a.deadline, a.status)
    );
    const closed = actions.filter((a) => a.status === "closed");
    return {
      total: actions.length,
      active: active.length,
      escalated: escalated.length,
      overdue: overdue.length,
      closed: closed.length,
    };
  }, [actions]);

  const filteredActions = useMemo(() => {
    return actions.filter((a) => {
      if (statusFilter === "active" && a.status === "closed") return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "active" &&
        a.status !== statusFilter
      ) {
        return false;
      }
      if (typeFilter !== "all" && a.action_type !== typeFilter) return false;
      if (ownerFilter !== "all" && a.owner_profile_id !== ownerFilter) {
        return false;
      }
      return true;
    });
  }, [actions, statusFilter, typeFilter, ownerFilter]);

  function openProgressModal(action: HcCorrectiveActionDetailed) {
    setProgressTarget(action);
    setProgressStatus(
      action.status === "open" ||
        action.status === "in_progress" ||
        action.status === "resolved_pending_check"
        ? action.status
        : "in_progress"
    );
    setProgressNote(action.resolution_note ?? "");
    setProgressError(null);
  }

  async function handleUpdateProgress(e: React.FormEvent) {
    e.preventDefault();
    if (!progressTarget) return;
    setIsUpdatingProgress(true);
    setProgressError(null);

    const res = await updateCorrectiveActionProgressAction({
      actionId: progressTarget.id,
      status: progressStatus,
      resolutionNote: progressNote,
    });

    setIsUpdatingProgress(false);
    if (!res.success) {
      setProgressError(res.error);
      return;
    }

    setProgressTarget(null);
    onFeedback({
      type: "success",
      text: res.message ?? "Progres corrective action diperbarui.",
    });
  }

  async function handleCloseAction(e: React.FormEvent) {
    e.preventDefault();
    if (!closeTarget) return;
    setIsClosing(true);
    setCloseError(null);

    const res = await closeCorrectiveActionAction({
      actionId: closeTarget.id,
      resolutionNote: closeNote,
    });

    setIsClosing(false);
    if (!res.success) {
      setCloseError(res.error);
      return;
    }

    setCloseTarget(null);
    setCloseNote("");
    onFeedback({
      type: "success",
      text: res.message ?? "Corrective action berhasil ditutup.",
    });
  }

  async function handleEscalateAction(e: React.FormEvent) {
    e.preventDefault();
    if (!escalateTarget) return;
    setIsEscalating(true);
    setEscalateError(null);

    const res = await escalateCorrectiveActionAction({
      actionId: escalateTarget.id,
      escalationNote: escalateNote,
    });

    setIsEscalating(false);
    if (!res.success) {
      setEscalateError(res.error);
      return;
    }

    setEscalateTarget(null);
    setEscalateNote("");
    onFeedback({
      type: "success",
      text: res.message ?? "Corrective action dieskalasi ke HC Head.",
    });
  }
  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Total Aksi</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-foreground">
            {stats.total}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">
              Terbuka / Aktif
            </p>
            <Clock className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold text-foreground">
            {stats.active}
          </p>
        </div>
        <div className="rounded-xl border border-danger-border bg-danger-soft p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-danger-title">
              Dieskalasi HC Head
            </p>
            <ShieldAlert className="h-4 w-4 text-destructive" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold text-danger-title">
            {stats.escalated}
          </p>
        </div>
        <div className="rounded-xl border border-warning-border/40 bg-warning-surface p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-warning-foreground">
              Melewati Deadline
            </p>
            <AlertTriangle className="h-4 w-4 text-warning" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold text-warning-foreground">
            {stats.overdue}
          </p>
        </div>
        <div className="rounded-xl border border-brand-muted bg-brand-tint p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-brand-text">
              Ditutup (Selesai)
            </p>
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-1.5 font-display text-2xl font-bold text-brand-text">
            {stats.closed}
          </p>
        </div>
      </section>

      {/* Toolbar */}
      <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter Status Aksi"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as "all" | "active" | HcCorrectiveActionStatus
              )
            }
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
          >
            <option value="all">Semua Status</option>
            <option value="active">Masih Aktif (Belum Ditutup)</option>
            <option value="open">Terbuka</option>
            <option value="in_progress">Sedang Dikerjakan</option>
            <option value="resolved_pending_check">Menunggu Verifikasi</option>
            <option value="escalated">Dieskalasi ke HC Head</option>
            <option value="closed">Ditutup (Selesai)</option>
          </select>

          <select
            aria-label="Filter Tipe Aksi"
            value={typeFilter}
            onChange={(e) =>
              setTypeFilter(e.target.value as "all" | HcCorrectiveActionType)
            }
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
          >
            <option value="all">Semua Tipe</option>
            <option value="recovery">Recovery Action (At Risk)</option>
            <option value="escalation">Escalation to HC Head (Critical)</option>
          </select>

          <select
            aria-label="Filter Action Owner"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            className="h-8 rounded-md border border-input bg-background px-2.5 text-xs text-foreground"
          >
            <option value="all">Semua Owner</option>
            {hcMembers.map((m) => (
              <option key={m.profileId} value={m.profileId}>
                {m.fullName}
              </option>
            ))}
          </select>
        </div>

        {isValidator && (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 border-warning-border/60 bg-warning-surface text-xs text-warning-foreground hover:bg-warning-soft"
              onClick={() => onOpenCreateDialog("recovery")}
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Recovery Action
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="h-8 text-xs"
              onClick={() => onOpenCreateDialog("escalation")}
            >
              <ShieldAlert className="mr-1 h-3.5 w-3.5" />
              Eskalasi HC Head
            </Button>
          </div>
        )}
      </section>

      {/* Actions List */}
      {filteredActions.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          {actions.length === 0
            ? "Belum ada Corrective atau Recovery Action pada tahun ini. Buat aksi baru dari KPI At Risk / Critical pada tab Monthly Review atau melalui tombol di atas."
            : "Tidak ada corrective action yang sesuai dengan filter."}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredActions.map((action) => {
            const overdue = isCorrectiveActionOverdue(
              action.deadline,
              action.status
            );
            const isClosed = action.status === "closed";
            const isEscalated =
              action.escalated_to_hc_head || action.action_type === "escalation";
            const canUpdateProgress =
              !isClosed &&
              (isValidator || action.owner_profile_id === currentUserId);
            const canClose =
              !isClosed && (isEscalated ? isHead : isValidator);
            const canEscalate = !isClosed && isValidator && !isEscalated;

            return (
              <article
                key={action.id}
                className={cn(
                  "rounded-xl border bg-card p-5 transition-colors",
                  overdue
                    ? "border-danger-border"
                    : action.status === "escalated"
                      ? "border-danger-border/70"
                      : "border-border"
                )}
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          CORRECTIVE_ACTION_TYPE_CLASSES[action.action_type]
                        )}
                      >
                        {CORRECTIVE_ACTION_TYPE_LABELS[action.action_type]}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-border bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
                        Trigger: {CORRECTIVE_TRIGGER_STATUS_LABELS[action.trigger_status]}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          CORRECTIVE_ACTION_STATUS_CLASSES[action.status]
                        )}
                      >
                        {CORRECTIVE_ACTION_STATUS_LABELS[action.status]}
                      </span>
                      {overdue && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-danger-border bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger-title">
                          <AlertOctagon className="h-3 w-3" />
                          Melewati Deadline
                        </span>
                      )}
                    </div>

                    {(action.programTitle || action.kpiName) && (
                      <div className="text-xs font-medium text-muted-foreground">
                        {action.programTitle && (
                          <span>
                            Program:{" "}
                            <strong className="text-foreground">
                              {action.programCode
                                ? `${action.programCode} · `
                                : ""}
                              {action.programTitle}
                            </strong>
                          </span>
                        )}
                        {action.kpiName && (
                          <span>
                            {" "}
                            · KPI:{" "}
                            <strong className="text-foreground">
                              {action.kpiName}
                            </strong>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-foreground">
                        {action.issue_description}
                      </p>
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          Rencana Aksi:
                        </span>{" "}
                        {action.action_plan}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <User className="h-3.5 w-3.5" />
                        Owner:{" "}
                        <strong className="text-foreground">
                          {action.ownerName}
                        </strong>
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1",
                          overdue && "font-semibold text-destructive"
                        )}
                      >
                        <CalendarClock className="h-3.5 w-3.5" />
                        Deadline: {formatDateId(action.deadline)}
                      </span>
                      <span>Dibuat oleh: {action.createdByName}</span>
                    </div>

                    {action.resolution_note && (
                      <div className="mt-2 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-foreground">
                        <span className="font-semibold">
                          {isClosed
                            ? "Catatan Penutupan:"
                            : action.status === "escalated"
                              ? "Catatan Eskalasi:"
                              : "Catatan Progres:"}
                        </span>{" "}
                        {action.resolution_note}
                        {isClosed && action.closedByName && action.closed_at && (
                          <span className="mt-1 block text-[11px] text-muted-foreground">
                            Ditutup oleh {action.closedByName} pada{" "}
                            {formatDateTimeId(action.closed_at)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  {!isClosed && (
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {canUpdateProgress && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 text-xs"
                          onClick={() => openProgressModal(action)}
                        >
                          <RefreshCw className="mr-1 h-3.5 w-3.5" />
                          Update Progres
                        </Button>
                      )}
                      {canClose && (
                        <Button
                          type="button"
                          size="sm"
                          className="h-8 text-xs"
                          onClick={() => {
                            setCloseTarget(action);
                            setCloseNote("");
                            setCloseError(null);
                          }}
                        >
                          <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                          Close Action
                        </Button>
                      )}
                      {canEscalate && (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          className="h-8 text-xs"
                          onClick={() => {
                            setEscalateTarget(action);
                            setEscalateNote("");
                            setEscalateError(null);
                          }}
                        >
                          <ShieldAlert className="mr-1 h-3.5 w-3.5" />
                          Escalate to HC Head
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Dialog: Update Progres */}
      <Dialog
        open={Boolean(progressTarget)}
        onOpenChange={(open) => {
          if (!open) setProgressTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Update Progres Corrective Action</DialogTitle>
            <DialogDescription>
              Perbarui status pelaksanaan aksi perbaikan sebelum diverifikasi
              untuk penutupan.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUpdateProgress} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ca-progress-status">Status Progres</Label>
              <select
                id="ca-progress-status"
                value={progressStatus}
                onChange={(e) =>
                  setProgressStatus(
                    e.target.value as
                      | "open"
                      | "in_progress"
                      | "resolved_pending_check"
                  )
                }
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
              >
                <option value="open">Terbuka</option>
                <option value="in_progress">Sedang Dikerjakan</option>
                <option value="resolved_pending_check">
                  Selesai — Menunggu Verifikasi Penutupan
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ca-progress-note">Catatan Progres</Label>
              <Textarea
                id="ca-progress-note"
                rows={3}
                value={progressNote}
                onChange={(e) => setProgressNote(e.target.value)}
                placeholder="Jelaskan progres terbaru dan bukti tindak lanjut yang sudah dilakukan..."
              />
            </div>

            {progressError && (
              <p className="rounded-md bg-danger-soft px-3 py-2 text-xs font-medium text-danger-title">
                {progressError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setProgressTarget(null)}
                disabled={isUpdatingProgress}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isUpdatingProgress}>
                {isUpdatingProgress && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                Simpan Progres
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Close Corrective Action (Issue Resolved = Yes) */}
      <Dialog
        open={Boolean(closeTarget)}
        onOpenChange={(open) => {
          if (!open) setCloseTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Close Corrective Action (Issue Resolved)</DialogTitle>
            <DialogDescription>
              Konfirmasi bahwa isu telah terselesaikan (`Issue Resolved = Yes`).
              Catatan penutupan wajib diisi dan akan tercatat di log audit.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCloseAction} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ca-close-note">
                Catatan Penutupan <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="ca-close-note"
                rows={3}
                value={closeNote}
                onChange={(e) => setCloseNote(e.target.value)}
                placeholder="Tuliskan hasil verifikasi penyelesaian masalah dan dampak terhadap KPI..."
                required
              />
            </div>

            {closeError && (
              <p className="rounded-md bg-danger-soft px-3 py-2 text-xs font-medium text-danger-title">
                {closeError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCloseTarget(null)}
                disabled={isClosing}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isClosing}>
                {isClosing && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                Tutup Corrective Action
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Escalate to HC Head (Issue Resolved = No) */}
      <Dialog
        open={Boolean(escalateTarget)}
        onOpenChange={(open) => {
          if (!open) setEscalateTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Escalate to HC Head</DialogTitle>
            <DialogDescription>
              Eskalasi dilakukan jika isu belum terselesaikan (`Issue Resolved =
              No`) atau melewati deadline. Alasan eskalasi wajib dicatat.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEscalateAction} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="ca-escalate-note">
                Alasan Eskalasi ke HC Head{" "}
                <span className="text-destructive">*</span>
              </Label>
              <Textarea
                id="ca-escalate-note"
                rows={3}
                value={escalateNote}
                onChange={(e) => setEscalateNote(e.target.value)}
                placeholder="Jelaskan kendala utama, alasan keterlambatan, dan dukungan keputusan yang dibutuhkan HC Head..."
                required
              />
            </div>

            {escalateError && (
              <p className="rounded-md bg-danger-soft px-3 py-2 text-xs font-medium text-danger-title">
                {escalateError}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEscalateTarget(null)}
                disabled={isEscalating}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={isEscalating}
              >
                {isEscalating && (
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                )}
                Eskalasi Sekarang
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
