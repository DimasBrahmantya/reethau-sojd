import "server-only";

import fs from "node:fs";
import path from "node:path";
import { BRANDING_DEFAULTS } from "@/lib/constants/branding";
import type { CompanySettingsRow } from "@/types/database";
import type { ExportBranding, SignatureColumn } from "./types";

/**
 * Standard A4 dimensions and margins used across PDF, DOCX, and XLSX generators.
 */
export const EXPORT_PAPER = {
  // Points (1 pt = 1/72 inch)
  a4PortraitPt: { width: 595.28, height: 841.89 },
  a4LandscapePt: { width: 841.89, height: 595.28 },
  // Twips for DOCX (1 inch = 1440 twips, 1 mm ≈ 56.6929 twips)
  a4PortraitTwip: { width: 11906, height: 16838 },
  a4LandscapeTwip: { width: 16838, height: 11906 },
  // Margins in pt (approx 15mm portrait, 12mm landscape)
  marginPortraitPt: { top: 42, right: 42, bottom: 44, left: 42 },
  marginLandscapePt: { top: 34, right: 34, bottom: 36, left: 34 },
  // Margins in twips
  marginPortraitTwip: { top: 850, right: 850, bottom: 850, left: 850 },
  marginLandscapeTwip: { top: 680, right: 680, bottom: 680, left: 680 },
  // Margins in inches (ExcelJS)
  marginExcelPortrait: {
    top: 0.6,
    right: 0.5,
    bottom: 0.6,
    left: 0.5,
    header: 0.25,
    footer: 0.25,
  },
  marginExcelLandscape: {
    top: 0.5,
    right: 0.45,
    bottom: 0.5,
    left: 0.45,
    header: 0.25,
    footer: 0.25,
  },
} as const;

export const EXPORT_COLORS = {
  text: "#0F172A",
  body: "#334155",
  muted: "#64748B",
  border: "#CBD5E1",
  borderLight: "#E2E8F0",
  surface: "#FFFFFF",
  surfaceMuted: "#F8FAFC",
  warning: "#D97706",
  warningBg: "#FFFBEB",
  warningBorder: "#F59E0B",
  warningText: "#92400E",
  connector: "#94A3B8",
} as const;

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function darkenHex(hex: string, factor: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return BRANDING_DEFAULTS.primaryDarkColor;
  return rgbToHex(rgb.r * (1 - factor), rgb.g * (1 - factor), rgb.b * (1 - factor));
}

function tintHex(hex: string, ratio: number): string {
  const rgb = hexToRgb(hex);
  if (!rgb) return BRANDING_DEFAULTS.primarySoftColor;
  return rgbToHex(
    rgb.r + (255 - rgb.r) * ratio,
    rgb.g + (255 - rgb.g) * ratio,
    rgb.b + (255 - rgb.b) * ratio
  );
}

/**
 * Normalizes a hex color without leading '#' for DOCX/ExcelJS APIs.
 */
export function stripHash(hex: string): string {
  return hex.replace(/^#/, "").toUpperCase();
}

/**
 * Builds complete branding tokens from company_settings row with safe defaults.
 */
export function resolveExportBranding(
  settings: Partial<CompanySettingsRow> | null | undefined
): ExportBranding {
  const storedPrimary = settings?.primary_color?.trim() || "";
  const isLegacyDefault =
    !storedPrimary ||
    storedPrimary.toUpperCase() === "#007643" ||
    storedPrimary.toUpperCase() === "#1B7A4A";
  const rawPrimary = isLegacyDefault
    ? BRANDING_DEFAULTS.primaryColor
    : storedPrimary;
  const isDefaultPrimary =
    rawPrimary.toUpperCase() === BRANDING_DEFAULTS.primaryColor.toUpperCase();

  return {
    companyName: settings?.company_name?.trim() || BRANDING_DEFAULTS.companyName,
    address: settings?.address?.trim() || BRANDING_DEFAULTS.address,
    logoPath: settings?.logo_path?.trim() || "/branding/reethau.png",
    primaryColor: rawPrimary,
    primaryDarkColor: isDefaultPrimary
      ? BRANDING_DEFAULTS.primaryDarkColor
      : darkenHex(rawPrimary, 0.35),
    primarySoftColor: isDefaultPrimary
      ? BRANDING_DEFAULTS.primarySoftColor
      : tintHex(rawPrimary, 0.9),
    secondaryColor: isDefaultPrimary
      ? BRANDING_DEFAULTS.secondaryColor
      : tintHex(rawPrimary, 0.25),
    accentColor: isDefaultPrimary
      ? BRANDING_DEFAULTS.accentColor
      : tintHex(rawPrimary, 0.35),
    preparedBy: settings?.prepared_by?.trim() || null,
    reviewedBy: settings?.reviewed_by?.trim() || null,
    approvedBy: settings?.approved_by?.trim() || null,
    documentCodePrefix: settings?.document_code_prefix?.trim() || "RCE",
    soVersion: settings?.so_version?.trim() || null,
    soEffectiveDate: settings?.so_effective_date?.trim() || null,
    standardHseClause: settings?.standard_hse_clause?.trim() || null,
  };
}

/**
 * Adds 1 year to a YYYY-MM-DD effective date as a default next review date.
 */
export function computeDefaultNextReviewDate(
  effectiveDate: string | null | undefined
): string | null {
  if (!effectiveDate || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate)) {
    return null;
  }
  const [y, m, d] = effectiveDate.split("-").map(Number);
  const nextYear = y + 1;
  // Handle Feb 29 -> Feb 28 on non-leap years
  const day = m === 2 && d === 29 ? 28 : d;
  return `${nextYear}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const DEPARTMENT_PALETTE = [
  "#007941", // Hijau Zamrud
  "#00A262", // Hijau Giok
  "#4BAB48", // Hijau Daun
  "#0369A1", // Sky Blue
  "#7C3AED", // Violet
  "#B45309", // Amber
  "#0F766E", // Teal
  "#BE123C", // Rose
] as const;

export function getDepartmentAccentColor(index: number): string {
  return DEPARTMENT_PALETTE[Math.abs(index) % DEPARTMENT_PALETTE.length];
}

/**
 * Builds the 3-column signature block definition per EXPORT_SPECIFICATION §9.
 */
export function getSignatureColumns(branding: ExportBranding): SignatureColumn[] {
  return [
    { label: "Disusun oleh,", name: branding.preparedBy },
    { label: "Diperiksa oleh,", name: branding.reviewedBy },
    { label: "Disetujui oleh,", name: branding.approvedBy },
  ];
}

let cachedDefaultLogo: Buffer | null | undefined;

/**
 * Loads the company PNG logo from public/ for embedding into PDF, DOCX, and XLSX.
 * Returns null gracefully if no local PNG file exists.
 */
export function loadCompanyLogoPng(logoPath: string | null): Buffer | null {
  const candidates: string[] = [];

  if (logoPath && logoPath.startsWith("/") && logoPath.toLowerCase().endsWith(".png")) {
    const safeRelative = logoPath.replace(/^\/+/, "");
    candidates.push(path.join(process.cwd(), "public", safeRelative));
  }

  candidates.push(path.join(process.cwd(), "public", "branding", "reethau.png"));

  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        return fs.readFileSync(filePath);
      }
    } catch {
      // ignore and try fallback
    }
  }

  if (cachedDefaultLogo !== undefined) {
    return cachedDefaultLogo;
  }
  cachedDefaultLogo = null;
  return null;
}

export function formatExportTimestamp(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date) + " WIB";
}

export function formatExportDate(value: string | null | undefined): string {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

export function sanitizeFilenameSegment(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_-]+/g, "-")
    .toLowerCase()
    .slice(0, 48);
}

export function buildExportFilename(params: {
  type: "so" | "jd" | "bundle";
  format: "pdf" | "docx" | "xlsx";
  positionName?: string;
  date: Date;
}): string {
  const y = params.date.getFullYear();
  const m = String(params.date.getMonth() + 1).padStart(2, "0");
  const d = String(params.date.getDate()).padStart(2, "0");
  const stamp = `${y}${m}${d}`;

  if (params.type === "so") {
    return `struktur-organisasi-reethau-${stamp}.${params.format}`;
  }
  if (params.type === "bundle") {
    return `paket-so-jd-reethau-${stamp}.${params.format}`;
  }
  if (params.positionName) {
    const slug = sanitizeFilenameSegment(params.positionName) || "jabatan";
    return `jd-${slug}-${stamp}.${params.format}`;
  }
  return `job-description-aktif-reethau-${stamp}.${params.format}`;
}
