"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { useOrganization } from "@/lib/entity-selectors";
import { Organization } from "./organization";

/** Categories, tags and rules from the synced entities, with how many records use each label. */
export function OrganizationPageClient({
  initialTab,
  skeleton,
}: {
  initialTab?: "rules";
  skeleton: ReactNode;
}) {
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const query = useOrganization();
  if (query.error)
    return (
      <>
        <PageHeader
          title={x("organizationTitle")}
          description={x("organizationIntro")}
        />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={query.retry}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  return <Organization {...query.data} initialTab={initialTab} />;
}
