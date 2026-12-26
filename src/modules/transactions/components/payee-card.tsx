"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { StateDot } from "@/components/financial/state-dot";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { usePayeeDetail } from "@/lib/entity-selectors";
import { useMonthName, useRecordDay } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { payeeHref } from "../presentation/payee-href";
import { MoneyValue } from "./money-value";
import { PayeeColumns } from "./payee-columns";

const latest = 6;

/** The other times with whoever a record names: how much by month and the latest ones. */
export function PayeeCard({
  name,
  except,
  className,
}: {
  name: string;
  /** The record on the screen, and the ones it already shows elsewhere. */
  except: readonly string[];
  className?: string;
}) {
  const t = useTranslations("Payees");
  const monthName = useMonthName();
  const recordDay = useRecordDay();
  const payee = usePayeeDetail(name).data?.payee;
  const others = payee?.records.filter(({ id }) => !except.includes(id));
  if (!payee || !others?.length) return null;
  return (
    <Panel
      className={cn("min-w-0", className)}
      title={t("with", { name: payee.name })}
      note={
        payee.times > 0 &&
        t.rich("sinceMonth", {
          amount: () => <MoneyValue value={payee[payee.main]} />,
          month: monthName(payee.since),
        })
      }
      actions={
        <Button asChild variant="text" size="sm">
          <Link href={payeeHref(payee.name)}>
            {t("seeAll", { count: payee.records.length })}
            <ChevronRight aria-hidden="true" />
          </Link>
        </Button>
      }
    >
      <PayeeColumns payee={payee} className="mt-1" />
      <ul className="mt-2 sm:grid sm:grid-cols-2 sm:gap-x-9">
        {others.slice(0, latest).map((record) => (
          <li
            key={`${record.source}-${record.id}`}
            className="relative flex min-h-11 items-center gap-2.5 border-b border-divider text-[15px] leading-5 transition-colors hover:text-primary"
          >
            <StateDot size={8} state={record.pending ? "plan" : "done"} />
            <Link
              href={
                record.source === "charge"
                  ? `/app/cards/${record.placeId}/charges/${record.id}`
                  : `/app/transactions/${record.id}`
              }
              className="min-w-0 flex-1 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-primary focus-visible:after:ring-inset"
            >
              <time dateTime={record.date}>{recordDay(record.date)}</time>
              <span className="sr-only">, {record.description}</span>
            </Link>
            <span className="shrink-0 font-semibold">
              <MoneyValue
                value={record.value ?? record.amount}
                currency={record.value === null ? record.currency : "BRL"}
                signed
              />
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
