"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { CheckCheck, SearchX } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { cn } from "@/lib/utils";
import { FilterNav } from "@/components/ui/filter-nav";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { MotionList } from "@/components/ui/motion-list";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { useReviewPage } from "@/lib/entity-selectors";
import type { ReviewItem } from "@/modules/review/application/review";
import {
  BalanceDifferenceCard,
  DuplicateCard,
  ImportCard,
  RecurrenceCard,
  TransferCard,
  UncategorizedCard,
} from "./review-cards";

/** The review queue computed from the synced entities. */
export function ReviewPageClient({
  requestedType,
  skeleton,
}: {
  requestedType: string | null;
  skeleton: ReactNode;
}) {
  const t = useTranslations("Review");
  const query = useReviewPage(requestedType);
  if (query.error)
    return (
      <>
        <PageHeader title={t("title")} description={t("description")} />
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
  const {
    total,
    type,
    size,
    filters,
    groups,
    accounts: accountMap,
    openReconciliations,
    origins,
  } = query.data;
  const card = (item: ReviewItem) => {
    switch (item.type) {
      case "uncategorized":
        return (
          <UncategorizedCard key={item.key} item={item} accounts={accountMap} />
        );
      case "transfer-match":
        return (
          <TransferCard key={item.key} item={item} accounts={accountMap} />
        );
      case "possible-duplicate":
        return (
          <DuplicateCard
            key={item.key}
            item={item}
            accounts={accountMap}
            origins={origins}
          />
        );
      case "balance-difference":
        return (
          <BalanceDifferenceCard
            key={item.key}
            item={item}
            accounts={accountMap}
            openReconciliations={openReconciliations}
          />
        );
      case "import-incomplete":
        return <ImportCard key={item.key} item={item} />;
      case "recurrence-suggestion":
        return (
          <RecurrenceCard key={item.key} item={item} accounts={accountMap} />
        );
    }
  };
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      {total === 0 ? (
        <EmptyState
          icon={CheckCheck}
          tone="success"
          title={t("emptyTitle")}
          description={t("emptyNote")}
          action={
            <Button asChild variant="soft">
              <Link href="/app">{t("emptyAction")}</Link>
            </Button>
          }
        />
      ) : (
        <>
          <FilterNav
            className="mb-1"
            label={t("filterLabel")}
            items={[
              {
                href: "/app/review",
                label: t("filterAll", { count: total }),
                current: !type,
              },
              ...filters.map(({ kind, count }) => ({
                href: `/app/review?type=${kind}`,
                label: t(`filter_${kind}`, { count }),
                current: kind === type,
              })),
            ]}
          />
          {groups.length === 0 ? (
            <EmptyState
              className="mt-4"
              icon={SearchX}
              title={t("emptyFiltered")}
              action={
                <Button asChild variant="soft">
                  <Link href="/app/review">{t("showAll")}</Link>
                </Button>
              }
            />
          ) : (
            <div>
              <SwitchMotion
                value={type ?? ""}
                order={["", ...filters.map(({ kind }) => kind)]}
              />
              {groups.map(({ kind, total: count, items: list }) => {
                return (
                  <Section
                    key={kind}
                    className="mt-5"
                    title={t(`group_${kind}`, { count })}
                    description={t(`note_${kind}`)}
                    actions={
                      !type && count > size ? (
                        <Button asChild variant="ghost" size="sm">
                          <Link
                            href={`/app/review?type=${kind}`}
                            scroll={false}
                          >
                            {t("showAllOfType", { count })}
                          </Link>
                        </Button>
                      ) : undefined
                    }
                  >
                    <MotionList
                      of={type ?? ""}
                      className={cn(
                        "grid gap-3",
                        list.length > 1 && "lg:grid-cols-2",
                      )}
                    >
                      {list.map(card)}
                    </MotionList>
                    {type && count > size && (
                      <p className="mt-3 text-xs leading-4 text-muted-foreground">
                        {t("showingSome", {
                          shown: size,
                          total: count,
                        })}
                      </p>
                    )}
                  </Section>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
