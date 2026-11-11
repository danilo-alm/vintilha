"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import {
  PageSkeletonClient,
  SkeletonButton,
  SkeletonHeader,
  SkeletonLine,
} from "@/components/ui/page-skeleton-client";
import { Stat, StatGrid } from "@/components/ui/stat";
import { ChargeForm } from "./charge-form";
import { CardDetailQueryError, useCardDetailQuery } from "./card-detail-query";
import { DeleteAction } from "./delete-action";
import { refundablePurchases } from "./refundable-purchases";
import { schedule } from "../domain/card";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Money } from "@/modules/transactions/domain/ledger";

const rowLink =
  "-mx-1.5 flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-md px-1.5 py-1 hover:bg-subtle pointer-fine:min-h-8";
const statusTone = {
  open: "primary",
  future: "neutral",
  closed: "info",
  overdue: "danger",
  partial: "warning",
  paid: "success",
} as const;

function ChargeDetailSkeleton() {
  return (
    <PageSkeletonClient>
      <SkeletonLine size="xs" className="mb-1 w-20" />
      <SkeletonHeader
        actions={
          <>
            <SkeletonButton className="w-28" />
            <SkeletonButton className="w-20" />
          </>
        }
      />
      <div className="grid gap-3 md:grid-cols-2">
        <Card className="p-4">
          <SkeletonLine className="w-16" />
          <SkeletonLine className="mt-2 w-40" />
          <SkeletonLine className="mt-5 w-full" />
        </Card>
        <Card className="p-4">
          <SkeletonLine className="w-32" />
          <SkeletonLine className="mt-2 w-full" />
        </Card>
      </div>
    </PageSkeletonClient>
  );
}

/** Keeps the existing compact detail layout while loading its one authorized card snapshot. */
export function ChargeDetailClient({
  id,
  chargeId,
}: {
  id: string;
  chargeId: string;
}) {
  const query = useCardDetailQuery(id);
  const fromInvoice = useSearchParams().get("invoice") ?? undefined;
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const format = useFormatter();
  if (query.isError) {
    const missing =
      query.error instanceof CardDetailQueryError && query.error.status === 404;
    return (
      <div className="space-y-3">
        <PageHeader title={t("title")} />
        <Notice tone={missing ? "warning" : "danger"} role="alert">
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
  if (!query.data) return <ChargeDetailSkeleton />;
  const { card, charges, invoices, today, categories } = query.data;
  const charge = charges.find((item) => item.id === chargeId);
  if (!charge)
    return (
      <>
        <PageHeader
          back={{
            href: `/app/cards/${id}`,
            label: extras("backToCard", { card: card.nickname }),
          }}
          title={extras("chargeNotFoundTitle")}
        />
        <Notice tone="warning" role="status">
          {extras("chargeNotFound")}
        </Notice>
      </>
    );
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const month = (cycle: string) =>
    format.dateTime(new Date(`${cycle}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const refund = charge.kind === "refund";
  const refunds = charges.filter((item) => item.refundOf === charge.id);
  const refunded = refunds
    .reduce((sum, item) => sum.plus(item.amount), new Money(0))
    .toFixed(2);
  const origin = charges.find((item) => item.id === charge.refundOf);
  const siblings = charge.planGroupId
    ? charges.filter(
        (item) =>
          item.planGroupId === charge.planGroupId && item.id !== charge.id,
      )
    : [];
  const category = categories.find((item) => item.id === charge.categoryId);
  const items = schedule(charge);
  const status = new Map(invoices.map((item) => [item.cycle, item.status]));
  const isolated = charge.installmentNumber !== null;
  const cardHref = (cycle?: string) =>
    cycle
      ? `/app/cards/${id}?invoice=${cycle}#invoice-${cycle}`
      : `/app/cards/${id}`;
  const validInvoice = /^\d{4}-(0[1-9]|1[0-2])$/.test(fromInvoice ?? "");
  const back = cardHref(validInvoice ? fromInvoice : undefined);
  return (
    <>
      <PageHeader
        back={{
          href: back,
          label: extras("backToCard", { card: card.nickname }),
        }}
        title={charge.description}
        description={charge.merchant || undefined}
        meta={
          <>
            <Badge tone={refund ? "success" : "neutral"}>
              {t(`kind_${charge.kind}`)}
            </Badge>
            {charge.installments > 1 && (
              <Badge tone={isolated ? "warning" : "info"}>
                {isolated
                  ? extras("chargeIsolated", {
                      number: charge.installmentNumber!,
                      of: charge.installments,
                    })
                  : extras("chargePlan", { count: charge.installments })}
              </Badge>
            )}
            {charge.planGroupId && (
              <Badge tone="neutral">{extras("installmentLinked")}</Badge>
            )}
          </>
        }
        actions={
          <>
            <FormDialog
              title={extras("editCharge")}
              triggerLabel={extras("editCharge")}
              description={extras("editChargeNote")}
              triggerIcon="pencil"
              triggerVariant="outline"
              size="lg"
            >
              <ChargeForm
                card={{
                  id: card.id,
                  closingDay: card.closingDay,
                  dueDay: card.dueDay,
                  termsHistory: card.termsHistory,
                }}
                categories={categories}
                purchases={refundablePurchases(charges, day, charge)}
                today={today}
                charge={charge}
                refunded={refunded}
              />
            </FormDialog>
            {refunds.length === 0 && (
              <DeleteAction
                url={`/api/cards/${id}/charges/${charge.id}`}
                body={{ version: charge.version }}
                title={extras("deleteCharge")}
                description={extras("deleteChargeNote")}
                triggerLabel={extras("deleteAction")}
                confirmLabel={extras("deleteAction")}
                conflictMessage={extras("deleteChargeConflict")}
                redirectTo={back}
                reviewHref={`/app/cards/${id}/charges/${charge.id}`}
              />
            )}
          </>
        }
      />
      <div className="grid items-start gap-3 md:grid-cols-2">
        <Card className="p-3.5">
          <p className="text-xs leading-4 text-muted-foreground">
            {refund
              ? extras("refundValue")
              : isolated
                ? extras("installmentValue")
                : charge.installments > 1
                  ? extras("totalLabel")
                  : extras("valueLabel")}
          </p>
          <p className="mt-0.5 text-2xl leading-8 font-semibold tracking-tight [overflow-wrap:anywhere]">
            <MoneyValue className="whitespace-normal!" value={charge.amount} />
          </p>
          <StatGrid className="mt-3 grid-cols-2 [&_dd]:[overflow-wrap:anywhere]">
            <Stat label={refund ? t("creditDate") : t("purchaseDate")}>
              {day(charge.date)}
            </Stat>
            {category && (
              <Stat label={extras("categoryLabel")}>{category.name}</Stat>
            )}
            {refunds.length > 0 && (
              <>
                <Stat label={extras("refundedLabel")}>
                  <MoneyValue className="whitespace-normal!" value={refunded} />
                </Stat>
                <Stat label={extras("netLabel")}>
                  <MoneyValue
                    className="whitespace-normal!"
                    value={new Money(charge.amount).minus(refunded).toFixed(2)}
                  />
                </Stat>
              </>
            )}
            {refund && (
              <Stat label={t("refundOf")}>
                {origin ? (
                  <Link
                    href={`/app/cards/${id}/charges/${origin.id}`}
                    className="inline-flex min-h-11 items-center text-primary hover:underline pointer-fine:min-h-0"
                  >
                    {origin.description}
                  </Link>
                ) : (
                  <span className="text-warning">
                    {extras("refundUnlinked")}
                  </span>
                )}
              </Stat>
            )}
          </StatGrid>
        </Card>
        <section aria-labelledby="charge-cycles">
          <Card className="p-3.5">
            <h2 id="charge-cycles" className="text-sm leading-5 font-semibold">
              {extras("chargeInvoices")}
            </h2>
            <ul className="mt-1 divide-y divide-divider text-[13px]">
              {items.map((item) => {
                const state = status.get(item.cycle);
                return (
                  <li key={item.number}>
                    <Link href={cardHref(item.cycle)} className={rowLink}>
                      <span className="flex min-w-0 flex-1 basis-40 flex-wrap items-center gap-x-2">
                        <span className="first-letter:uppercase">
                          {month(item.cycle)}
                        </span>
                        {item.of > 1 && (
                          <span className="text-muted-foreground">
                            {item.number}/{item.of}
                          </span>
                        )}
                        {state && (
                          <Badge tone={statusTone[state]}>
                            {t(`status_${state}`)}
                          </Badge>
                        )}
                      </span>
                      <MoneyValue value={item.amount} />
                    </Link>
                  </li>
                );
              })}
            </ul>
            {isolated && (
              <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
                {extras("chargeIsolatedNote")}
              </p>
            )}
          </Card>
        </section>
        {refunds.length > 0 && (
          <section aria-labelledby="charge-refunds">
            <Card className="p-3.5">
              <h2
                id="charge-refunds"
                className="text-sm leading-5 font-semibold"
              >
                {extras("chargeRefunds")}
              </h2>
              <ul className="mt-1 divide-y divide-divider text-[13px]">
                {refunds.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/app/cards/${id}/charges/${item.id}`}
                      className={rowLink}
                    >
                      <span className="min-w-0 flex-1 basis-40 break-words">
                        {item.description}
                        <span className="block text-xs leading-4 text-muted-foreground">
                          {day(item.date)}
                        </span>
                      </span>
                      <MoneyValue value={item.amount} />
                    </Link>
                  </li>
                ))}
              </ul>
              <Notice role="note" className="mt-2">
                {extras("deleteBlockedByRefunds")}
              </Notice>
            </Card>
          </section>
        )}
        {siblings.length > 0 && (
          <section aria-labelledby="charge-siblings">
            <Card className="p-3.5">
              <h2
                id="charge-siblings"
                className="text-sm leading-5 font-semibold"
              >
                {extras("chargeSiblings")}
              </h2>
              <ul className="mt-1 divide-y divide-divider text-[13px]">
                {siblings.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/app/cards/${id}/charges/${item.id}`}
                      className={rowLink}
                    >
                      <span className="min-w-0 flex-1 basis-40 break-words">
                        {item.installmentNumber}/{item.installments} ·{" "}
                        {month(item.firstCycle)}
                      </span>
                      <MoneyValue value={item.amount} />
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
                {extras("chargeSiblingsNote")}
              </p>
            </Card>
          </section>
        )}
      </div>
    </>
  );
}
