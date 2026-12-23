"use client";

import Link from "next/link";
import { FileUp, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/ui/page-header";
import {
  PageSkeleton,
  SkeletonButton,
  SkeletonCollectionGrid,
  SkeletonHeader,
  SkeletonLine,
} from "@/components/ui/page-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import type { ImportBatch } from "@/modules/transactions/domain/ledger";
import { findInstitution } from "@/modules/institutions/catalog";
import { BatchCard } from "./batch-card";
import { FullExport } from "./full-export";

type ImportList = Pick<
  ImportBatch,
  "id" | "target" | "format" | "fileName" | "recordedAt" | "counts"
>[];
type Destination = {
  id: string;
  nickname: string;
  institutionId: string | null;
};

export type ImportsPageClientProps = {
  batches: ImportList | undefined;
  accounts: Destination[] | undefined;
  cards: Destination[] | undefined;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
};

/** The same frame is used for the route fallback and the first browser query. */
export function ImportsPageSkeleton() {
  return (
    <PageSkeleton>
      <SkeletonHeader
        title="w-40"
        actions={<SkeletonButton className="w-32" />}
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <SkeletonCollectionGrid className="grid gap-3 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" />
        <Card className="p-4">
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-8 shrink-0 rounded-lg" />
            <SkeletonLine className="w-36" />
          </div>
          <div className="mt-3 space-y-1">
            <SkeletonLine className="w-full" />
            <SkeletonLine className="w-full" />
            <SkeletonLine className="w-2/3" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
            <SkeletonButton size="sm" className="w-28" />
            <SkeletonLine size="xs" className="w-24" />
          </div>
        </Card>
      </div>
    </PageSkeleton>
  );
}

export function ImportsPageClient({
  batches,
  accounts,
  cards,
  loading,
  error,
  onRetry,
}: ImportsPageClientProps) {
  const t = useTranslations("Imports");
  const retry = useTranslations("PersistentAccounts");

  if (error)
    return (
      <div className="space-y-3">
        <PageHeader title={t("pageTitle")} description={t("pageDescription")} />
        <Notice tone="danger" role="alert">
          {retry("retryNote")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={onRetry}
          >
            {retry("retry")}
          </button>
        </Notice>
      </div>
    );

  if (loading || !batches || !accounts || !cards)
    return <ImportsPageSkeleton />;

  const destinationOf = (target: { type: string; id: string | null }) => {
    const list = target.type === "card" ? cards : accounts;
    const found = list.find((item) => item.id === target.id);
    const institution = findInstitution(found?.institutionId ?? null);
    return {
      label: found?.nickname ?? t("unknownDestination"),
      logo: institution?.logo,
      accent: institution?.accent,
      secondaryAccent: institution?.secondaryAccent,
    };
  };
  const start = (
    <Button asChild>
      <Link href="/app/imports/new">
        <Upload aria-hidden="true" />
        {t("newImport")}
      </Link>
    </Button>
  );

  return (
    <>
      <PageHeader
        title={t("pageTitle")}
        description={t("pageDescription")}
        actions={batches.length > 0 ? start : undefined}
      />
      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <section aria-label={t("listTitle")} className="min-w-0">
          {batches.length === 0 ? (
            <EmptyState
              icon={FileUp}
              title={t("emptyTitle")}
              description={t("emptyNote")}
              action={start}
            />
          ) : (
            <ul
              className={cn(
                "grid gap-3",
                batches.length > 1 &&
                  "md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2",
              )}
            >
              {batches.map((batch) => (
                <BatchCard
                  key={batch.id}
                  id={batch.id}
                  fileName={batch.fileName}
                  format={batch.format}
                  recordedAt={batch.recordedAt}
                  counts={batch.counts}
                  destination={destinationOf(batch.target)}
                />
              ))}
            </ul>
          )}
        </section>
        <FullExport />
      </div>
    </>
  );
}
