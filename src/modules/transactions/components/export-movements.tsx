"use client";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";
import type { Filters } from "../contracts/validation";

export function ExportMovements({ filters }: { filters: Filters }) {
  const t = useTranslations("LedgerFlow");
  const ready = useHydrated();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <div className="relative">
      <Button
        ref={trigger}
        variant="ghost"
        size="sm"
        disabled={!ready}
        aria-expanded={open}
        aria-controls="export-confirmation"
        onClick={() => {
          setOpen(true);
          requestAnimationFrame(() => heading.current?.focus());
        }}
      >
        <Download aria-hidden="true" />
        {t("exportCsv")}
      </Button>
      {open && (
        <section
          id="export-confirmation"
          aria-labelledby="export-heading"
          className="absolute end-0 z-20 mt-1.5 w-[min(26rem,calc(100vw-2rem))] space-y-2.5 rounded-lg border border-divider bg-card p-3.5 shadow-lg shadow-black/10"
        >
          <h2
            id="export-heading"
            ref={heading}
            tabIndex={-1}
            className="text-sm font-semibold"
          >
            {t("exportConfirmTitle")}
          </h2>
          <p className="text-xs leading-4 text-muted-foreground">
            {t("exportNote")}
          </p>
          <div className="action-row flex flex-wrap gap-2">
            <Button asChild size="sm">
              <a href={`/api/ledger/export?${filtersQuery(filters)}`} download>
                {t("exportConfirm")}
              </a>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              {t("exportCancel")}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
