"use client";

import Link from "next/link";
import { useTranslations, useFormatter } from "next-intl";
import {
  CopyMinus,
  FileCheck2,
  FileX2,
  SkipForward,
  Upload,
} from "lucide-react";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { MetricCard } from "@/components/financial/metric-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import {
  PageSkeletonClient,
  SkeletonHeader,
  SkeletonLine,
  SkeletonMetric,
  SkeletonEntryList,
} from "@/components/ui/page-skeleton-client";
import { Panel } from "@/components/ui/panel";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { findInstitution } from "@/modules/institutions/catalog";
import { BatchLines } from "./batch-lines";
import {
  ImportDetailQueryError,
  useImportDetailQuery,
} from "./import-detail-query";
import { RejectedRows, RejectedRowsReadOnly } from "./rejected-rows";

const statuses = ["imported", "duplicate", "skipped"] as const;

function ImportDetailSkeleton() {
  return (
    <PageSkeletonClient>
      <SkeletonHeader />
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric />
        <SkeletonMetric />
      </div>
      <SkeletonLine className="mb-3 w-2/3 max-w-xl" />
      <Card className="rounded-xl border border-divider">
        <SkeletonEntryList count={8} />
      </Card>
    </PageSkeletonClient>
  );
}

export function ImportDetailClient({
  id,
  requestedStatus,
  fixed,
}: {
  id: string;
  requestedStatus?: string;
  fixed?: string;
}) {
  const query = useImportDetailQuery(id, requestedStatus, fixed);
  const t = useTranslations("Imports");
  const format = useFormatter();
  if (query.isError) {
    const missing =
      query.error instanceof ImportDetailQueryError &&
      query.error.status === 404;
    if (missing)
      return (
        <>
          <PageHeader
            back={{ href: "/app/imports", label: t("pageTitle") }}
            title={t("batchNotFoundTitle")}
          />
          <Notice tone="warning" role="status">
            {t("batchNotFoundNote")}
          </Notice>
        </>
      );
    return (
      <div className="space-y-3">
        <PageHeader
          back={{ href: "/app/imports", label: t("pageTitle") }}
          title={t("pageTitle")}
        />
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
      </div>
    );
  }
  if (!query.data) return <ImportDetailSkeleton />;

  const { batch } = query.data;
  const isCard = batch.target.type === "card";
  const isOperations = batch.target.type === "operations";
  const target = query.data.target;
  const institution = findInstitution(target?.institutionId ?? null);
  const cycle = batch.cycle;
  const again = `/app/imports/new?target=${isCard ? "card" : isOperations ? "operations" : "account"}&id=${batch.target.id}`;
  const rejected = batch.rejected;
  const linesPanel = (
    <Panel
      title={t("linesTitle")}
      flush
      actions={
        <SegmentedNav
          label={t("linesFilter")}
          scroll={false}
          items={statuses.map((status) => ({
            href: `/app/imports/${batch.id}?status=${status}`,
            label: `${t(`count_${status}`)} (${format.number(batch.counts[status])})`,
            current: status === batch.status,
          }))}
        />
      }
    >
      {batch.lines.length === 0 ? (
        <p className="px-3.5 py-6 text-center text-[13px] text-muted-foreground">
          {t(`linesEmpty_${batch.status}`)}
        </p>
      ) : (
        <>
          <BatchLines
            currency={target?.currency ?? "BRL"}
            lines={batch.lines.map((row) => ({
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
          {batch.lineCount > query.data.lineLimit && (
            <p className="border-t border-divider px-3.5 py-2 text-xs leading-4 text-muted-foreground">
              {t("linesCapped", {
                shown: query.data.lineLimit,
                total: batch.lineCount,
              })}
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
      {batch.fixed > 0 && rejected.length === 0 && (
        <Notice className="mb-3">
          {t("fixOutcome", { imported: batch.fixed, left: 0 })}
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
      ) : batch.counts.imported +
          batch.counts.duplicate +
          batch.counts.skipped >
        0 ? (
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
