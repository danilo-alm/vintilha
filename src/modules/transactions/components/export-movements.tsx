"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import type { Filters } from "../contracts/validation";
import { Modal } from "./modal";

/** Says what the file carries before it is downloaded: values are complete even in private mode. */
export function ExportMovements({
  filters,
  onClose,
}: {
  filters: Filters;
  onClose: () => void;
}) {
  const t = useTranslations("LedgerFlow");
  return (
    <Modal title={t("exportConfirmTitle")} onClose={onClose}>
      <p className="text-[15px] leading-6 text-muted-foreground">
        {t("exportNote")}
      </p>
      <div className="action-row mt-4 flex flex-wrap justify-end gap-2">
        <Button variant="soft" onClick={onClose}>
          {t("exportCancel")}
        </Button>
        <Button asChild>
          <a
            href={`/api/ledger/export?${filtersQuery(filters)}`}
            download
            onClick={onClose}
          >
            {t("exportConfirm")}
          </a>
        </Button>
      </div>
    </Modal>
  );
}
