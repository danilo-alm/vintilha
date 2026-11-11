"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { FormDialog } from "@/components/ui/form-dialog";
import { Stat, StatGrid } from "@/components/ui/stat";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Money } from "@/modules/transactions/domain/ledger";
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
const sumOf = (items: ScheduledItem[]) =>
  items.reduce((sum, item) => sum.plus(item.amount), new Money(0));

/** One cycle: its figures first, then its items, each opening the record it came from. */
export function InvoiceCard({
  cardId,
  invoice,
  charges,
  accounts,
  payAccountId,
  today,
  expanded,
  archived,
}: {
  cardId: string;
  invoice: Omit<Invoice, "payments"> & {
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
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const month = format.dateTime(new Date(`${invoice.cycle}-15T12:00:00Z`), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  const owed = new Money(invoice.outstanding).gt(0);
  const financed = invoice.items.filter(
    (item) => item.kind === "financed-credit",
  );
  const returning = invoice.items.filter(
    (item) => item.kind === "invoice-installment" || item.kind === "revolving",
  );
  const canPay = invoice.status !== "future" && owed;
  const canFinance =
    !archived &&
    owed &&
    ["closed", "overdue", "partial"].includes(invoice.status);
  return (
    <Card id={`invoice-${invoice.cycle}`} className="scroll-mt-20 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold first-letter:uppercase">
          {month}
        </h3>
        <Badge tone={statusTone[invoice.status]}>
          {t(`status_${invoice.status}`)}
        </Badge>
      </div>
      <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
        {t("period", {
          from: day(invoice.opening),
          to: day(invoice.closing),
        })}{" "}
        · {t("dueOn", { date: day(invoice.due) })}
      </p>
      <StatGrid className="mt-2.5 grid-cols-3 [&_dd]:[overflow-wrap:anywhere]">
        <Stat label={t("total")}>
          <MoneyValue
            className="whitespace-normal!"
            value={invoice.total}
            tone="auto"
          />
        </Stat>
        <Stat label={t("paid")}>
          <MoneyValue
            className="whitespace-normal!"
            value={invoice.paid}
            tone="auto"
          />
        </Stat>
        <Stat label={t("outstanding")}>
          <MoneyValue
            className="whitespace-normal!"
            value={invoice.outstanding}
            tone="auto"
          />
        </Stat>
      </StatGrid>
      {(financed.length > 0 || returning.length > 0) && (
        <p className="mt-1.5 text-xs leading-4 text-muted-foreground">
          {financed.length > 0 && (
            <span className="block">
              {extras("invoiceFinanced")}{" "}
              <MoneyValue value={sumOf(financed).abs().toFixed(2)} />
            </span>
          )}
          {returning.length > 0 && (
            <span className="block">
              {extras("invoiceReturning")}{" "}
              <MoneyValue value={sumOf(returning).toFixed(2)} />
            </span>
          )}
        </p>
      )}
      <div className="mt-1.5 border-t border-divider pt-1.5">
        <Disclosure
          open={expanded}
          summary={t("items", { count: invoice.items.length })}
        >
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
                {invoice.payments.map((p) => (
                  <li
                    key={p.entryId}
                    className="flex flex-wrap justify-between gap-x-3 py-1.5"
                  >
                    <Link
                      className="inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-0"
                      href={`/app/transactions/${p.entryId}`}
                    >
                      {day(p.date)}
                    </Link>
                    <MoneyValue value={p.amount} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </Disclosure>
        {(canPay || canFinance) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {canPay && (
              <FormDialog
                title={t("payTitle", { cycle: month })}
                triggerLabel={t("registerPayment")}
                description={t("payNote")}
                triggerVariant="outline"
                triggerIcon="none"
                triggerSize="sm"
              >
                <PaymentForm
                  cardId={cardId}
                  cycle={invoice.cycle}
                  outstanding={invoice.outstanding}
                  accounts={accounts}
                  defaultAccountId={payAccountId}
                  today={today}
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
                triggerSize="sm"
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
    </Card>
  );
}
