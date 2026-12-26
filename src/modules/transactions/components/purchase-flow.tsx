"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { AccountsIcon, CardsIcon, InvoiceIcon } from "@/components/icons";
import { cn } from "@/lib/utils";
import type { PurchaseSteps } from "../read-models/movement-answers";
import { MoneyValue } from "./money-value";

/** What a purchase on a card does after today: the statement closes, and only then money leaves. */
export function PurchaseFlow({
  steps,
  today,
}: {
  steps: PurchaseSteps;
  today: string;
}) {
  const t = useTranslations("EntryFlow");
  const format = useFormatter();
  const day = (date: string) =>
    date === today
      ? t("today")
      : format.dateTime(new Date(`${date}T12:00:00Z`), {
          day: "numeric",
          month: "short",
          ...(date.slice(0, 4) === today.slice(0, 4) ||
          date < `${Number(today.slice(0, 4)) + 1}-06`
            ? {}
            : { year: "numeric" }),
          timeZone: "UTC",
        });
  const several = steps.due !== steps.lastDue;
  const even = steps.groups.length === 1;
  const items: [string, typeof CardsIcon, string, string, ReactNode][] = [
    [
      "buy",
      CardsIcon,
      steps.date,
      t(steps.date > today ? "flowWillBuy" : "flowBuy"),
      <MoneyValue key="buy" value={steps.amount} />,
    ],
    [
      "close",
      InvoiceIcon,
      steps.closing,
      t(steps.closing < today ? "flowClosed" : "flowCloses"),
      several
        ? t.rich("flowFirst", {
            amount: () => <MoneyValue value={steps.first} />,
          })
        : t("flowWhole"),
    ],
    [
      "pay",
      AccountsIcon,
      steps.due,
      t("flowLeaves"),
      !several ? (
        <MoneyValue key="pay" value={steps.amount} />
      ) : even ? (
        t.rich("flowMonthly", {
          amount: () => <MoneyValue value={steps.first} />,
          date: day(steps.lastDue),
        })
      ) : (
        t("flowUntil", { date: day(steps.lastDue) })
      ),
    ],
  ];
  return (
    <section className="rounded-xl bg-subtle px-3.5 py-3 text-[13px] leading-[1.125rem]">
      <h3 className="text-sm leading-5 font-semibold">{t("flowTitle")}</h3>
      <ol className="mt-2.5 @min-[34rem]:grid @min-[34rem]:grid-cols-3">
        {items.map(([key, Icon, date, title, note], index) => (
          <li
            key={key}
            className="relative flex gap-3 not-last:pb-4 @min-[34rem]:block @min-[34rem]:pe-3 @min-[34rem]:not-last:pb-0"
          >
            {index < items.length - 1 && (
              <span aria-hidden="true" className="contents">
                <span className="absolute start-[1.0625rem] top-10 bottom-1 border-s-2 border-dotted border-trail @min-[34rem]:hidden" />
                <span className="absolute start-11 end-6 top-4.5 hidden border-t-2 border-dotted border-trail @min-[34rem]:block" />
                <ChevronRight className="absolute end-1.5 top-2.5 hidden size-4 text-trail @min-[34rem]:block" />
              </span>
            )}
            <span
              aria-hidden="true"
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4.5",
                index === 0 ? "bg-trail text-card" : "bg-card",
              )}
            >
              <Icon />
            </span>
            <span className="block min-w-0 @min-[34rem]:mt-2">
              <time dateTime={date} className="block text-muted-foreground">
                {day(date)}
              </time>
              <span className="block text-sm leading-5 font-semibold">
                {title}
              </span>
              <span className="block">{note}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
