"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileText,
  GitFork,
  Loader2,
  Plus,
  Search,
  X,
  XCircle,
} from "lucide-react";
import {
  cancelChangeRequestAction,
  createChangeRequestAction,
  reviewChangeRequestAction,
} from "@/actions/change-requests";
import { PageTopbar } from "@/components/layout/page-topbar";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import type { ChangeRequestItem } from "@/lib/queries/change-requests";
import { cn } from "@/lib/utils/cn";
import { formatDateTimeId } from "@/lib/utils/format";
import type {
  ChangeRequestStatus,
  ChangeRequestType,
  UserRole,
} from "@/types/database";

interface ApprovalsManagerProps {
  requests: ChangeRequestItem[];
  departments: Array<{ id: string; name: string }>;
  positions: Array<{ id: string; name: string; departmentId: string }>;
  currentUserId: string;
  currentUserRole: UserRole;
  canApprove: boolean;
  canSubmit: boolean;
}

const STATUS_META: Record<
  ChangeRequestStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: "Menunggu Approval",
    badgeClass: "bg-warning-soft text-warning-foreground border-warning-border/40",
  },
  approved: {
    label: "Disetujui",
    badgeClass: "bg-brand-soft text-brand-text border-primary/25",
  },
  rejected: {
    label: "Ditolak",
    badgeClass: "bg-danger-soft text-destructive border-danger-border",
  },
  cancelled: {
    label: "Dibatalkan",
    badgeClass: "bg-secondary text-muted-foreground border-border",
  },
};

export function ApprovalsManager({
  requests,
  departments,
  positions,
  currentUserId,
  currentUserRole,
  canApprove,
  canSubmit,
}: ApprovalsManagerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [statusFilter, setStatusFilter] = useState<"all" | ChangeRequestStatus>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | ChangeRequestType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [requestType, setRequestType] = useState<ChangeRequestType>("so");
  const [title, setTitle] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [positionId, setPositionId] = useState("");
  const [description, setDescription] = useState("");
  const [reason, setReason] = useState("");

  // Detail modal state
  const [detailTarget, setDetailTarget] = useState<ChangeRequestItem | null>(null);

  // Review modal state
  const [reviewTarget, setReviewTarget] = useState<{
    item: ChangeRequestItem;
    decision: "approved" | "rejected";
  } | null>(null);
  const [reviewNote, setReviewNote] = useState("");

  const filteredPositions = useMemo(() => {
    if (!departmentId) return positions;
    return positions.filter((p) => p.departmentId === departmentId);
  }, [positions, departmentId]);

  const counts = useMemo(() => {
    return {
      total: requests.length,
      pending: requests.filter((r) => r.status === "pending").length,
      approved: requests.filter((r) => r.status === "approved").length,
      rejected: requests.filter((r) => r.status === "rejected").length,
    };
  }, [requests]);

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (typeFilter !== "all" && item.requestType !== typeFilter) return false;
      if (q.length > 0) {
        const hay = [
          item.title,
          item.description,
          item.submittedByName,
          item.departmentName ?? "",
          item.positionName ?? "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, statusFilter, typeFilter, searchQuery]);

  function resetCreateForm() {
    setRequestType("so");
    setTitle("");
    setDepartmentId("");
    setPositionId("");
    setDescription("");
    setReason("");
  }

  function handleCreateSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = await createChangeRequestAction({
        requestType,
        title,
        departmentId: departmentId || null,
        positionId: positionId || null,
        description,
        reason: reason || null,
      });

      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message ?? "Pengajuan berhasil dikirim.",
        });
        setCreateOpen(false);
        resetCreateForm();
        router.refresh();
      } else {
        setFeedback({
          type: "error",
          text: res.error ?? "Gagal mengirim pengajuan.",
        });
      }
    });
  }

  function handleReviewSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!reviewTarget) return;
    setFeedback(null);

    startTransition(async () => {
      const res = await reviewChangeRequestAction({
        id: reviewTarget.item.id,
        decision: reviewTarget.decision,
        reviewNote: reviewNote || null,
      });

      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message ?? "Keputusan approval berhasil disimpan.",
        });
        setReviewTarget(null);
        setReviewNote("");
        if (detailTarget?.id === reviewTarget.item.id) {
          setDetailTarget(null);
        }
        router.refresh();
      } else {
        setFeedback({
          type: "error",
          text: res.error ?? "Gagal memproses approval.",
        });
      }
    });
  }

  function handleCancelRequest(item: ChangeRequestItem) {
    setFeedback(null);
    startTransition(async () => {
      const res = await cancelChangeRequestAction({ id: item.id });
      if (res.success) {
        setFeedback({
          type: "success",
          text: res.message ?? "Pengajuan dibatalkan.",
        });
        if (detailTarget?.id === item.id) {
          setDetailTarget(null);
        }
        router.refresh();
      } else {
        setFeedback({
          type: "error",
          text: res.error ?? "Gagal membatalkan pengajuan.",
        });
      }
    });
  }

  const pageTitle =
    currentUserRole === "user"
      ? "Pengajuan Perubahan SO / JD"
      : currentUserRole === "leader_approval"
        ? "Approval Pengajuan SO / JD"
        : "Pengajuan & Approval SO / JD";

  const pageSubtitle =
    currentUserRole === "user"
      ? "Ajukan usulan perubahan Struktur Organisasi atau Job Description dan pantau status persetujuan Leader"
      : "Tinjau, setujui, atau tolak pengajuan perubahan Struktur Organisasi dan Job Description dari pengguna";

  return (
    <div className="flex flex-1 flex-col">
      <PageTopbar
        title={pageTitle}
        subtitle={pageSubtitle}
        actions={
          canSubmit ? (
            <Button
              size="sm"
              className="h-9 gap-1.5"
              onClick={() => setCreateOpen(true)}
            >
              <Plus className="h-4 w-4" />
              Ajukan Perubahan SO / JD
            </Button>
          ) : undefined
        }
      />

      <div className="mx-auto w-full max-w-[1188px] space-y-5 px-6 py-6 xl:px-8">
        {feedback && (
          <div
            role="status"
            className={cn(
              "flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm",
              feedback.type === "success"
                ? "border-primary/40 bg-brand-soft text-brand-text"
                : "border-danger-border bg-danger-soft text-destructive"
            )}
          >
            <div className="flex items-center gap-2">
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="cursor-pointer opacity-70 hover:opacity-100"
              aria-label="Tutup pesan"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">
                Menunggu Approval
              </p>
              <Clock className="h-4 w-4 text-warning" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-warning">
              {counts.pending}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">
                Disetujui
              </p>
              <CheckCircle2 className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-primary">
              {counts.approved}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">
                Ditolak
              </p>
              <XCircle className="h-4 w-4 text-destructive" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-destructive">
              {counts.rejected}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">
                Total Pengajuan
              </p>
              <ClipboardCheck className="h-4 w-4 text-slate-500" />
            </div>
            <p className="mt-2 font-display text-2xl font-bold text-foreground">
              {counts.total}
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari judul, pengaju, jabatan..."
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
              aria-label="Filter status pengajuan"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | ChangeRequestStatus)
              }
              className="h-9 rounded-lg border border-input bg-card px-3 text-[13px] font-medium text-foreground focus:border-primary focus:outline-none"
            >
              <option value="all">Semua Status</option>
              <option value="pending">Menunggu Approval</option>
              <option value="approved">Disetujui</option>
              <option value="rejected">Ditolak</option>
              <option value="cancelled">Dibatalkan</option>
            </select>

            <select
              aria-label="Filter jenis pengajuan"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as "all" | ChangeRequestType)
              }
              className="h-9 rounded-lg border border-input bg-card px-3 text-[13px] font-medium text-foreground focus:border-primary focus:outline-none"
            >
              <option value="all">Semua Jenis (SO &amp; JD)</option>
              <option value="so">Bagan SO</option>
              <option value="jd">Job Description</option>
            </select>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {filteredRequests.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-primary">
                <ClipboardCheck className="h-6 w-6" />
              </div>
              <h3 className="mt-3 font-display text-[15px] font-bold text-foreground">
                Belum Ada Pengajuan Perubahan
              </h3>
              <p className="mt-1 max-w-md text-xs text-muted-foreground">
                {canSubmit
                  ? "Klik tombol \"Ajukan Perubahan SO / JD\" untuk mengusulkan pembaruan struktur organisasi atau deskripsi jabatan."
                  : "Belum ada pengajuan perubahan SO atau JD yang perlu ditinjau."}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-secondary/60 hover:bg-secondary/60">
                  <TableHead className="w-[100px]">Jenis</TableHead>
                  <TableHead>Judul &amp; Objek</TableHead>
                  <TableHead>Pengaju</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Peninjau</TableHead>
                  <TableHead className="text-right">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRequests.map((item) => {
                  const statusMeta = STATUS_META[item.status];
                  const isOwner = item.submittedBy === currentUserId;
                  return (
                    <TableRow key={item.id}>
                      <TableCell>
                        <span
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                            item.requestType === "so"
                              ? "border-sky-200 bg-sky-50 text-sky-700"
                              : "border-primary/25 bg-brand-soft text-brand-text"
                          )}
                        >
                          {item.requestType === "so" ? (
                            <>
                              <GitFork className="h-3 w-3" />
                              SO
                            </>
                          ) : (
                            <>
                              <FileText className="h-3 w-3" />
                              JD
                            </>
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-[320px]">
                        <p className="truncate font-semibold text-foreground">
                          {item.title}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {[item.departmentName, item.positionName]
                            .filter(Boolean)
                            .join(" · ") || "Umum / Seluruh Organisasi"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p className="text-xs font-medium text-foreground">
                          {item.submittedByName}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDateTimeId(item.submittedAt)}
                        </p>
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                            statusMeta.badgeClass
                          )}
                        >
                          {statusMeta.label}
                        </span>
                      </TableCell>
                      <TableCell>
                        {item.reviewedByName ? (
                          <div>
                            <p className="text-xs font-medium text-foreground">
                              {item.reviewedByName}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {formatDateTimeId(item.reviewedAt)}
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => setDetailTarget(item)}
                          >
                            <Eye className="mr-1 h-3.5 w-3.5" />
                            Detail
                          </Button>

                          {canApprove && item.status === "pending" && (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                disabled={isPending}
                                onClick={() => {
                                  setReviewNote("");
                                  setReviewTarget({ item, decision: "approved" });
                                }}
                              >
                                <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                                Setujui
                              </Button>
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                disabled={isPending}
                                onClick={() => {
                                  setReviewNote("");
                                  setReviewTarget({ item, decision: "rejected" });
                                }}
                              >
                                <XCircle className="mr-1 h-3.5 w-3.5" />
                                Tolak
                              </Button>
                            </>
                          )}

                          {isOwner && item.status === "pending" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                              disabled={isPending}
                              onClick={() => handleCancelRequest(item)}
                            >
                              <Ban className="mr-1 h-3.5 w-3.5" />
                              Batal
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      {/* Create Proposal Dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) resetCreateForm();
        }}
      >
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[17px]">
              Ajukan Perubahan SO / JD
            </DialogTitle>
            <DialogDescription className="text-xs">
              Usulan Anda akan diteruskan ke Leader Approval &amp; Admin OD untuk
              ditinjau dan disetujui.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="req-type">Jenis Pengajuan</Label>
                <select
                  id="req-type"
                  value={requestType}
                  onChange={(e) =>
                    setRequestType(e.target.value as ChangeRequestType)
                  }
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="so">Struktur Organisasi (SO)</option>
                  <option value="jd">Job Description (JD)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="req-dept">Unit Organisasi (Opsional)</Label>
                <select
                  id="req-dept"
                  value={departmentId}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    setPositionId("");
                  }}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
                >
                  <option value="">-- Semua / Umum --</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="req-pos">Jabatan Terkait (Opsional)</Label>
              <select
                id="req-pos"
                value={positionId}
                onChange={(e) => setPositionId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus:border-primary focus:outline-none"
              >
                <option value="">-- Pilih Jabatan (Jika spesifik) --</option>
                {filteredPositions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="req-title">Judul Pengajuan *</Label>
              <Input
                id="req-title"
                required
                minLength={4}
                maxLength={160}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Pembaruan tanggung jawab & KPI Supervisor Operasional"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="req-desc">Uraian Usulan Perubahan *</Label>
              <Textarea
                id="req-desc"
                required
                minLength={10}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan detail perubahan yang diajukan (penambahan jabatan, perubahan garis pelaporan, revisi tugas/wewenang JD, dll.)"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="req-reason">Alasan / Latar Belakang (Opsional)</Label>
              <Textarea
                id="req-reason"
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Mengapa perubahan ini diperlukan?"
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                Kirim Pengajuan
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Review (Approve / Reject) Dialog */}
      <Dialog
        open={Boolean(reviewTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setReviewTarget(null);
            setReviewNote("");
          }
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="font-display text-[17px]">
              {reviewTarget?.decision === "approved"
                ? "Setujui Pengajuan Perubahan"
                : "Tolak Pengajuan Perubahan"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {reviewTarget?.item.title}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleReviewSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="review-note">
                Catatan Peninjauan{" "}
                {reviewTarget?.decision === "rejected" ? "*" : "(Opsional)"}
              </Label>
              <Textarea
                id="review-note"
                required={reviewTarget?.decision === "rejected"}
                minLength={reviewTarget?.decision === "rejected" ? 3 : undefined}
                rows={3}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                placeholder={
                  reviewTarget?.decision === "approved"
                    ? "Catatan tambahan untuk Admin OD / pengaju (opsional)..."
                    : "Jelaskan alasan penolakan agar pengaju dapat memperbaiki usulannya..."
                }
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReviewTarget(null)}
                disabled={isPending}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant={
                  reviewTarget?.decision === "rejected"
                    ? "destructive"
                    : "default"
                }
                disabled={isPending}
              >
                {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                {reviewTarget?.decision === "approved"
                  ? "Konfirmasi Setujui"
                  : "Konfirmasi Tolak"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog
        open={Boolean(detailTarget)}
        onOpenChange={(open) => {
          if (!open) setDetailTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-[540px]">
          {detailTarget && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold",
                      detailTarget.requestType === "so"
                        ? "border-sky-200 bg-sky-50 text-sky-700"
                        : "border-primary/25 bg-brand-soft text-brand-text"
                    )}
                  >
                    {detailTarget.requestType === "so"
                      ? "Struktur Organisasi (SO)"
                      : "Job Description (JD)"}
                  </span>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      STATUS_META[detailTarget.status].badgeClass
                    )}
                  >
                    {STATUS_META[detailTarget.status].label}
                  </span>
                </div>
                <DialogTitle className="mt-1 font-display text-[17px]">
                  {detailTarget.title}
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Diajukan oleh{" "}
                  <span className="font-semibold text-foreground">
                    {detailTarget.submittedByName}
                  </span>{" "}
                  pada {formatDateTimeId(detailTarget.submittedAt)}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3.5 text-sm">
                {(detailTarget.departmentName || detailTarget.positionName) && (
                  <div className="rounded-lg border border-border bg-secondary/40 px-3.5 py-2.5 text-xs">
                    {detailTarget.departmentName && (
                      <p>
                        <span className="font-semibold text-foreground">
                          Unit Organisasi:
                        </span>{" "}
                        {detailTarget.departmentName}
                      </p>
                    )}
                    {detailTarget.positionName && (
                      <p className="mt-0.5">
                        <span className="font-semibold text-foreground">
                          Jabatan Terkait:
                        </span>{" "}
                        {detailTarget.positionName}
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase">
                    Uraian Usulan Perubahan
                  </p>
                  <p className="mt-1 whitespace-pre-wrap rounded-lg border border-border bg-background p-3 text-[13px] leading-relaxed text-foreground">
                    {detailTarget.description}
                  </p>
                </div>

                {detailTarget.reason && (
                  <div>
                    <p className="text-xs font-semibold text-muted-foreground uppercase">
                      Alasan / Latar Belakang
                    </p>
                    <p className="mt-1 whitespace-pre-wrap rounded-lg border border-border bg-background p-3 text-[13px] leading-relaxed text-foreground">
                      {detailTarget.reason}
                    </p>
                  </div>
                )}

                {detailTarget.reviewedByName && (
                  <div className="rounded-lg border border-border bg-secondary/40 p-3 text-xs">
                    <p className="font-semibold text-foreground">
                      Hasil Peninjauan oleh {detailTarget.reviewedByName} (
                      {formatDateTimeId(detailTarget.reviewedAt)})
                    </p>
                    <p className="mt-1 whitespace-pre-wrap text-slate-700">
                      {detailTarget.reviewNote || "Tidak ada catatan tambahan."}
                    </p>
                  </div>
                )}
              </div>

              <DialogFooter>
                {canApprove && detailTarget.status === "pending" && (
                  <>
                    <Button
                      type="button"
                      variant="destructive"
                      size="sm"
                      onClick={() => {
                        setReviewNote("");
                        setReviewTarget({
                          item: detailTarget,
                          decision: "rejected",
                        });
                      }}
                    >
                      Tolak
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setReviewNote("");
                        setReviewTarget({
                          item: detailTarget,
                          decision: "approved",
                        });
                      }}
                    >
                      Setujui
                    </Button>
                  </>
                )}
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDetailTarget(null)}
                >
                  Tutup
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
