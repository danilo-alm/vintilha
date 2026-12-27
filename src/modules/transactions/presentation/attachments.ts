export interface AttachmentItem {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
}

/** What a movement accepts as a receipt, by the name people know. */
export const attachmentTypes: Record<string, string> = {
  "application/pdf": "PDF",
  "image/png": "PNG",
  "image/jpeg": "JPEG",
  "image/webp": "WebP",
};

export type AttachmentFailure =
  "storage" | "type" | "size" | "invalid" | "capacity" | "failed";
export const attachmentFailure = (status: number): AttachmentFailure =>
  status === 503
    ? "storage"
    : status === 400
      ? "invalid"
      : status === 429
        ? "capacity"
        : "failed";

export function attachmentSize(bytes: number, locale: string) {
  const megabytes = bytes >= 1024 * 1024;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: megabytes ? "megabyte" : "kilobyte",
    maximumFractionDigits: megabytes ? 1 : 0,
  }).format(
    Math.max(bytes / (megabytes ? 1024 * 1024 : 1024), megabytes ? 0 : 1),
  );
}
