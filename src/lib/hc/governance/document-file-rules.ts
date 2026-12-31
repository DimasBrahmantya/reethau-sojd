import { getFileExtension, sanitizeEvidenceFileName } from "@/lib/hc/evidence-rules";

export { sanitizeEvidenceFileName as sanitizeDocumentFileName };

export const HC_DOCUMENTS_BUCKET = "hc-documents";
export const HC_DOCUMENT_MAX_BYTES = 15 * 1024 * 1024; // 15 MB
export const HC_DOCUMENT_SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

export const HC_DOCUMENT_ALLOWED_MIME_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type HcDocumentMimeType = (typeof HC_DOCUMENT_ALLOWED_MIME_TYPES)[number];

export const HC_DOCUMENT_EXTENSION_MAP: Record<HcDocumentMimeType, readonly string[]> = {
  "application/pdf": [".pdf"],
  "application/msword": [".doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.ms-excel": [".xls"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "text/plain": [".txt"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
};

export const HC_DOCUMENT_ACCEPT_ATTR =
  ".pdf,.doc,.docx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.webp";

export function validateDocumentFileMeta(input: {
  fileName: string;
  fileType: string;
  fileSize: number;
}): { valid: true; normalizedMime: HcDocumentMimeType } | { valid: false; error: string } {
  const cleanName = input.fileName.trim();
  if (!cleanName) {
    return { valid: false, error: "Nama file dokumen tidak valid." };
  }
  if (!Number.isFinite(input.fileSize) || input.fileSize <= 0) {
    return { valid: false, error: `File "${cleanName}" kosong.` };
  }
  if (input.fileSize > HC_DOCUMENT_MAX_BYTES) {
    return {
      valid: false,
      error: `Ukuran file "${cleanName}" melebihi batas maksimal 15 MB.`,
    };
  }

  const ext = getFileExtension(cleanName);
  const rawMime = input.fileType.toLowerCase().trim();
  let resolvedMime: HcDocumentMimeType | null = null;

  if ((HC_DOCUMENT_ALLOWED_MIME_TYPES as readonly string[]).includes(rawMime)) {
    resolvedMime = rawMime as HcDocumentMimeType;
  } else if (!rawMime || rawMime === "application/octet-stream") {
    for (const [mime, exts] of Object.entries(HC_DOCUMENT_EXTENSION_MAP)) {
      if (exts.includes(ext)) {
        resolvedMime = mime as HcDocumentMimeType;
        break;
      }
    }
  }

  if (!resolvedMime) {
    return {
      valid: false,
      error: `Format file "${cleanName}" tidak didukung. Gunakan PDF, DOC/DOCX, XLS/XLSX, TXT, JPG, PNG, atau WEBP.`,
    };
  }

  const allowedExts = HC_DOCUMENT_EXTENSION_MAP[resolvedMime];
  if (!ext || !allowedExts.includes(ext)) {
    return {
      valid: false,
      error: `Ekstensi file "${cleanName}" tidak sesuai dengan tipe kontennya (${resolvedMime}).`,
    };
  }

  return { valid: true, normalizedMime: resolvedMime };
}

export function buildDocumentStoragePath(params: {
  documentId: string;
  versionNumber: string;
  fileName: string;
  uniqueToken: string;
}): string {
  const safeVersion = params.versionNumber
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24) || "v1";
  const safeName = sanitizeEvidenceFileName(params.fileName);
  return `documents/${params.documentId}/${safeVersion}-${params.uniqueToken}-${safeName}`;
}
