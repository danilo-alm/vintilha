import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { FileSpreadsheet } from "lucide-react";
import { PdfDownload } from "@/modules/reports/components/pdf-download";
import { privatePage } from "@/entrypoints/application";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { isApplicationFailure } from "@/modules/access/application/access";
import { ReportDocumentView } from "@/modules/reports/components/report-document";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Money } from "@/modules/transactions/domain/ledger";

export default async function ReportVersionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pdfLocale?: string | string[] }>;
}) {
  const { reports, cookie } = await privatePage();
  const [{ id }, { pdfLocale }] = await Promise.all([params, searchParams]);
  const fileLocale =
    pdfLocale === "en" || pdfLocale === "pt-BR" ? pdfLocale : undefined;
  const t = await getTranslations("ReportsUI");
  const r = await getTranslations("Reports");
  let version;
  try {
    version = await reports.version(cookie, id);
  } catch (error) {
    if (isApplicationFailure(error) && error.code === "notFound") notFound();
    throw error;
  }
  // A closing's report stays as it was; what changed afterwards appears beside it.
  const closing =
    version.origin === "closing"
      ? (await reports.closings(cookie)).find(
          (item) => item.reportVersionId === version.id,
        )
      : undefined;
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
      <ReportDocumentView document={version.document} />
    </>
  );
}
