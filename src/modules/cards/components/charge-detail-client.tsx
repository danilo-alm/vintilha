"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { StateDot, StateSteps } from "@/components/financial/state-dot";
import { CardsIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Fact, Facts } from "@/components/ui/facts";
import { FormDialog } from "@/components/ui/form-dialog";
import { LoadFailure } from "@/components/ui/load-failure";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { useCardDetail } from "@/lib/entity-selectors";
import { useDayMonth, useMonthName, useRecordDay } from "@/lib/use-day-month";
import { findInstitution } from "@/modules/institutions/catalog";
import { LabelDisplay } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { PayeeCard } from "@/modules/transactions/components/payee-card";
import { payeeHref } from "@/modules/transactions/presentation/payee-href";
import { schedule } from "../domain/card";
import { cardCategoryHref } from "../presentation/category-href";
import { chargeRefunds, refundablePurchases } from "../read-models/cards";
import { chargeProgress } from "../read-models/invoice-page";
import { ChargeDetailSkeleton } from "./charge-detail-skeleton";
import { ChargeForm } from "./charge-form";
import { DeleteAction } from "./delete-action";
import { InstallmentAction } from "./installment-actions";
import { RefundAction } from "./refund-action";

/** A line that leads to a record tied to this one. */
function RecordRow({
  href,
  name,
  note,
  value,
}: {
  href: string;
  name: ReactNode;
  note?: ReactNode;
  value: string;
}) {
  return (
    <li className="relative flex min-h-12 items-center gap-3 border-b border-divider py-2 transition-colors last:border-0 hover:bg-subtle/60">
      <span className="min-w-0 flex-1">
        <Link
          href={href}
          className="block text-[15px] leading-5 font-medium [overflow-wrap:anywhere] after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary focus-visible:after:ring-inset"
        >
          {name}
        </Link>
        {note && (
          <span className="block text-[13px] leading-[1.125rem] text-muted-foreground">
            {note}
          </span>
        )}
      </span>
      <span className="shrink-0 text-[15px] leading-5 font-semibold">
        <MoneyValue value={value} />
      </span>
    </li>
  );
}

/** One purchase, fee or refund: what it cost, when it is paid and what is tied to it. */
export function ChargeDetailClient({
  id,
  chargeId,
}: {
  id: string;
  chargeId: string;
}) {
  const query = useCardDetail(id);
  const fromInvoice = useSearchParams().get("invoice") ?? "";
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const ledger = useTranslations("LedgerFlow");
  const format = useFormatter();
  const day = useRecordDay();
  const dayMonth = useDayMonth();
  const monthName = useMonthName();
  if (query.error)
    return (
      <>
        <PageHeader
          back={{ href: `/app/cards/${id}`, label: t("title") }}
          title={t("title")}
        />
        <LoadFailure title={t("detailFailed")} onRetry={query.retry} />
      </>
    );
  if (query.data?.missing)
    return (
      <>
        <PageHeader
          back={{ href: "/app/cards", label: t("title") }}
          title={t("notFound")}
        />
        <Notice tone="warning" role="alert">
          {t("notFoundNote")}
        </Notice>
      </>
    );
  if (!query.data) return <ChargeDetailSkeleton />;
  const {
    card,
    charges,
    invoices,
    today,
    categories,
    installmentCandidates: candidates,
  } = query.data.page;
  const charge = charges.find((item) => item.id === chargeId);
  if (!charge)
    return (
      <>
        <PageHeader
          back={{ href: `/app/cards/${id}`, label: card.nickname }}
          title={extras("chargeNotFoundTitle")}
        />
        <Notice tone="warning" role="status">
          {extras("chargeNotFound")}
        </Notice>
      </>
    );
  const month = (cycle: string) => {
    const name = format.dateTime(new Date(`${cycle}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    return name.charAt(0).toUpperCase() + name.slice(1);
  };
  const longDay = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      day: "numeric",
      month: "long",
      ...(date.startsWith(today.slice(0, 4)) ||
      date.slice(0, 4) === String(Number(today.slice(0, 4)) + 1)
        ? {}
        : { year: "numeric" }),
      timeZone: "UTC",
    });
  const refund = charge.kind === "refund";
  const refunds = charges.filter((item) => item.refundOf === charge.id);
  const { refunded, remaining } = chargeRefunds(charges, charge);
  const origin = charges.find((item) => item.id === charge.refundOf);
  const siblings = charge.planGroupId
    ? charges.filter(
        (item) =>
          item.planGroupId === charge.planGroupId && item.id !== charge.id,
      )
    : [];
  // After a group is undone, or while it is in doubt, the way to associate is here.
  const candidate = candidates.find(({ chargeIds }) =>
    chargeIds.includes(charge.id),
  );
  const refundable = card.archived
    ? undefined
    : refundablePurchases(charges, day).find(({ id }) => id === charge.id);
  const formCard = {
    id: card.id,
    closingDay: card.closingDay,
    dueDay: card.dueDay,
    termsHistory: card.termsHistory,
  };
  const category = categories.find((item) => item.id === charge.categoryId);
  const items = schedule(charge);
  const progress = chargeProgress(items, invoices);
  const plan = items.length > 1;
  const isolated = charge.installmentNumber !== null;
  const cardHref = (cycle?: string) =>
    cycle
      ? `/app/cards/${id}?invoice=${cycle}#invoice-${cycle}`
      : `/app/cards/${id}`;
  const back = cardHref(
    /^\d{4}-(0[1-9]|1[0-2])$/.test(fromInvoice) ? fromInvoice : undefined,
  );
  const bank = findInstitution(card.institutionId);
  const editForm = (
    <ChargeForm
      card={formCard}
      categories={categories}
      purchases={refundablePurchases(charges, day, charge)}
      today={today}
      charge={charge}
      refunded={refunded}
    />
  );
  const edit = (
    <FormDialog
      title={extras("editCharge")}
      triggerLabel={t("editShort")}
      description={extras("editChargeNote")}
      triggerIcon="pencil"
      triggerVariant="soft"
    >
      {editForm}
    </FormDialog>
  );
  const refundAction = refundable && (
    <RefundAction
      purchase={charge}
      charges={charges}
      refundable={refundable}
      day={day}
      card={formCard}
      categories={categories}
      today={today}
    />
  );
  const late = !!progress.due && progress.due < today;

  return (
    <>
      <PageHeader
        back={{ href: back, label: card.nickname }}
        title={charge.description || t(`kind_${charge.kind}`)}
        actions={
          <>
            {refundAction && (
              <div className="max-sm:hidden">{refundAction}</div>
            )}
            <div className="max-sm:hidden">{edit}</div>
            {refunds.length === 0 && (
              <DeleteAction
                url={`/api/cards/${id}/charges/${charge.id}`}
                body={{ version: charge.version }}
                title={extras("deleteCharge")}
                description={extras("deleteChargeNote")}
                triggerLabel={extras("deleteShort")}
                triggerVariant="danger-soft"
                triggerCompact
                confirmLabel={extras("deleteAction")}
                conflictMessage={extras("deleteChargeConflict")}
                redirectTo={back}
                reviewHref={`/app/cards/${id}/charges/${charge.id}`}
              />
            )}
          </>
        }
      />
      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_26.25rem] lg:grid-rows-[auto_1fr]">
        <Card className="min-w-0 px-4 py-4.5 sm:px-6 sm:pt-5.5 sm:pb-3.5">
          <p className="text-[15px] leading-6 text-muted-foreground">
            {t("chargeOn", {
              kind: t(`kind_${charge.kind}`),
              weekend: String(
                [0, 6].includes(
                  new Date(`${charge.date}T12:00:00Z`).getUTCDay(),
                ),
              ),
              date: format
                .dateTime(new Date(`${charge.date}T12:00:00Z`), {
                  dateStyle: "full",
                  timeZone: "UTC",
                })
                .replace("-feira", ""),
            })}
          </p>
          <p className="mt-0.5 text-[2.125rem] leading-10 font-bold tracking-tight sm:text-[2.75rem] sm:leading-12.5">
            <MoneyValue value={charge.amount} className="whitespace-normal!" />
          </p>
          {plan ? (
            <>
              <div className="mt-2.5">
                <StateSteps
                  size={10}
                  // All paid: the last one is behind too.
                  current={progress.current ?? items.length + 1}
                  count={items.length}
                />
              </div>
              <p className="mt-2 text-[15px] leading-5">
                {progress.current === null
                  ? t("planPaid", { of: items.length })
                  : t.rich(refunds.length ? "planNow" : "planLeft", {
                      number: progress.current,
                      of: items.length,
                      amount: () => <MoneyValue value={progress.amount} />,
                      left: () => <MoneyValue value={progress.after} />,
                      last: String(progress.current === items.length),
                    })}
              </p>
            </>
          ) : (
            <p className="mt-1.5 flex items-center gap-2 text-[15px] leading-5 text-muted-foreground">
              <StateDot
                state={
                  progress.current === null ? "done" : late ? "late" : "plan"
                }
              />
              {t("paidWith", {
                state: refund
                  ? "refund"
                  : progress.current === null
                    ? "paid"
                    : !progress.due
                      ? "unknown"
                      : late
                        ? "late"
                        : "waiting",
                date: progress.due ? longDay(progress.due) : "",
                month: monthName(items[0]!.cycle),
              })}
            </p>
          )}
          {isolated && (
            <p className="mt-1.5 text-sm leading-5 text-muted-foreground">
              <span className="font-medium text-foreground">
                {extras("chargeIsolated", {
                  number: charge.installmentNumber!,
                  of: charge.installments,
                })}
                .
              </span>{" "}
              {extras("chargeIsolatedNote")}
            </p>
          )}
          <Facts className="mt-3.5">
            <Fact label={t("cardLine")} href={cardHref()}>
              <InstitutionMark
                size="xs"
                accent={bank?.accent}
                secondaryAccent={bank?.secondaryAccent}
                logo={bank?.logo}
                icon={CardsIcon}
              />
              <span className="min-w-0">{card.nickname}</span>
            </Fact>
            {(category || charge.kind === "purchase") && (
              <Fact
                label={extras("categoryLabel")}
                href={category && cardCategoryHref(id, category.id)}
              >
                {category ? (
                  <LabelDisplay label={category} />
                ) : (
                  <span className="text-warning">
                    {ledger("uncategorized")}
                  </span>
                )}
              </Fact>
            )}
            {charge.merchant && (
              <Fact
                label={t("where")}
                // A payee is made of purchases: a fee or a refund has no page there.
                href={
                  charge.kind === "purchase"
                    ? payeeHref(charge.merchant)
                    : undefined
                }
              >
                {charge.merchant}
              </Fact>
            )}
            {refund && (
              <Fact
                label={t("refundOf")}
                href={origin && `/app/cards/${id}/charges/${origin.id}`}
              >
                {origin ? (
                  origin.description
                ) : (
                  <span className="text-warning">
                    {extras("refundUnlinked")}
                  </span>
                )}
              </Fact>
            )}
            {refunds.length > 0 && (
              <>
                <Fact label={extras("refundedLabel")}>
                  <MoneyValue value={refunded} />
                </Fact>
                <Fact label={extras("netLabel")}>
                  <MoneyValue value={remaining} />
                </Fact>
              </>
            )}
          </Facts>
          <div className="action-row mt-2.5 flex gap-2 sm:hidden">
            {edit}
            {refundAction}
          </div>
        </Card>
        <div className="grid min-w-0 gap-3 sm:gap-4 lg:row-span-2">
          <Panel title={extras(plan ? "inEachInvoice" : "inInvoice")}>
            <ul className="-mt-1 -mb-1.5">
              {progress.items.map((item, index) => {
                const previous = progress.items[index - 1]?.cycle;
                // The year only where it changes, or in the first one when it is another year.
                const year = item.cycle.slice(0, 4);
                const newYear = year !== (previous ?? today).slice(0, 4);
                return (
                  <li
                    key={item.number}
                    className="relative flex min-h-10.5 items-center gap-3 border-b border-divider py-2 transition-colors last:border-0 hover:bg-subtle/60"
                  >
                    <span className="flex w-3 shrink-0 justify-center">
                      <StateDot
                        size={item.state === "today" && plan ? 12 : 10}
                        state={
                          plan
                            ? item.state
                            : item.state === "done"
                              ? "done"
                              : "plan"
                        }
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <Link
                        href={cardHref(item.cycle)}
                        className="text-[15px] leading-5 font-medium after:absolute after:inset-0 hover:text-primary focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary focus-visible:after:ring-inset"
                      >
                        {plan
                          ? newYear
                            ? t("shortMonthYear", {
                                month: monthName(item.cycle, "short"),
                                year,
                              })
                            : monthName(item.cycle, "short")
                          : month(item.cycle)}
                      </Link>
                      {!plan && item.status && item.due && (
                        <span className="block text-[13px] leading-[1.125rem] text-muted-foreground">
                          {t("statusDue", {
                            status: t(`status_${item.status}`),
                            late: String(item.due < today),
                            date: dayMonth(item.due),
                          })}
                        </span>
                      )}
                    </span>
                    {plan && item.status && item.status !== "future" && (
                      <span className="text-[13px] leading-[1.125rem] text-muted-foreground">
                        {t(`status_${item.status}`)}
                      </span>
                    )}
                    <span className="shrink-0 text-[15px] leading-5 font-semibold">
                      <MoneyValue value={item.amount} />
                    </span>
                  </li>
                );
              })}
            </ul>
            {candidate && (
              <div className="mt-3 border-t border-divider pt-3">
                <p className="mb-2 text-[13px] leading-[1.125rem] text-muted-foreground">
                  {extras("installmentKnown", {
                    list: format.list(candidate.numbers.map(String)),
                    of: candidate.of,
                  })}
                </p>
                <InstallmentAction
                  cardId={id}
                  chargeIds={candidate.chargeIds}
                />
              </div>
            )}
          </Panel>
          {refunds.length > 0 && (
            <Panel title={extras("chargeRefunds")}>
              <ul className="-mt-1">
                {refunds.map((item) => (
                  <RecordRow
                    key={item.id}
                    href={`/app/cards/${id}/charges/${item.id}`}
                    name={item.description}
                    note={day(item.date)}
                    value={item.amount}
                  />
                ))}
              </ul>
              <Notice role="note" className="mt-2">
                {extras("deleteBlockedByRefunds")}
              </Notice>
            </Panel>
          )}
          {siblings.length > 0 && (
            <Panel
              title={extras("chargeSiblings")}
              actions={
                <Badge tone="neutral">
                  {extras(
                    charge.planLink === "inferred"
                      ? "installmentAutomatic"
                      : "installmentLinked",
                  )}
                </Badge>
              }
            >
              <ul className="-mt-1">
                {siblings.map((item) => (
                  <RecordRow
                    key={item.id}
                    href={`/app/cards/${id}/charges/${item.id}`}
                    name={month(item.firstCycle)}
                    note={t("installmentOf", {
                      number: item.installmentNumber ?? 1,
                      of: item.installments,
                    })}
                    value={item.amount}
                  />
                ))}
              </ul>
              <p className="mt-1.5 text-[13px] leading-[1.125rem] text-muted-foreground">
                {extras(
                  charge.planLink === "inferred"
                    ? "chargeSiblingsInferred"
                    : "chargeSiblingsNote",
                )}
              </p>
              <div className="mt-2 flex justify-end">
                <InstallmentAction cardId={id} groupId={charge.planGroupId!} />
              </div>
            </Panel>
          )}
        </div>
        {charge.kind === "purchase" && (
          <PayeeCard
            name={charge.merchant || charge.description}
            except={[charge.id, ...siblings.map((item) => item.id)]}
          />
        )}
      </div>
    </>
  );
}
