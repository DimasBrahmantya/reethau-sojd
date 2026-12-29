"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Palette } from "lucide-react";
import { updateCompanySettingsAction } from "@/actions/company-settings";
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
import type { ExportBranding } from "@/lib/export/types";

interface BrandingSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  branding: ExportBranding;
  onSaved: (message: string) => void;
}

export function BrandingSettingsDialog({
  open,
  onOpenChange,
  branding,
  onSaved,
}: BrandingSettingsDialogProps) {
  const router = useRouter();
  const [companyName, setCompanyName] = useState(branding.companyName);
  const [address, setAddress] = useState(branding.address);
  const [primaryColor, setPrimaryColor] = useState(branding.primaryColor);
  const [preparedBy, setPreparedBy] = useState(branding.preparedBy ?? "");
  const [reviewedBy, setReviewedBy] = useState(branding.reviewedBy ?? "");
  const [approvedBy, setApprovedBy] = useState(branding.approvedBy ?? "");
  const [documentCodePrefix, setDocumentCodePrefix] = useState(
    branding.documentCodePrefix || "RCE"
  );
  const [soVersion, setSoVersion] = useState(branding.soVersion ?? "");
  const [soEffectiveDate, setSoEffectiveDate] = useState(
    branding.soEffectiveDate ?? ""
  );
  const [standardHseClause, setStandardHseClause] = useState(
    branding.standardHseClause ?? ""
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    startTransition(async () => {
      const res = await updateCompanySettingsAction({
        companyName,
        address,
        primaryColor,
        preparedBy,
        reviewedBy,
        approvedBy,
        documentCodePrefix,
        soVersion: soVersion || null,
        soEffectiveDate: soEffectiveDate || null,
        standardHseClause: standardHseClause || null,
      });

      if (!res.success) {
        setError(res.error);
        return;
      }

      onOpenChange(false);
      onSaved(res.message ?? "Konfigurasi branding berhasil disimpan.");
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[580px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-[17px]">
            <Palette className="h-4 w-4 text-primary" />
            Konfigurasi Branding &amp; Blok Tanda Tangan
          </DialogTitle>
          <DialogDescription className="text-xs">
            Pengaturan ini disimpan di tabel <code className="font-mono">company_settings</code>{" "}
            dan langsung diterapkan pada seluruh hasil export PDF, Word, dan Excel.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger-title">
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="branding-company-name" className="text-xs font-semibold">
              Nama Perusahaan *
            </Label>
            <Input
              id="branding-company-name"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              required
              disabled={isPending}
              className="h-9 text-[13px]"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branding-address" className="text-xs font-semibold">
              Alamat Kop Surat
            </Label>
            <Textarea
              id="branding-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              rows={2}
              disabled={isPending}
              className="text-[13px]"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branding-color" className="text-xs font-semibold">
              Warna Aksen Utama (Hex) *
            </Label>
            <div className="flex items-center gap-2.5">
              <input
                type="color"
                aria-label="Pilih warna utama"
                value={/^#[0-9A-Fa-f]{6}$/.test(primaryColor) ? primaryColor : "#007941"}
                onChange={(e) => setPrimaryColor(e.target.value.toUpperCase())}
                disabled={isPending}
                className="h-9 w-12 cursor-pointer rounded-md border border-input bg-card p-1"
              />
              <Input
                id="branding-color"
                value={primaryColor}
                onChange={(e) => setPrimaryColor(e.target.value)}
                placeholder="#007941"
                required
                disabled={isPending}
                className="h-9 max-w-[140px] font-mono text-[13px]"
              />
              <span className="text-[11px] text-muted-foreground">
                Default Reethau: #007941
              </span>
            </div>
          </div>

          <div className="border-t border-border pt-3">
            <p className="text-xs font-bold tracking-wide text-brand-dark uppercase">
              Penomoran Dokumen &amp; Versi Struktur Organisasi
            </p>
            <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="doc-prefix" className="text-[11px] font-semibold">
                  Prefix Kode Dokumen
                </Label>
                <Input
                  id="doc-prefix"
                  value={documentCodePrefix}
                  onChange={(e) =>
                    setDocumentCodePrefix(e.target.value.toUpperCase())
                  }
                  placeholder="RCE"
                  maxLength={15}
                  disabled={isPending}
                  className="h-8 font-mono text-xs uppercase"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="so-version" className="text-[11px] font-semibold">
                  Versi / Revisi SO
                </Label>
                <Input
                  id="so-version"
                  value={soVersion}
                  onChange={(e) => setSoVersion(e.target.value)}
                  placeholder="mis. Rev. 01"
                  maxLength={40}
                  disabled={isPending}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="so-effective" className="text-[11px] font-semibold">
                  Tanggal Berlaku SO
                </Label>
                <Input
                  id="so-effective"
                  type="date"
                  value={soEffectiveDate}
                  onChange={(e) => setSoEffectiveDate(e.target.value)}
                  disabled={isPending}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-3">
            <Label htmlFor="hse-clause" className="text-xs font-bold tracking-wide text-brand-dark uppercase">
              Blok Standar K3L / HSE &amp; Kepatuhan JD (Opsional)
            </Label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Jika diisi, paragraf ini otomatis ditempel pada seluruh dokumen Job Description.
            </p>
            <Textarea
              id="hse-clause"
              value={standardHseClause}
              onChange={(e) => setStandardHseClause(e.target.value)}
              placeholder="mis. Mematuhi seluruh kebijakan K3L/HSE, standar keselamatan kerja, dan kerahasiaan informasi perusahaan..."
              rows={3}
              maxLength={2000}
              disabled={isPending}
              className="mt-2 text-xs"
            />
          </div>

          <div className="border-t border-border pt-3">
            <p className="text-xs font-bold tracking-wide text-brand-dark uppercase">
              Penanda Tangan Default (Opsional)
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Kosongkan jika ingin dicetak sebagai garis tanda tangan kosong.
            </p>

            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label htmlFor="sig-prepared" className="text-[11px] font-semibold">
                  Disusun oleh
                </Label>
                <Input
                  id="sig-prepared"
                  value={preparedBy}
                  onChange={(e) => setPreparedBy(e.target.value)}
                  placeholder="Nama / Jabatan"
                  disabled={isPending}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sig-reviewed" className="text-[11px] font-semibold">
                  Diperiksa oleh
                </Label>
                <Input
                  id="sig-reviewed"
                  value={reviewedBy}
                  onChange={(e) => setReviewedBy(e.target.value)}
                  placeholder="Nama / Jabatan"
                  disabled={isPending}
                  className="h-8 text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sig-approved" className="text-[11px] font-semibold">
                  Disetujui oleh
                </Label>
                <Input
                  id="sig-approved"
                  value={approvedBy}
                  onChange={(e) => setApprovedBy(e.target.value)}
                  placeholder="Nama / Jabatan"
                  disabled={isPending}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              Batal
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
              Simpan Konfigurasi
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
