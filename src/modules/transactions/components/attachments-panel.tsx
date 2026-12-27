"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileImage, FileText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { Panel } from "@/components/ui/panel";
import { confirmWrite } from "@/lib/confirmed-write";
import { useHydrated } from "@/lib/use-hydrated";
import { FileInput } from "@/components/ui/file-input";
import {
  attachmentFailure,
  attachmentSize,
  attachmentTypes,
  type AttachmentFailure,
  type AttachmentItem,
} from "../presentation/attachments";

export type { AttachmentItem };

const sizeLimit = 5 * 1024 * 1024;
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
  const [failure, setFailure] = useState<AttachmentFailure | null>(null);
  const [removing, setRemoving] = useState<AttachmentItem | null>(null);

  async function upload(file: File) {
    if (!attachmentTypes[file.type]) return setFailure("type");
    if (file.size > sizeLimit) return setFailure("size");
    setFailure(null);
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const url = `/api/ledger/entries/${entryId}/attachments`;
      const response = await fetch(url, { method: "POST", body });
      if (!response.ok) return setFailure(attachmentFailure(response.status));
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
      if (!response.ok) return setFailure(attachmentFailure(response.status));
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
    <Panel title={x("attachments")}>
      <FileInput
        roomy
        shortLabel={x("attachmentAdd")}
        hint={x("attachmentsNote")}
        accept={Object.keys(attachmentTypes).join(",")}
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
          className="mt-2"
        >
          {x(`attachmentError_${failure}`)}
        </Notice>
      )}
      {items.length > 0 && (
        <ul className="mt-2 divide-y divide-divider">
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
                  <p className="text-sm leading-5 font-medium [overflow-wrap:anywhere]">
                    {item.fileName}
                  </p>
                  <p className="text-xs leading-4 text-muted-foreground">
                    {attachmentTypes[item.contentType] ?? item.contentType},{" "}
                    {attachmentSize(item.size, locale)}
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
                `attachmentError_${response ? attachmentFailure(response.status) : "failed"}`,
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
