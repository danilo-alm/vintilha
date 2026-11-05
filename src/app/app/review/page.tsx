import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { CheckCheck, SearchX } from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import {
  reviewTypes,
  type ReviewItem,
  type ReviewType,
} from "@/modules/review/application/review";
import {
  BalanceDifferenceCard,
  DuplicateCard,
  ImportCard,
  RecurrenceCard,
  TransferCard,
  UncategorizedCard,
} from "@/modules/review/components/review-cards";

/** What can change a total or hide a real mistake comes before what only tidies up. */
const order: readonly ReviewType[] = [
  "balance-difference",
  "possible-duplicate",
  "transfer-match",
  "import-incomplete",
  "uncategorized",
  "recurrence-suggestion",
];
const previewSize = 6;
const fullSize = 60;

export default async function ReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string }>;
}) {
  const { review, accounts, ledger, reconciliations, cookie } =
    await privatePage();
  const t = await getTranslations("Review");
  const requested = (await searchParams).type;
  const type = reviewTypes.find((item) => item === requested);
  const [items, accountList, reconciliationList] = await Promise.all([
    review.items(cookie),
    accounts.list(cookie),
    reconciliations.list(cookie),
  ]);
  const accountMap = new Map(accountList.map((item) => [item.id, item]));
  const openReconciliations = new Map(
    reconciliationList
      .filter((item) => item.status === "open")
      .map((item) => [item.accountId, item.id]),
  );
  // The queue carries a brief of each entry; its origin only matters for duplicates.
  const origins = new Map(
    items.some((item) => item.type === "possible-duplicate")
      ? (await ledger.query(cookie, {})).entries.map(
          (entry) => [entry.id, entry.origin.type] as const,
        )
      : [],
  );
  const of = (kind: ReviewType) => items.filter((item) => item.type === kind);
  const groups = order.filter(
    (kind) => (!type || kind === type) && of(kind).length > 0,
  );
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
        return <RecurrenceCard key={item.key} item={item} />;
    }
  };
  const size = type ? fullSize : previewSize;
  return (
    <>
      <PageHeader title={t("title")} description={t("description")} />
      {items.length === 0 ? (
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
          <SegmentedNav
            className="mb-1"
            label={t("filterLabel")}
            scroll={false}
            items={[
              {
                href: "/app/review",
                label: t("filterAll", { count: items.length }),
                current: !type,
              },
              ...order
                .filter((kind) => of(kind).length > 0 || kind === type)
                .map((kind) => ({
                  href: `/app/review?type=${kind}`,
                  label: t(`filter_${kind}`, { count: of(kind).length }),
                  current: kind === type,
                })),
            ]}
          />
          {groups.length === 0 ? (
            <EmptyState
              className="mt-4"
              icon={SearchX}
              tone="neutral"
              title={t("emptyFiltered")}
              action={
                <Button asChild variant="soft">
                  <Link href="/app/review">{t("showAll")}</Link>
                </Button>
              }
            />
          ) : (
            groups.map((kind) => {
              const list = of(kind);
              return (
                <Section
                  key={kind}
                  className="mt-5"
                  title={t(`group_${kind}`, { count: list.length })}
                  description={t(`note_${kind}`)}
                  actions={
                    !type && list.length > size ? (
                      <Button asChild variant="ghost" size="sm">
                        <Link href={`/app/review?type=${kind}`} scroll={false}>
                          {t("showAllOfType", { count: list.length })}
                        </Link>
                      </Button>
                    ) : undefined
                  }
                >
                  <ul className="grid gap-3 md:grid-cols-2">
                    {list.slice(0, size).map(card)}
                  </ul>
                  {type && list.length > size && (
                    <p className="mt-3 text-xs leading-4 text-muted-foreground">
                      {t("showingSome", {
                        shown: size,
                        total: list.length,
                      })}
                    </p>
                  )}
                </Section>
              );
            })
          )}
        </>
      )}
    </>
  );
}
