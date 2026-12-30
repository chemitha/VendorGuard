export const MAX_INGEST_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

export const SUPPORTED_DOC_EXTENSIONS = [
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".heic",
  ".heif",
  ".tif",
  ".tiff",
] as const;

export const SUPPORTED_DOC_ACCEPT_ATTR = SUPPORTED_DOC_EXTENSIONS.join(",");

export const SUPPORTED_DOC_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/tiff",
  "image/x-tiff",
]);

export function formatUploadFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getFileExtension(fileName: string): string {
  const cleanName = fileName.trim().toLowerCase();
  const lastDot = cleanName.lastIndexOf(".");
  if (lastDot <= 0 || lastDot === cleanName.length - 1) return "";
  return cleanName.slice(lastDot);
}

/**
 * Checks DataTransfer during dragenter/dragover without requiring full File objects
 * (browsers hide DataTransfer.files until drop, but expose DataTransfer.items with MIME types).
 */
export function hasPotentiallySupportedDraggedFiles(
  dataTransfer: DataTransfer | null | undefined
): boolean {
  if (!dataTransfer) return false;
  const types = Array.from(dataTransfer.types || []);
  if (!types.includes("Files")) return false;

  const items = dataTransfer.items ? Array.from(dataTransfer.items) : [];
  if (items.length === 0) return true;

  const fileItems = items.filter((item) => item.kind === "file");
  if (fileItems.length === 0) return false;

  return fileItems.some((item) => {
    const mime = (item.type || "").toLowerCase().trim();
    // Empty MIME during dragover happens on some OS/file combos (verified at drop time)
    if (!mime) return true;
    return SUPPORTED_DOC_MIME_TYPES.has(mime);
  });
}

export function isSupportedDocumentFile(file: File): {
  valid: boolean;
  reason?: "unsupported_type" | "too_large" | "empty";
} {
  if (!file || (file.size === 0 && !file.type)) {
    return { valid: false, reason: "empty" };
  }

  const ext = getFileExtension(file.name || "");
  const mime = (file.type || "").toLowerCase().trim();
  const hasSupportedExt = (SUPPORTED_DOC_EXTENSIONS as readonly string[]).includes(ext);
  const hasSupportedMime = SUPPORTED_DOC_MIME_TYPES.has(mime);

  // If the file has an explicit unsupported extension (e.g. .docx, .txt, .zip, .xlsx), reject it.
  if (ext && !hasSupportedExt) {
    return { valid: false, reason: "unsupported_type" };
  }

  // If there is no supported extension, require a supported MIME type.
  if (!hasSupportedExt && !hasSupportedMime) {
    return { valid: false, reason: "unsupported_type" };
  }

  // If MIME is explicitly set to something non-octet-stream that isn't supported, reject it.
  if (mime && mime !== "application/octet-stream" && !hasSupportedMime) {
    return { valid: false, reason: "unsupported_type" };
  }

  if (file.size === 0) {
    return { valid: false, reason: "empty" };
  }

  if (file.size > MAX_INGEST_FILE_SIZE_BYTES) {
    return { valid: false, reason: "too_large" };
  }

  return { valid: true };
}

export interface PartitionedUploadFiles {
  supported: File[];
  unsupportedCount: number;
  oversizedCount: number;
}

export function partitionSupportedDocumentFiles(
  files: File[] | FileList
): PartitionedUploadFiles {
  const list = Array.from(files || []);
  const supported: File[] = [];
  let unsupportedCount = 0;
  let oversizedCount = 0;

  for (const file of list) {
    const check = isSupportedDocumentFile(file);
    if (check.valid) {
      supported.push(file);
    } else if (check.reason === "too_large") {
      oversizedCount += 1;
    } else {
      unsupportedCount += 1;
    }
  }

  return { supported, unsupportedCount, oversizedCount };
}
