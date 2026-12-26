"use client";

import { useLocale, useTranslations } from "next-intl";
import { Anchor } from "@/components/financial/anchor";
import { ColumnsChart } from "@/components/financial/columns-chart";
import { ShareBar } from "@/components/financial/share-bar";
import { Badge } from "@/components/ui/badge";
import { FormDialog } from "@/components/ui/form-dialog";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { formatMoney } from "@/lib/format-money";
import { useDayMonth, useMonthName } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Card, Invoice } from "../domain/card";
import { invoiceFigures, type CardsCollectionItem } from "../read-models/cards";
import { invoiceTone } from "./invoice-status";
import { LimitBar } from "./limit-bar";
import { ObligationForm } from "./obligation-form";
import type { PayAccount } from "./pay-accounts";
import { PaymentForm } from "./payment-form";

type ShownInvoice = Pick<
  Invoice,
  | "cycle"
  | "status"
  | "closing"
  | "due"
  | "total"
  | "paid"
  | "outstanding"
  | "items"
> & { paidShare: number };

/** The statement being read, among the ones before and after it: each column opens its own. */
export function InvoiceAnchor({
  card,
  invoice,
  columns,
  limit,
  accounts,
  today,
}: {
  card: Pick<
    Card,
    "id" | "nickname" | "institutionId" | "payAccountId" | "archived"
  >;
  invoice: ShownInvoice;
  columns: readonly ShownInvoice[];
  limit: CardsCollectionItem["limit"];
  accounts: readonly PayAccount[];
  today: string;
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const overview = useTranslations("OverviewExtras");
  const locale = useLocale();
  const day = useDayMonth();
  const monthName = useMonthName();
  const month = monthName(invoice.cycle);
  const { owed, financed, returning, financedTotal, returningTotal } =
    invoiceFigures(invoice);
  const paid = invoice.status === "paid";
  const canPay = invoice.status !== "future" && owed;
  const canFinance =
    !card.archived &&
    owed &&
    ["closed", "overdue", "partial"].includes(invoice.status);
  const late = owed && invoice.due < today;
  const dueToday = invoice.due === today && owed && invoice.status !== "open";
  // The short legend is only written while it is true for every column.
  const usual =
    invoice.status === "open" &&
    columns.every(
      ({ cycle, status }) =>
        cycle === invoice.cycle ||
        status === (cycle < invoice.cycle ? "paid" : "future"),
    );
  return (
    <div id={`invoice-${invoice.cycle}`} className="scroll-mt-20">
      <Anchor bodyClassName="grid gap-x-8 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <section aria-labelledby="invoice-title" className="min-w-0">
          <div className="flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1">
            <h2
              id="invoice-title"
              className="text-[15px] leading-5 text-muted-foreground"
            >
              {t("invoiceMonth", { month })}
            </h2>
            {dueToday ? (
              <Badge tone="warning">{overview("dueToday")}</Badge>
            ) : (
              <Badge tone={invoiceTone[invoice.status]}>
                {t(`status_${invoice.status}`)}
              </Badge>
            )}
          </div>
          <p
            data-anchor-value=""
            className="text-[2.125rem] leading-[1.2] font-semibold tracking-[-0.02em] max-[22.4rem]:text-[1.75rem] sm:text-[2.5rem]"
          >
            <MoneyValue
              value={paid ? invoice.total : invoice.outstanding}
              tone="auto"
            />
          </p>
          <p
            className={cn(
              "text-[15px] leading-6",
              late && "font-medium text-danger",
            )}
          >
            {t("invoiceDates", {
              state: late
                ? "late"
                : paid
                  ? "paid"
                  : invoice.closing < today
                    ? "closed"
                    : "open",
              closing: day(invoice.closing),
              due: day(invoice.due),
            })}
          </p>
          {/[1-9]/.test(invoice.paid) && owed && (
            <div className="mt-2 max-w-md">
              <ShareBar
                size="sm"
                parts={[
                  { key: "paid", share: invoice.paidShare, fill: "success" },
                ]}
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
          {(financed.length > 0 || returning.length > 0) && (
            <p className="mt-1.5 text-[13px] leading-[1.125rem] text-muted-foreground">
              {financed.length > 0 && (
                <span className="block">
                  {extras("invoiceFinanced")}{" "}
                  <MoneyValue value={financedTotal} />
                </span>
              )}
              {returning.length > 0 && (
                <span className="block">
                  {extras("invoiceReturning")}{" "}
                  <MoneyValue value={returningTotal} />
                </span>
              )}
            </p>
          )}
          <SwitchMotion value={invoice.cycle} />
        </section>
        {columns.length > 1 && (
          <>
            <ColumnsChart
              className="mt-3 lg:col-span-2 lg:row-start-2"
              label={t("invoicesChart")}
              fills={["trail"]}
              scale={false}
              height={178}
              phoneHeight={124}
              barWidth={36}
              columns={columns.map((item) => ({
                key: item.cycle,
                label: monthName(item.cycle, "short"),
                values: [item.total],
                href: `/app/cards/${card.id}?invoice=${item.cycle}`,
                name: t("invoiceColumn", {
                  month: monthName(item.cycle),
                  amount: formatMoney(item.total, locale, "BRL"),
                  state: t(`status_${item.status}`),
                }),
                current: item.cycle === invoice.cycle,
                highlight: item.cycle === invoice.cycle,
                planned:
                  item.status === "future" && item.cycle !== invoice.cycle,
              }))}
            />
            <p className="mt-2 text-[13px] leading-[1.125rem] text-muted-foreground lg:col-start-1 lg:row-start-3 lg:mt-3 lg:self-center">
              {t(usual ? "chartLegend" : "chartLegendAny")}
            </p>
          </>
        )}
        {(canPay || canFinance) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 max-sm:[&>*]:grow max-sm:[&>*>button]:w-full lg:col-start-2 lg:row-start-3 lg:justify-end">
            {canFinance && (
              <FormDialog
                title={extras("obligationTitle", { cycle: month })}
                triggerLabel={extras("obligationAction")}
                description={extras("obligationDialogNote")}
                triggerVariant="soft"
                triggerIcon="none"
              >
                <ObligationForm
                  cardId={card.id}
                  cycle={invoice.cycle}
                  outstanding={invoice.outstanding}
                />
              </FormDialog>
            )}
            {canPay && (
              <FormDialog
                title={t("registerPayment")}
                triggerLabel={t("registerPayment")}
                triggerIcon="none"
              >
                <PaymentForm
                  card={card}
                  invoice={invoice}
                  accounts={accounts}
                  today={today}
                />
              </FormDialog>
            )}
          </div>
        )}
        {limit && (
          <LimitBar
            estimate
            limit={limit}
            className="mt-3.5 border-t border-divider pt-3.5 lg:col-start-2 lg:row-start-1 lg:mt-0 lg:self-end lg:border-0 lg:pt-0"
          />
        )}
      </Anchor>
    </div>
  );
}
