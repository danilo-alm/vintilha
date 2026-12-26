"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Archive, ChevronRight, MoreHorizontal } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { everydayName } from "@/components/financial/institution-choices";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Timeline } from "@/components/financial/timeline";
import { CardsIcon } from "@/components/icons";
import { Card } from "@/components/ui/card";
import { Dropdown, MenuLink } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { LoadFailure } from "@/components/ui/load-failure";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { todayInBrazil } from "@/lib/brazil-date";
import { useCardsCollection } from "@/lib/entity-selectors";
import { useDayMonth, useMonthName } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { CardsCollectionItem, DueInvoice } from "../read-models/cards";
import { CardForm } from "./card-form";
import { useCardPlace } from "./card-place";
import { CardsPageSkeleton } from "./cards-page-skeleton";
import { useInvoiceTitle } from "./invoice-title";
import { LimitBar } from "./limit-bar";
import { PaymentForm } from "./payment-form";

const hasAmount = (value: string) => /[1-9]/.test(value);

/** A card in the sheet: the whole line leads to it. */
function CardRow({ card, limit }: Pick<CardsCollectionItem, "card" | "limit">) {
  const { institution, place } = useCardPlace()(card);
  return (
    <li className="relative border-b border-divider py-3.5 transition-colors last:border-0 hover:bg-subtle/60 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-ring sm:-mx-2 sm:px-2">
      <div className="flex min-h-9 items-center gap-3">
        <InstitutionMark
          accent={institution?.accent}
          secondaryAccent={institution?.secondaryAccent}
          logo={institution?.logo}
          icon={CardsIcon}
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] leading-5 font-semibold [overflow-wrap:anywhere]">
            <Link
              href={`/app/cards/${card.id}`}
              aria-describedby={`card-${card.id}-meta`}
              className="after:absolute after:inset-0 focus-visible:outline-none"
            >
              {card.nickname}
            </Link>
          </h2>
          <p
            id={`card-${card.id}-meta`}
            className="text-[13px] leading-[1.125rem] text-muted-foreground"
          >
            {place}
          </p>
        </div>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
      </div>
      {limit && <LimitBar limit={limit} className="mt-3" />}
    </li>
  );
}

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
  const monthName = useMonthName();
  const invoiceOf = useInvoiceTitle();
  if (query.error)
    return (
      <>
        <PageHeader title={t("title")} />
        <LoadFailure title={t("loadFailed")} onRetry={query.retry} />
      </>
    );
  if (!query.data) return <CardsPageSkeleton />;
  const { accounts, due, views, paidInvoice, obligationTotal } = query.data;
  const today = todayInBrazil();
  const overview = query.data.overview.filter(
    (item) => item.card.archived === archived,
  );
  const [first] = due.invoices;
  const newCard = (
    <FormDialog title={t("new")} triggerLabel={t("new")}>
      <CardForm accounts={accounts} />
    </FormDialog>
  );
  const note = ({ institutionId, state, closing }: DueInvoice) => {
    const bank = findInstitution(institutionId);
    return t("dueNote_state", {
      state,
      bank: bank ? "yes" : "no",
      name: bank ? everydayName(bank) : "",
      date: day(closing),
    });
  };
  const pay = (invoice: DueInvoice) => (
    <div className="w-fit">
      <FormDialog
        title={t("registerPayment")}
        triggerLabel={t("registerPayment")}
        triggerIcon="none"
        triggerSize="sm"
      >
        <PaymentForm
          card={{ ...invoice, id: invoice.cardId }}
          invoice={{
            cycle: invoice.cycle,
            due: invoice.due,
            outstanding: invoice.amount,
            status: invoice.state === "installments" ? "future" : invoice.state,
          }}
          accounts={accounts}
          today={today}
        />
      </FormDialog>
    </div>
  );
  const name = monthName(month);
  const rows = [
    {
      key: "consumption",
      total: views.consumption.total,
      note: views.consumption.incomplete ? t("incomplete") : t("boughtNote"),
    },
    {
      key: "commitments",
      total: views.commitments.total,
      note: obligationTotal !== null && (
        <>
          {extras("commitmentsIncluding")}{" "}
          <MoneyValue value={obligationTotal} tone="auto" />
        </>
      ),
    },
    {
      key: "cash",
      total: views.cash.total,
      note: paidInvoice
        ? invoiceOf(paidInvoice.institutionId, monthName(paidInvoice.cycle))
        : views.cash.count > 1 &&
          t("paymentsCount", { count: views.cash.count }),
    },
  ] as const;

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
        <div
          className={cn(
            "grid items-start gap-3 sm:gap-4",
            !archived &&
              "lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_26.25rem]",
          )}
        >
          {!archived && (
            <Anchor>
              <AnchorFigure
                label={
                  first
                    ? t(first.days < 0 ? "overdueFor" : "nextDueIn", {
                        days: Math.abs(first.days),
                      })
                    : t("nothingDue")
                }
                value={<MoneyValue value={first?.amount ?? "0.00"} />}
              >
                {first && first.days < 0 && (
                  <p className="mt-1 text-[15px] leading-5 font-medium text-danger">
                    {t("overdueSince", { date: day(first.due) })}
                  </p>
                )}
                {hasAmount(due.others) && (
                  <p className="mt-1 text-[15px] leading-5">
                    {t.rich(due.othersOpen ? "moreOpen" : "moreInvoices", {
                      amount: () => <MoneyValue value={due.others} />,
                    })}
                  </p>
                )}
              </AnchorFigure>
              {due.invoices.length > 0 && (
                <Timeline
                  className="mt-3.5"
                  items={due.invoices.map((invoice, index) => {
                    const bank = findInstitution(invoice.institutionId);
                    return {
                      key: `${invoice.cardId}-${invoice.cycle}`,
                      date: invoice.due,
                      title: invoice.nickname,
                      note: note(invoice),
                      value: <MoneyValue value={`-${invoice.amount}`} />,
                      lead: (
                        <InstitutionMark
                          size="xs"
                          accent={bank?.accent}
                          secondaryAccent={bank?.secondaryAccent}
                          logo={bank?.logo}
                          icon={CardsIcon}
                        />
                      ),
                      href: `/app/cards/${invoice.cardId}?invoice=${invoice.cycle}`,
                      state: invoice.state === "overdue" ? "late" : "plan",
                      action:
                        index === 0 &&
                        invoice.state !== "installments" &&
                        pay(invoice),
                    };
                  })}
                />
              )}
            </Anchor>
          )}
          <div className="grid min-w-0 gap-3 sm:gap-4">
            <Card className="px-4 py-1.5 sm:px-6 sm:py-2.5">
              <ul
                className={cn(archived && "lg:grid lg:grid-cols-2 lg:gap-x-10")}
              >
                {overview.map(({ card, limit }) => (
                  <CardRow key={card.id} card={card} limit={limit} />
                ))}
              </ul>
              {overview.some(({ limit }) => limit) && (
                <p className="pb-3 text-[13px] leading-[1.125rem] text-muted-foreground">
                  {t("limitEstimate")}
                </p>
              )}
            </Card>
            {!archived && (
              <Panel
                title={t("monthInCards", {
                  month: name.charAt(0).toUpperCase() + name.slice(1),
                })}
                actions={
                  <MonthSwitcher
                    quiet
                    className="-me-2"
                    month={month}
                    basePath="/app/cards"
                  />
                }
              >
                <dl>
                  {rows.map(({ key, total, note }) => (
                    <div
                      key={key}
                      className="flex min-h-13 items-center gap-3 border-b border-divider py-2 last:border-0"
                    >
                      <dt className="min-w-0 flex-1 text-[15px] leading-5">
                        {t(`month_${key}`)}
                        {note && (
                          <span className="mt-px block text-[13px] leading-[1.125rem] text-muted-foreground">
                            {note}
                          </span>
                        )}
                      </dt>
                      <dd className="shrink-0 text-end text-base leading-5 font-semibold">
                        <MoneyValue value={total} tone="auto" />
                      </dd>
                    </div>
                  ))}
                </dl>
                <SwitchMotion value={month} />
              </Panel>
            )}
          </div>
        </div>
      )}
    </>
  );
}
