"use client";

import { useTranslations } from "next-intl";
import { Archive, MoreHorizontal } from "lucide-react";
import { CardsIcon } from "@/components/icons";
import { CollectionCard } from "@/components/ui/collection-card";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { ShareBar } from "@/components/financial/share-bar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Card } from "@/components/ui/card";
import { HelpPopover } from "@/components/ui/help-popover";
import { Dropdown, MenuLink } from "@/components/ui/dropdown";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { PeriodBar } from "@/components/ui/period-bar";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { CardForm } from "@/modules/cards/components/card-form";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { findInstitution } from "@/modules/institutions/catalog";
import { cn } from "@/lib/utils";
import { useDayMonth } from "@/lib/use-day-month";
import { LimitBar } from "./limit-bar";
import { Notice } from "@/components/ui/notice";
import { useCardsCollection } from "@/lib/entity-selectors";
import { CardsPageSkeleton } from "./cards-page-skeleton";

const hasAmount = (value: string) => /[1-9]/.test(value);

export function CardsPageClient({
  month,
  archived,
}: {
  month: string;
  archived: boolean;
}) {
  const query = useCardsCollection(month);
  const extras = useTranslations("CardsExtras");
  const t = useTranslations("Cards");
  const day = useDayMonth();
  if (query.error) {
    return (
      <div className="space-y-3">
        <PageHeader title={t("title")} description={t("intro")} />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => query.retry()}
          >
            {t("retry")}
          </button>
        </Notice>
      </div>
    );
  }
  if (!query.data) return <CardsPageSkeleton />;
  const { accounts, due, views, viewShares, obligationTotal } = query.data;
  const overview = query.data.overview.filter(
    (item) => item.card.archived === archived,
  );
  const bases = [
    ["consumption", views?.consumption],
    ["commitments", views?.commitments],
    ["cash", views?.cash],
  ] as const;
  const owes = hasAmount(due.toPay);
  const newCard = (
    <FormDialog title={t("new")} triggerLabel={t("new")} size="lg">
      <CardForm accounts={accounts} />
    </FormDialog>
  );
  return (
    <>
      {archived ? (
        <PageHeader
          title={extras("archivedTitle")}
          back={{ href: `/app/cards?month=${month}`, label: t("title") }}
        />
      ) : (
        <PageHeader
          title={t("title")}
          description={t("intro")}
          actions={
            <>
              {overview.length > 0 && newCard}
              <Dropdown
                label={extras("moreActions")}
                trigger={
                  <MoreHorizontal aria-hidden="true" className="size-4" />
                }
              >
                {() => (
                  <MenuLink
                    href={`/app/cards?month=${month}&archived=true`}
                    icon={<Archive className="size-4" />}
                  >
                    {extras("archivedTitle")}
                  </MenuLink>
                )}
              </Dropdown>
            </>
          }
        />
      )}
      {!archived && overview.length > 0 && (
        <Anchor className="mb-3">
          <AnchorFigure
            label={t(owes ? "toPayTotal" : "openTotal")}
            value={<MoneyValue value={owes ? due.toPay : due.open} />}
            aside={
              owes &&
              due.nextDue && (
                <span className={due.overdue ? "text-danger" : undefined}>
                  {t(due.overdue ? "overdueSince" : "dueFrom", {
                    date: day(due.nextDue),
                  })}
                </span>
              )
            }
          >
            {owes && (
              <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
                {t("openTotal")}:{" "}
                <MoneyValue
                  value={due.open}
                  className="font-medium text-foreground"
                />
              </p>
            )}
          </AnchorFigure>
        </Anchor>
      )}
      {overview.length === 0 ? (
        archived ? (
          <EmptyState
            icon={Archive}
            title={t("emptyArchived")}
            description={t("emptyArchivedNote")}
          />
        ) : (
          <EmptyState
            icon={CardsIcon}
            title={t("empty")}
            description={t("emptyNote")}
            action={newCard}
          />
        )
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {overview.map(({ card, open, limit, toPay, overdue, nextDue }) => {
            const institution = findInstitution(card.institutionId);
            const owesCard = hasAmount(toPay);
            return (
              <li key={card.id} className="min-w-0">
                <CollectionCard
                  id={`card-${card.id}`}
                  href={`/app/cards/${card.id}`}
                  title={card.nickname}
                  accent={institution?.accent}
                  secondaryAccent={institution?.secondaryAccent}
                  logo={institution?.logo}
                  icon={CardsIcon}
                  badges={
                    card.brand ? (
                      <Badge tone="neutral">
                        {extras(`brand_${card.brand}`)}
                      </Badge>
                    ) : undefined
                  }
                  subtitle={[
                    institution?.name,
                    card.last4 ? `•••• ${card.last4}` : card.product,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  primary={
                    <>
                      <StatGrid
                        className={cn(
                          "[&_dd]:[overflow-wrap:anywhere]",
                          // Side by side while both amounts fit; an amount never breaks or overlaps.
                          owesCard &&
                            "flex flex-wrap [&>*]:min-w-fit [&>*]:grow [&>*]:basis-[40%]",
                        )}
                      >
                        {owesCard && (
                          <Stat label={t("pendingInvoices")} emphasis>
                            <MoneyValue value={toPay} />
                            {nextDue && (
                              <span
                                className={cn(
                                  "block text-xs leading-4 font-normal",
                                  overdue
                                    ? "text-danger"
                                    : "text-muted-foreground",
                                )}
                              >
                                {t(overdue ? "overdueSince" : "dueOn", {
                                  date: day(nextDue),
                                })}
                              </span>
                            )}
                          </Stat>
                        )}
                        <Stat label={t("openInvoice")} emphasis>
                          <MoneyValue value={open?.total ?? null} />
                          {open && (
                            <span className="block text-xs leading-4 font-normal text-muted-foreground">
                              {t("closesOn", { date: day(open.closing) })}
                            </span>
                          )}
                        </Stat>
                      </StatGrid>
                      {limit && <LimitBar limit={limit} className="mt-3" />}
                    </>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
      {/* Before the first card there is no month to add up, only zeros. */}
      {query.data.overview.length > 0 && (
        <Section title={t("basesTitle")} description={t("basesNote")}>
          <Card>
            <PeriodBar
              period={
                <MonthSwitcher
                  month={month}
                  basePath="/app/cards"
                  searchParams={archived ? { archived: "true" } : {}}
                />
              }
            />
            <dl className="space-y-3 p-4">
              {bases.map(([key, base]) => (
                <div key={key} className="flex flex-wrap items-center gap-x-3">
                  <dt className="flex items-center gap-1 text-[13px] leading-5 font-medium">
                    {t(`base_${key}`)}
                    <HelpPopover label={t(`base_${key}`)}>
                      {t(`base_${key}_note`)}
                    </HelpPopover>
                  </dt>
                  <dd className="ms-auto text-end text-base leading-6 font-semibold">
                    <MoneyValue value={base?.total ?? null} tone="auto" />
                  </dd>
                  <ShareBar
                    className="mt-1"
                    parts={[{ key, share: viewShares[key], fill: "2" }]}
                  />
                  {key === "consumption" && views?.consumption.incomplete ? (
                    <dd className="mt-1 w-full text-xs leading-4 text-muted-foreground">
                      {t("incomplete")}
                    </dd>
                  ) : key === "commitments" && obligationTotal !== null ? (
                    <dd className="mt-1 w-full text-xs leading-4 text-muted-foreground">
                      {extras("commitmentsIncluding")}{" "}
                      <MoneyValue value={obligationTotal} tone="auto" />
                    </dd>
                  ) : null}
                </div>
              ))}
            </dl>
          </Card>
        </Section>
      )}
    </>
  );
}
