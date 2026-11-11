"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { FileSpreadsheet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { usePrivatePageQuery } from "@/lib/private-page-query";
import { ReportDocumentView } from "@/modules/reports/components/report-document";
import { PdfDownload } from "@/modules/reports/components/pdf-download";
import type { ReportVersion } from "@/modules/reports/application/reports";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Money } from "@/modules/transactions/domain/ledger";
import type { ReactNode } from "react";

type DetailResponse = {
  version: Pick<
    ReportVersion,
    "id" | "type" | "number" | "origin" | "document"
  >;
  totalRows: Record<string, number>;
  closing?: {
    status: "closed" | "reopened";
    changedSince: boolean;
    currentResult: string;
    totals: { result: string };
  };
};

export function ReportDetailClient({
  id,
  fileLocale,
  skeleton,
}: {
  id: string;
  fileLocale?: "en" | "pt-BR";
  skeleton: ReactNode;
}) {
  const t = useTranslations("ReportsUI");
  const r = useTranslations("Reports");
  const query = usePrivatePageQuery<DetailResponse>(
    ["private", "reports", id],
    `/api/reports/versions/${encodeURIComponent(id)}/page`,
  );
  if (query.isError)
    return (
      <>
        <PageHeader title={t("tab_versions")} />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => void query.refetch()}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const { version, closing, totalRows } = query.data;
  return (
    <>
      <PageHeader
        back={{ href: "/app/reports?tab=versions", label: t("tab_versions") }}
        title={r(`type_${version.type}`)}
        meta={
          <>
            <Badge tone="neutral">
              {r("versionNumber", { number: version.number })}
            </Badge>
            <Badge tone={version.origin === "manual" ? "neutral" : "info"}>
              {t(`origin_${version.origin}`)}
            </Badge>
          </>
        }
        actions={
          <>
            <PdfDownload versionId={version.id} fileLocale={fileLocale} />
            <Button asChild variant="outline">
              <a href={`/api/reports/versions/${version.id}/csv`} download>
                <FileSpreadsheet aria-hidden="true" />
                {t("downloadCsv")}
              </a>
            </Button>
          </>
        }
      />
      {closing?.status === "closed" && closing.changedSince && (
        <Notice tone="warning" title={t("changedTitle")} className="mb-3">
          {t("changedNote")}{" "}
          <span className="whitespace-nowrap">
            {t("changedDifference")}{" "}
            <MoneyValue
              value={new Money(closing.currentResult)
                .minus(closing.totals.result)
                .toFixed(2)}
            />
          </span>{" "}
          <Link
            href="/app/reports?tab=closing"
            className="font-medium underline"
          >
            {t("tab_closing")}
          </Link>
        </Notice>
      )}
      <ReportDocumentView document={version.document} totalRows={totalRows} />
    </>
  );
}
