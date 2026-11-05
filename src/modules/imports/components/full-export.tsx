"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Panel } from "@/components/ui/panel";

/** Fetched rather than linked, so a failure stays in the dialog instead of opening an error page. */
async function download() {
  const response = await fetch("/api/export/full");
  if (!response.ok) return false;
  const name =
    /filename="?([^";]+)"?/u.exec(
      response.headers.get("content-disposition") ?? "",
    )?.[1] ?? "vintilha-export.json";
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return true;
}

export function FullExport() {
  const t = useTranslations("Imports");
  return (
    <Panel title={t("exportTitle")} icon={Download}>
      <p className="text-[13px] leading-5 text-muted-foreground">
        {t("exportNote")}
      </p>
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <ConfirmDialog
          title={t("exportTitle")}
          description={t("exportWarning")}
          confirmLabel={t("exportConfirm")}
          triggerLabel={t("exportAction")}
          triggerSize="sm"
          triggerIcon={<Download aria-hidden="true" />}
          onConfirm={async () =>
            (await download()) || { error: t("exportFailed") }
          }
        />
        <Link
          href="/app/transactions"
          className="inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
        >
          {t("exportPartial")}
        </Link>
      </div>
    </Panel>
  );
}
