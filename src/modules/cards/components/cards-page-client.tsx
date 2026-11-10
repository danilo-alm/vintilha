"use client";

import { useFormatter, useTranslations } from "next-intl";
import {
  Archive,
  Banknote,
  CalendarCheck,
  CreditCard,
  ShoppingBag,
} from "lucide-react";
import { CollectionCard } from "@/components/ui/collection-card";
import { MetricCard } from "@/components/financial/metric-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Meter } from "@/components/ui/meter";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { Stat, StatGrid } from "@/components/ui/stat";
import { CardForm } from "@/modules/cards/components/card-form";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { findInstitution } from "@/modules/institutions/catalog";
import { Money } from "@/modules/transactions/domain/ledger";
import { Field } from "@/components/ui/field";
import { MonthField } from "@/components/ui/date-field";
import { Notice } from "@/components/ui/notice";
import { useCardsCollectionQuery } from "@/lib/private-query";
import { CardsPageSkeleton } from "./cards-page-skeleton";

export function CardsPageClient({
  month,
  archived,
}: {
  month: string;
  archived: boolean;
}) {
  const query = useCardsCollectionQuery(month);
  const extras = useTranslations("CardsExtras");
  const t = useTranslations("Cards");
  const format = useFormatter();
  if (query.isError) {
    return (
      <div className="space-y-3">
        <PageHeader title={t("title")} description={t("intro")} />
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
  if (!query.data) return <CardsPageSkeleton />;
  const { accounts, views, obligationTotal } = query.data;
  const overview = query.data.overview.filter(
    (item) => item.card.archived === archived,
  );
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const bases = [
    ["consumption", views?.consumption, ShoppingBag, "rose"],
    ["commitments", views?.commitments, CalendarCheck, "amber"],
    ["cash", views?.cash, Banknote, "teal"],
  ] as const;
  const newCard = (
    <FormDialog title={t("new")} triggerLabel={t("new")} size="lg">
      <CardForm accounts={accounts} />
    </FormDialog>
  );
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("intro")}
        actions={overview.length > 0 || archived ? newCard : undefined}
      />
      <SegmentedNav
        className="mb-3"
        label={t("statusFilter")}
        items={[
          {
            href: `/app/cards?month=${month}`,
            label: t("active"),
            current: !archived,
          },
          {
            href: `/app/cards?month=${month}&archived=true`,
            label: t("archived"),
            current: archived,
          },
        ]}
      />
      {overview.length === 0 ? (
        archived ? (
          <EmptyState
            icon={Archive}
            tone="neutral"
            title={t("emptyArchived")}
            description={t("emptyArchivedNote")}
          />
        ) : (
          <EmptyState
            icon={CreditCard}
            title={t("empty")}
            description={t("emptyNote")}
            action={newCard}
          />
        )
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {overview.map(({ card, open, pending, limit, nextDue }) => {
            const institution = findInstitution(card.institutionId);
            const used = limit
              ? (Number(limit.used) / Number(limit.limit)) * 100
              : 0;
            return (
              <li key={card.id} className="min-w-0">
                <CollectionCard
                  id={`card-${card.id}`}
                  href={`/app/cards/${card.id}`}
                  title={card.nickname}
                  accent={institution?.accent}
                  secondaryAccent={institution?.secondaryAccent}
                  logo={institution?.logo}
                  badges={
                    card.brand ? (
                      <Badge tone="neutral">
                        {extras(`brand_${card.brand}`)}
                      </Badge>
                    ) : undefined
                  }
                  subtitle={
                    <>
                      {institution?.name ?? t("noInstitution")}
                      {card.last4 ? ` · •••• ${card.last4}` : ""}
                      {card.product ? ` · ${card.product}` : ""}
                    </>
                  }
                  primary={
                    <>
                      <StatGrid className="grid-cols-2 [&_dd]:[overflow-wrap:anywhere]">
                        <Stat
                          label={t("openInvoice")}
                          emphasis
                          hint={
                            open
                              ? t("closesOn", { date: day(open.closing) })
                              : undefined
                          }
                        >
                          <MoneyValue
                            className="whitespace-normal!"
                            value={open?.total ?? null}
                          />
                        </Stat>
                        <Stat
                          label={t("pendingInvoices")}
                          emphasis
                          hint={
                            nextDue
                              ? t("dueOn", { date: day(nextDue) })
                              : undefined
                          }
                        >
                          <MoneyValue
                            className="whitespace-normal!"
                            value={pending
                              .reduce(
                                (sum, i) => sum.plus(i.outstanding),
                                new Money(0),
                              )
                              .toFixed(2)}
                            tone="auto"
                          />
                        </Stat>
                      </StatGrid>
                      {limit && (
                        <div className="mt-3">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-muted-foreground">
                            <span>{t("limitEstimate")}</span>
                            <span>
                              <span className="font-medium text-foreground">
                                <MoneyValue
                                  className="whitespace-normal!"
                                  value={limit.available}
                                />
                              </span>{" "}
                              /{" "}
                              <MoneyValue
                                className="whitespace-normal!"
                                value={limit.limit}
                              />
                            </span>
                          </div>
                          <Meter
                            className="mt-1"
                            value={used}
                            label={t("limitUsed")}
                            tone={
                              used >= 90
                                ? "danger"
                                : used >= 70
                                  ? "warning"
                                  : "primary"
                            }
                          />
                        </div>
                      )}
                    </>
                  }
                  footer={t("cycleDays", {
                    closing: card.closingDay,
                    due: card.dueDay,
                  })}
                />
              </li>
            );
          })}
        </ul>
      )}
      <Section
        title={t("basesTitle")}
        description={t("basesNote")}
        actions={
          <form method="get" className="flex w-full items-end gap-2 sm:w-auto">
            {archived && <input type="hidden" name="archived" value="true" />}
            <Field
              id="bases-month"
              label={t("month")}
              className="min-w-0 flex-1 sm:flex-none"
            >
              <MonthField name="month" defaultValue={month} />
            </Field>
            <Button type="submit" variant="outline">
              {t("apply")}
            </Button>
          </form>
        }
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {bases.map(([key, base, icon, tone]) => (
            <MetricCard
              key={key}
              label={t(`base_${key}`)}
              value={
                <MoneyValue
                  className="whitespace-normal!"
                  value={base?.total ?? null}
                  tone="auto"
                />
              }
              icon={icon}
              tone={tone}
              description={`${t(`base_${key}_note`)} · ${t("records", { count: base?.count ?? 0 })}`}
              detail={
                key === "consumption" && views?.consumption.incomplete ? (
                  t("incomplete")
                ) : key === "commitments" && obligationTotal !== null ? (
                  <>
                    {extras("commitmentsIncluding")}{" "}
                    <MoneyValue value={obligationTotal} tone="auto" />
                  </>
                ) : undefined
              }
            />
          ))}
        </div>
      </Section>
    </>
  );
}
