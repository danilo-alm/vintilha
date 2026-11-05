import Link from "next/link";
import { notFound } from "next/navigation";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  CopyMinus,
  FileCheck2,
  FileX2,
  SkipForward,
  Upload,
} from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { MetricCard } from "@/components/financial/metric-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { isApplicationFailure } from "@/modules/access/application/access";
import { amountFromRaw } from "@/modules/imports/components/csv-mapping";
import { BatchLines } from "@/modules/imports/components/batch-lines";
import {
  RejectedRows,
  RejectedRowsReadOnly,
  type RejectedRow,
} from "@/modules/imports/components/rejected-rows";
import { findInstitution } from "@/modules/institutions/catalog";

const lineLimit = 500;
const statuses = ["imported", "duplicate", "skipped"] as const;

export default async function ImportBatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ status?: string; fixed?: string }>;
}) {
  const { id } = await params;
  const { imports, accounts, cards, cookie } = await privatePage();
  const batch = await imports.get(cookie, id).catch((error: unknown) => {
    if (isApplicationFailure(error) && error.code === "notFound") notFound();
    throw error;
  });
  const t = await getTranslations("Imports");
  const format = await getFormatter();
  const isCard = batch.target.type === "card";
  const isOperations = batch.target.type === "operations";
  const target = isCard
    ? (await cards.list(cookie)).find((item) => item.id === batch.target.id)
    : (await accounts.list(cookie)).find((item) => item.id === batch.target.id);
  const currency = target?.currency ?? "BRL";
  const institution = findInstitution(target?.institutionId ?? null);
  const cycle =
    typeof batch.options.cycle === "string" ? batch.options.cycle : null;

  const query = await searchParams;
  const requested = query.status;
  const fixed = /^\d+$/u.test(query.fixed ?? "") ? Number(query.fixed) : 0;
  const firstWithLines =
    statuses.find((status) => batch.counts[status] > 0) ?? "imported";
  const status = statuses.find((item) => item === requested) ?? firstWithLines;
  const lines = batch.rows.filter((row) => row.status === status);
  const rejected: RejectedRow[] = batch.rows
    .filter((row) => row.status === "rejected")
    .map((row) => ({
      line: row.line,
      raw: row.raw,
      reason: row.reason,
      date: row.date ?? "",
      amount:
        row.amount ??
        (isOperations
          ? ""
          : amountFromRaw(row.raw, batch.format, batch.options)),
      description: row.description,
    }));
  const again = `/app/imports/new?target=${isCard ? "card" : isOperations ? "operations" : "account"}&id=${batch.target.id}`;

  const linesPanel = (
    <Panel
      title={t("linesTitle")}
      flush
      actions={
        <SegmentedNav
          label={t("linesFilter")}
          scroll={false}
          items={statuses.map((item) => ({
            href: `/app/imports/${batch.id}?status=${item}`,
            label: `${t(`count_${item}`)} (${format.number(batch.counts[item])})`,
            current: item === status,
          }))}
        />
      }
    >
      {lines.length === 0 ? (
        <p className="px-3.5 py-6 text-center text-[13px] text-muted-foreground">
          {t(`linesEmpty_${status}`)}
        </p>
      ) : (
        <>
          <BatchLines
            currency={currency}
            lines={lines.slice(0, lineLimit).map((row) => ({
              line: row.line,
              date: row.date,
              amount: row.amount,
              description: row.description,
              payee: row.payee,
              href:
                row.status !== "imported" || !row.recordId || isOperations
                  ? null
                  : isCard
                    ? `/app/cards/${batch.target.id}`
                    : `/app/transactions/${row.recordId}`,
            }))}
          />
          {lines.length > lineLimit && (
            <p className="border-t border-divider px-3.5 py-2 text-xs leading-4 text-muted-foreground">
              {t("linesCapped", { shown: lineLimit, total: lines.length })}
            </p>
          )}
        </>
      )}
    </Panel>
  );

  return (
    <>
      <PageHeader
        title={batch.fileName}
        back={{ href: "/app/imports", label: t("pageTitle") }}
        meta={
          <>
            <InstitutionMark
              size="xs"
              logo={institution?.logo}
              accent={institution?.accent}
              secondaryAccent={institution?.secondaryAccent}
            />
            <span className="text-[13px] leading-5 font-medium [overflow-wrap:anywhere]">
              {target?.nickname ?? t("unknownDestination")}
            </span>
            {cycle && (
              <Badge>
                {t("invoiceBadge", {
                  month: format.dateTime(new Date(`${cycle}-15T12:00:00Z`), {
                    month: "short",
                    year: "numeric",
                    timeZone: "UTC",
                  }),
                })}
              </Badge>
            )}
            <Badge>{batch.format.toUpperCase()}</Badge>
            <span className="text-xs leading-4 text-muted-foreground">
              {format.dateTime(new Date(batch.recordedAt), {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone: "America/Sao_Paulo",
              })}
            </span>
          </>
        }
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href={again}>
              <Upload aria-hidden="true" />
              {t("importAnother")}
            </Link>
          </Button>
        }
      />
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <MetricCard
          label={t("count_imported")}
          value={format.number(batch.counts.imported)}
          icon={FileCheck2}
          tone="success"
        />
        <MetricCard
          label={t("count_duplicate")}
          value={format.number(batch.counts.duplicate)}
          icon={CopyMinus}
        />
        <MetricCard
          label={t("count_skipped")}
          value={format.number(batch.counts.skipped)}
          icon={SkipForward}
        />
        <MetricCard
          label={t("count_rejected")}
          value={format.number(batch.counts.rejected)}
          icon={FileX2}
          tone={batch.counts.rejected > 0 ? "danger" : "neutral"}
        />
      </div>
      <p className="mb-3 text-xs leading-4 text-muted-foreground">
        {t("repeatNote")}
      </p>
      {fixed > 0 && rejected.length === 0 && (
        <Notice className="mb-3">
          {t("fixOutcome", { imported: fixed, left: 0 })}
        </Notice>
      )}
      {rejected.length > 0 ? (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Panel
            title={t("rejectedTitle")}
            description={
              isCard
                ? t("rejectedCardNote")
                : isOperations
                  ? t("rejectedOperationsNote")
                  : t("rejectedAccountNote")
            }
            icon={FileX2}
            tone="danger"
            flush
          >
            {isCard || isOperations ? (
              <RejectedRowsReadOnly rows={rejected} />
            ) : (
              <RejectedRows batchId={batch.id} rows={rejected} />
            )}
          </Panel>
          {linesPanel}
        </div>
      ) : batch.rows.length > 0 ? (
        linesPanel
      ) : (
        <EmptyState
          icon={FileCheck2}
          tone="neutral"
          title={t("batchEmptyTitle")}
          description={t("batchEmptyNote")}
        />
      )}
      {isCard && rejected.length > 0 && (
        <Notice className="mt-3" role="note">
          {t("rejectedCardAction")}
        </Notice>
      )}
    </>
  );
}
