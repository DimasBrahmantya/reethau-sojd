export const HC_EVIDENCE_BUCKET = "hc-evidences";
export const HC_EVIDENCE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const HC_EVIDENCE_MAX_FILES_PER_UPLOAD = 10;
export const HC_EVIDENCE_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export const HC_EVIDENCE_ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-excel",
] as const;

export type HcEvidenceMimeType = (typeof HC_EVIDENCE_ALLOWED_MIME_TYPES)[number];

export type HcEvidenceKind = "image" | "pdf" | "excel";

export const HC_EVIDENCE_EXTENSION_MAP: Record<HcEvidenceMimeType, readonly string[]> = {
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "application/pdf": [".pdf"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "application/vnd.ms-excel": [".xls"],
};

export const HC_EVIDENCE_ACCEPT_ATTR =
  ".jpg,.jpeg,.png,.webp,.pdf,.xlsx,.xls,image/jpeg,image/png,image/webp,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";

export function isAllowedEvidenceMimeType(
  mimeType: string
): mimeType is HcEvidenceMimeType {
  return (HC_EVIDENCE_ALLOWED_MIME_TYPES as readonly string[]).includes(
    mimeType.toLowerCase().trim()
  );
}

export function getFileExtension(fileName: string): string {
  const trimmed = fileName.trim();
  const dotIdx = trimmed.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) return "";
  return trimmed.slice(dotIdx).toLowerCase();
}

export function getEvidenceKind(fileType: string): HcEvidenceKind {
  const normalized = fileType.toLowerCase().trim();
  if (normalized.startsWith("image/")) return "image";
  if (normalized === "application/pdf") return "pdf";
  return "excel";
}

export function isPreviewableEvidence(fileType: string): boolean {
  const kind = getEvidenceKind(fileType);
  return kind === "image" || kind === "pdf";
}

export function getEvidenceKindLabel(fileType: string): string {
  const kind = getEvidenceKind(fileType);
  if (kind === "image") return "Foto";
  if (kind === "pdf") return "PDF";
  return "Excel";
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface EvidenceFileMetaInput {
  fileName: string;
  fileType: string;
  fileSize: number;
}

export type EvidenceValidationResult =
  | { valid: true; normalizedMime: HcEvidenceMimeType }
  | { valid: false; error: string };

/**
 * Strict validation of file name, extension, MIME type, and file size (max 10 MB).
 */
export function validateEvidenceFileMeta(
  input: EvidenceFileMetaInput
): EvidenceValidationResult {
  const cleanName = input.fileName.trim();
  if (!cleanName) {
    return { valid: false, error: "Nama file bukti tidak valid." };
  }

  if (!Number.isFinite(input.fileSize) || input.fileSize <= 0) {
    return {
      valid: false,
      error: `File "${cleanName}" kosong dan tidak dapat diunggah.`,
    };
  }

  if (input.fileSize > HC_EVIDENCE_MAX_BYTES) {
    return {
      valid: false,
      error: `Ukuran file "${cleanName}" melebihi batas maksimal 10 MB.`,
    };
  }

  const normalizedMime = input.fileType.toLowerCase().trim();
  const ext = getFileExtension(cleanName);

  // Some browsers send empty or generic MIME for .xlsx/.xls; resolve from extension only if MIME is empty/octet-stream
  let resolvedMime: HcEvidenceMimeType | null = null;
  if (isAllowedEvidenceMimeType(normalizedMime)) {
    resolvedMime = normalizedMime;
  } else if (
    normalizedMime === "" ||
    normalizedMime === "application/octet-stream"
  ) {
    for (const [mime, exts] of Object.entries(HC_EVIDENCE_EXTENSION_MAP)) {
      if (exts.includes(ext)) {
        resolvedMime = mime as HcEvidenceMimeType;
        break;
      }
    }
  }

  if (!resolvedMime) {
    return {
      valid: false,
      error: `Format file "${cleanName}" tidak didukung. Hanya menerima Foto (JPG/PNG/WEBP), PDF, dan Excel (XLSX/XLS).`,
    };
  }

  const allowedExts = HC_EVIDENCE_EXTENSION_MAP[resolvedMime];
  if (!ext || !allowedExts.includes(ext)) {
    return {
      valid: false,
      error: `Ekstensi file "${cleanName}" tidak sesuai dengan tipe kontennya (${resolvedMime}).`,
    };
  }

  return { valid: true, normalizedMime: resolvedMime };
}

/**
 * Verifies file magic bytes on the server to prevent MIME/extension spoofing.
 */
export function verifyEvidenceMagicBytes(
  bytes: Uint8Array,
  expectedMime: HcEvidenceMimeType
): boolean {
  if (bytes.length < 4) return false;

  switch (expectedMime) {
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png":
      return (
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47
      );
    case "image/webp":
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 && // R
        bytes[1] === 0x49 && // I
        bytes[2] === 0x46 && // F
        bytes[3] === 0x46 && // F
        bytes[8] === 0x57 && // W
        bytes[9] === 0x45 && // E
        bytes[10] === 0x42 && // B
        bytes[11] === 0x50 // P
      );
    case "application/pdf":
      return (
        bytes[0] === 0x25 && // %
        bytes[1] === 0x50 && // P
        bytes[2] === 0x44 && // D
        bytes[3] === 0x46 // F
      );
    case "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
      // XLSX is a ZIP container: PK\x03\x04
      return (
        bytes[0] === 0x50 &&
        bytes[1] === 0x4b &&
        bytes[2] === 0x03 &&
        bytes[3] === 0x04
      );
    case "application/vnd.ms-excel":
      // Legacy XLS is OLE2 Compound Document: D0 CF 11 E0
      return (
        bytes[0] === 0xd0 &&
        bytes[1] === 0xcf &&
        bytes[2] === 0x11 &&
        bytes[3] === 0xe0
      );
    default:
      return false;
  }
}

export function sanitizeEvidenceFileName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, "").trim();
  const ext = getFileExtension(base);
  const nameWithoutExt = ext ? base.slice(0, -ext.length) : base;
  const safeStem = nameWithoutExt
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
  return `${safeStem || "evidence"}${ext}`;
}

export function buildEvidenceStoragePath(params: {
  activityId: string;
  activityUpdateId?: string | null;
  fileName: string;
  uniqueToken: string;
}): string {
  const safeName = sanitizeEvidenceFileName(params.fileName);
  const folder = params.activityUpdateId ?? "general";
  return `activities/${params.activityId}/${folder}/${params.uniqueToken}-${safeName}`;
}