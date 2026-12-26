"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { ChargeDetailSkeleton } from "./charge-detail-skeleton";
import { Stat, StatGrid } from "@/components/ui/stat";
import { ChargeForm } from "./charge-form";
import { useCardDetail } from "@/lib/entity-selectors";
import { DeleteAction } from "./delete-action";
import { InstallmentAction } from "./installment-actions";
import { RefundAction } from "./refund-action";
import {
  chargeRefunds,
  installmentsLeft,
  refundablePurchases,
} from "../read-models/cards";
import { schedule } from "../domain/card";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { cardCategoryHref } from "../presentation/category-href";
import { payeeHref } from "@/modules/transactions/presentation/payee-href";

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

/** Keeps the existing compact detail layout while loading its one authorized card snapshot. */
export function ChargeDetailClient({
  id,
  chargeId,
}: {
  id: string;
  chargeId: string;
}) {
  const query = useCardDetail(id);
  const fromInvoice = useSearchParams().get("invoice") ?? undefined;
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const format = useFormatter();
  const missing = query.data?.missing === true;
  if (query.error || missing) {
    return (
      <div className="space-y-3">
        <PageHeader title={t("title")} />
        <Notice tone={missing ? "warning" : "danger"} role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={query.retry}
          >
            {t("retry")}
          </button>
        </Notice>
      </div>
    );
  }
  if (!query.data || query.data.missing) return <ChargeDetailSkeleton />;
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
  const status = new Map(invoices.map((item) => [item.cycle, item.status]));
  const left = installmentsLeft(items, invoices);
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
              <Badge tone="neutral">
                {extras(
                  charge.planLink === "inferred"
                    ? "installmentAutomatic"
                    : "installmentLinked",
                )}
              </Badge>
            )}
          </>
        }
        actions={
          <>
            {refundable && (
              <RefundAction
                purchase={charge}
                charges={charges}
                refundable={refundable}
                day={day}
                card={formCard}
                categories={categories}
                today={today}
              />
            )}
            <FormDialog
              title={extras("editCharge")}
              triggerLabel={extras("editCharge")}
              description={extras("editChargeNote")}
              triggerIcon="pencil"
              triggerVariant="outline"
            >
              <ChargeForm
                card={formCard}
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
              <Stat label={extras("categoryLabel")}>
                <Link
                  href={cardCategoryHref(id, category.id)}
                  className="inline-flex min-h-11 items-center text-primary hover:underline pointer-fine:min-h-0"
                >
                  {category.name}
                </Link>
              </Stat>
            )}
            {charge.merchant && (
              <Stat label={t("merchant")}>
                {/* A payee is made of purchases: a fee or a refund has no page there. */}
                {charge.kind === "purchase" ? (
                  <Link
                    href={payeeHref(charge.merchant)}
                    className="inline-flex min-h-11 items-center text-primary hover:underline pointer-fine:min-h-0"
                  >
                    {charge.merchant}
                  </Link>
                ) : (
                  charge.merchant
                )}
              </Stat>
            )}
            {/* A refund changes what is owed in ways the installments alone do not show. */}
            {!refund && items.length > 1 && refunds.length === 0 && (
              <Stat label={extras("leftToPay")} hint={extras("leftToPayHint")}>
                <MoneyValue
                  className="whitespace-normal!"
                  value={left.amount}
                />
                <span className="block text-xs font-normal text-muted-foreground">
                  {extras("leftInstallments", {
                    count: left.count,
                    of: items.length,
                  })}
                </span>
              </Stat>
            )}
            {refunds.length > 0 && (
              <>
                <Stat label={extras("refundedLabel")}>
                  <MoneyValue className="whitespace-normal!" value={refunded} />
                </Stat>
                <Stat label={extras("netLabel")}>
                  <MoneyValue
                    className="whitespace-normal!"
                    value={remaining}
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
            {candidate && (
              <div className="mt-2 border-t border-divider pt-2">
                <p className="mb-2 text-xs leading-4 text-muted-foreground">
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
                {extras(
                  charge.planLink === "inferred"
                    ? "chargeSiblingsInferred"
                    : "chargeSiblingsNote",
                )}
              </p>
              <div className="mt-2 flex justify-end border-t border-divider pt-2">
                <InstallmentAction cardId={id} groupId={charge.planGroupId!} />
              </div>
            </Card>
          </section>
        )}
      </div>
    </>
  );
}
