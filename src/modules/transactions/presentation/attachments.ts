import { attachmentLimit } from "@/modules/attachments/contracts/files";
import type { SyncWriteResult } from "@/modules/sync/contracts/protocol";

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

/** Why a file would be refused, known before sending it. */
export const attachmentRefusal = (file: {
  type: string;
  size: number;
}): AttachmentFailure | null =>
  !attachmentTypes[file.type]
    ? "type"
    : file.size > attachmentLimit
      ? "size"
      : file.size === 0
        ? "invalid"
        : null;

/** What both platforms' answers have in common. */
interface Answer {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

/** Sends a receipt; `post` carries the file the way each platform does. Never rejects. */
export async function sendAttachment(
  entryId: string,
  post: (url: string) => Promise<Answer>,
): Promise<
  | { attachment: AttachmentItem; sync?: SyncWriteResult }
  | { failure: AttachmentFailure }
> {
  try {
    const response = await post(`/api/ledger/entries/${entryId}/attachments`);
    if (!response.ok) return { failure: attachmentFailure(response.status) };
    const { attachment, sync } = (await response.json()) as {
      attachment: AttachmentItem;
      sync?: SyncWriteResult;
    };
    const { id, fileName, contentType, size } = attachment;
    return { attachment: { id, fileName, contentType, size }, sync };
  } catch {
    return { failure: "failed" };
  }
}

export function attachmentSize(bytes: number, locale: string) {
  const megabytes = bytes >= 1024 * 1024;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: megabytes ? "megabyte" : "kilobyte",
    maximumFractionDigits: megabytes ? 1 : 0,
  }).format(
    // Rounded here as well: the app's engine does not round a number with a unit.
    megabytes
      ? Math.round((bytes / (1024 * 1024)) * 10) / 10
      : Math.max(Math.round(bytes / 1024), 1),
  );
}
