"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileImage, FileText, Paperclip, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { confirmWrite } from "@/lib/confirmed-write";
import { useHydrated } from "@/lib/use-hydrated";
import { FileInput } from "@/components/ui/file-input";

export interface AttachmentItem {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
}

const accepted: Record<string, string> = {
  "application/pdf": "PDF",
  "image/png": "PNG",
  "image/jpeg": "JPEG",
  "image/webp": "WebP",
};
const sizeLimit = 5 * 1024 * 1024;
type Failure = "storage" | "type" | "size" | "invalid" | "capacity" | "failed";

const failureOf = (status: number): Failure =>
  status === 503
    ? "storage"
    : status === 400
      ? "invalid"
      : status === 429
        ? "capacity"
        : "failed";

function formatSize(bytes: number, locale: string) {
  const megabytes = bytes >= 1024 * 1024;
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: megabytes ? "megabyte" : "kilobyte",
    maximumFractionDigits: megabytes ? 1 : 0,
  }).format(
    Math.max(bytes / (megabytes ? 1024 * 1024 : 1024), megabytes ? 0 : 1),
  );
}

/** Receipts of one entry. Listing works without storage; moving a file needs it. */
export function AttachmentsPanel({
  entryId,
  initial,
}: {
  entryId: string;
  initial: AttachmentItem[];
}) {
  const x = useTranslations("LedgerExtras");
  const locale = useLocale();
  const ready = useHydrated();
  const queryClient = useQueryClient();
  const [items, setItems] = useState(initial);
  const [uploading, setUploading] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [removing, setRemoving] = useState<AttachmentItem | null>(null);

  async function upload(file: File) {
    if (!accepted[file.type]) return setFailure("type");
    if (file.size > sizeLimit) return setFailure("size");
    setFailure(null);
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const url = `/api/ledger/entries/${entryId}/attachments`;
      const response = await fetch(url, { method: "POST", body });
      if (!response.ok) return setFailure(failureOf(response.status));
      const { attachment, sync } = (await response.json()) as {
        attachment: AttachmentItem;
        sync?: Parameters<typeof confirmWrite>[1];
      };
      // The movement detail would otherwise reopen without the new file.
      await confirmWrite(queryClient, sync);
      setItems((current) => [
        {
          id: attachment.id,
          fileName: attachment.fileName,
          contentType: attachment.contentType,
          size: attachment.size,
        },
        ...current,
      ]);
    } catch {
      setFailure("failed");
    } finally {
      setUploading(false);
    }
  }

  async function download(item: AttachmentItem) {
    setFailure(null);
    try {
      const response = await fetch(`/api/attachments/${item.id}`);
      if (!response.ok) return setFailure(failureOf(response.status));
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = item.fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setFailure("failed");
    }
  }

  return (
    <Panel
      title={x("attachments")}
      description={x("attachmentsNote")}
      icon={Paperclip}
    >
      <FileInput
        className="mb-2.5"
        accept={Object.keys(accepted).join(",")}
        aria-label={x("attachmentUpload")}
        disabled={!ready}
        busy={uploading}
        busyLabel={x("attachmentUploading")}
        onFile={(file) => void upload(file)}
      />
      {failure && (
        <Notice
          tone={failure === "storage" ? "warning" : "danger"}
          role="alert"
          className="mb-2"
        >
          {x(`attachmentError_${failure}`)}
        </Notice>
      )}
      {items.length === 0 ? (
        <p className="text-[13px] leading-5 text-muted-foreground">
          {x("attachmentsEmpty")}
        </p>
      ) : (
        <ul className="divide-y divide-divider">
          {items.map((item) => {
            const Icon = item.contentType.startsWith("image/")
              ? FileImage
              : FileText;
            return (
              <li
                key={item.id}
                className="flex min-w-0 items-center gap-2.5 py-1.5"
              >
                <Icon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
                    {item.fileName}
                  </p>
                  <p className="text-xs leading-4 text-muted-foreground">
                    {accepted[item.contentType] ?? item.contentType} ·{" "}
                    {formatSize(item.size, locale)}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={x("attachmentDownload", { name: item.fileName })}
                  onClick={() => void download(item)}
                >
                  <Download aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={x("attachmentDelete", { name: item.fileName })}
                  onClick={() => setRemoving(item)}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {removing && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setRemoving(null);
          }}
          title={x("attachmentDeleteTitle")}
          description={removing.fileName}
          confirmLabel={x("attachmentDeleteConfirm")}
          variant="danger"
          onConfirm={async () => {
            const url = `/api/attachments/${removing.id}`;
            const response = await fetch(url, { method: "DELETE" }).catch(
              () => null,
            );
            if (response?.ok) {
              const { sync } = (await response.json().catch(() => ({}))) as {
                sync?: Parameters<typeof confirmWrite>[1];
              };
              await confirmWrite(queryClient, sync);
              return removing.id;
            }
            return {
              error: x(
                `attachmentError_${response ? failureOf(response.status) : "failed"}`,
              ),
            };
          }}
          onComplete={(id) =>
            setItems((current) => current.filter((item) => item.id !== id))
          }
        />
      )}
    </Panel>
  );
}
