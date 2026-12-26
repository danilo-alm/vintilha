"use client";

import { useDayMonth } from "@/lib/use-day-month";
import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Check, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { FormDialog } from "@/components/ui/form-dialog";
import { ShareBar } from "@/components/financial/share-bar";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { invoiceFigures } from "../read-models/cards";
import type { Charge, Invoice, ScheduledItem } from "../domain/card";
import { ObligationForm } from "./obligation-form";
import { PaymentForm } from "./payment-form";

const statusTone = {
  open: "primary",
  future: "neutral",
  closed: "info",
  overdue: "danger",
  partial: "warning",
  paid: "success",
} as const;
const obligationKinds = new Set<ScheduledItem["kind"]>([
  "financed-credit",
  "invoice-installment",
  "revolving",
]);

/** One cycle: its figures first, then its items, each opening the record it came from. */
export function InvoiceCard({
  cardId,
  cardName,
  invoice,
  charges,
  accounts,
  payAccountId,
  today,
  expanded,
  archived,
  primary = false,
}: {
  cardId: string;
  cardName: string;
  invoice: Omit<Invoice, "payments" | "cardId" | "settled"> & {
    /** Percent of the total already paid. */
    paidShare: number;
    payments: Array<
      Pick<Invoice["payments"][number], "entryId" | "date" | "amount">
    >;
  };
  charges: Array<Pick<Charge, "id" | "planGroupId">>;
  accounts: { id: string; nickname: string }[];
  payAccountId: string | null;
  today: string;
  expanded: boolean;
  archived: boolean;
  /** The first invoice to pay: its payment is the main action of the page. */
  primary?: boolean;
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const overview = useTranslations("OverviewExtras");
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const dayMonth = useDayMonth();
  const monthName = (month: "long" | "short") =>
    format.dateTime(new Date(`${invoice.cycle}-15T12:00:00Z`), {
      month,
      year: "numeric",
      timeZone: "UTC",
    });
  const month = monthName("long");
  const { owed, financed, returning, financedTotal, returningTotal } =
    invoiceFigures(invoice);
  const partly = /[1-9]/.test(invoice.paid) && owed;
  const dueToday = invoice.due === today && owed && invoice.status !== "open";
  const canPay = invoice.status !== "future" && owed;
  const canFinance =
    !archived &&
    owed &&
    ["closed", "overdue", "partial"].includes(invoice.status);
  const items = (
    <>
      <ul className="divide-y divide-divider text-[13px]">
        {invoice.items.map((item) => {
          const obligation = obligationKinds.has(item.kind);
          const linked = charges.find(
            (charge) => charge.id === item.chargeId,
          )?.planGroupId;
          return (
            <li key={`${item.chargeId}-${item.kind}-${item.number}`}>
              <Link
                href={
                  obligation
                    ? `#obligation-${item.chargeId}`
                    : `/app/cards/${cardId}/charges/${item.chargeId}?invoice=${invoice.cycle}`
                }
                className="group/row -mx-1.5 flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-md px-1.5 py-1.5 hover:bg-subtle"
              >
                <span className="min-w-0 flex-1 basis-40 break-words">
                  {item.description || t(`kind_${item.kind}`)}
                  {item.of > 1 ? ` (${item.number}/${item.of})` : ""}
                  <span className="block text-xs leading-4 text-muted-foreground">
                    {[
                      item.description ? t(`kind_${item.kind}`) : null,
                      obligation ? extras("notConsumption") : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {!item.planned && item.of > 1
                      ? ` · ${linked ? extras("linkedTag") : t("isolatedTag")}`
                      : ""}
                  </span>
                </span>
                <span className="flex items-center gap-1">
                  <MoneyValue value={item.amount} />
                  <ChevronRight
                    aria-hidden="true"
                    className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover/row:translate-x-0.5 motion-reduce:transform-none"
                  />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {invoice.payments.length > 0 && (
        <>
          <h4 className="mt-2 text-xs font-semibold text-muted-foreground">
            {t("payments")}
          </h4>
          <ul className="divide-y divide-divider text-[13px]">
            {invoice.payments.map((p, index) => (
              <li
                key={p.entryId ?? index}
                className="flex flex-wrap justify-between gap-x-3 py-1.5"
              >
                {p.entryId ? (
                  <Link
                    className="inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-0"
                    href={`/app/transactions/${p.entryId}`}
                  >
                    {day(p.date)}
                  </Link>
                ) : (
                  <span className="inline-flex min-h-11 items-center pointer-fine:min-h-0">
                    {day(p.date)}
                  </span>
                )}
                <MoneyValue value={p.amount} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
  const notes = (financed.length > 0 || returning.length > 0) && (
    <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
      {financed.length > 0 && (
        <span className="block">
          {extras("invoiceFinanced")} <MoneyValue value={financedTotal} />
        </span>
      )}
      {returning.length > 0 && (
        <span className="block">
          {extras("invoiceReturning")} <MoneyValue value={returningTotal} />
        </span>
      )}
    </p>
  );
  const cycle = (
    <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
      {t("period", {
        from: day(invoice.opening),
        to: day(invoice.closing),
      })}
    </p>
  );
  // A paid invoice asks for nothing: one line, and the rest when opened.
  if (invoice.status === "paid")
    return (
      <div id={`invoice-${invoice.cycle}`} className="scroll-mt-20">
        <details open={expanded} className="group/invoice min-w-0">
          <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-x-2 px-4 py-2 text-[13px] leading-5 select-none hover:bg-subtle [&::-webkit-details-marker]:hidden">
            <ChevronRight
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground transition-transform group-open/invoice:rotate-90"
            />
            <h3 className="min-w-0 flex-1 font-medium whitespace-nowrap first-letter:uppercase">
              <span className="max-[22.4rem]:hidden">{month}</span>
              <span className="hidden max-[22.4rem]:inline">
                {monthName("short")}
              </span>
            </h3>
            <span className="inline-flex items-center gap-1 text-xs text-success">
              <Check
                aria-hidden="true"
                className="size-3.5 max-[22.4rem]:hidden"
              />
              {t("status_paid")}
            </span>
            <MoneyValue
              value={invoice.total}
              tone="auto"
              className="font-medium"
            />
          </summary>
          <div className="px-4 pb-3 sm:ps-10">
            {cycle}
            {notes}
            <div className="mt-1.5">{items}</div>
          </div>
        </details>
      </div>
    );
  return (
    <Card id={`invoice-${invoice.cycle}`} className="scroll-mt-20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold first-letter:uppercase">
          {month}
        </h3>
        {dueToday ? (
          <Badge tone="warning">{overview("dueToday")}</Badge>
        ) : (
          <Badge tone={statusTone[invoice.status]}>
            {t(`status_${invoice.status}`)}
          </Badge>
        )}
      </div>
      {/* What it costs and how to settle it share a line whenever both fit. */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <p className="flex flex-wrap items-baseline gap-x-2 text-[13px] leading-5">
          <MoneyValue
            className="text-xl leading-7 font-semibold tracking-[-0.01em]"
            value={invoice.outstanding}
            tone="auto"
          />
          <span
            className={
              invoice.status === "overdue"
                ? "text-danger"
                : "text-muted-foreground"
            }
          >
            {t(invoice.status === "overdue" ? "overdueSince" : "dueOn", {
              // The title carries the month and year of the statement; the year here would break the line.
              date: dayMonth(invoice.due),
            })}
          </span>
        </p>
        {(canPay || canFinance) && (
          <div className="action-row flex flex-wrap items-center gap-2 max-sm:grow">
            {canPay && (
              <FormDialog
                title={t("payTitle", { cycle: month })}
                triggerLabel={t("registerPayment")}
                description={t("payNote")}
                triggerVariant={primary ? "default" : "outline"}
                triggerIcon="none"
              >
                <PaymentForm
                  cardId={cardId}
                  cycle={invoice.cycle}
                  outstanding={invoice.outstanding}
                  accounts={accounts}
                  defaultAccountId={payAccountId}
                  today={today}
                  description={t("payDescription", { month, card: cardName })}
                />
              </FormDialog>
            )}
            {canFinance && (
              <FormDialog
                title={extras("obligationTitle", { cycle: month })}
                triggerLabel={extras("obligationAction")}
                description={extras("obligationDialogNote")}
                triggerVariant="ghost"
                triggerIcon="none"
                size="lg"
              >
                <ObligationForm
                  cardId={cardId}
                  cycle={invoice.cycle}
                  outstanding={invoice.outstanding}
                />
              </FormDialog>
            )}
          </div>
        )}
      </div>
      {partly && (
        <div className="mt-2">
          <ShareBar
            size="sm"
            parts={[{ key: "paid", share: invoice.paidShare, fill: "success" }]}
          />
          <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
            {t.rich("paidOf", {
              paid: () => (
                <MoneyValue
                  value={invoice.paid}
                  className="font-medium text-foreground"
                />
              ),
              total: () => <MoneyValue value={invoice.total} />,
            })}
          </p>
        </div>
      )}
      {notes}
      <div className="mt-2 border-t border-divider pt-1.5">
        <Disclosure
          open={expanded}
          summary={t("items", { count: invoice.items.length })}
        >
          {cycle}
          {items}
        </Disclosure>
      </div>
    </Card>
  );
}
