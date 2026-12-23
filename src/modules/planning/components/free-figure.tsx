"use client";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { ShareBar, type SharePart } from "@/components/financial/share-bar";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { Planning } from "../application/planning";
import { useDayMonth } from "@/lib/use-day-month";

export type FreeToSpendView = NonNullable<
  Awaited<ReturnType<Planning["freeToSpend"]>>
>;

const taken = [
  ["invoices", "freeInvoices", "/app/cards", "2"],
  ["bills", "freeBills", "/app/planning/agenda", "3"],
  ["reserved", "freeReserved", "/app/planning/goals", "4"],
] as const;
const isZero = (value: string) => /^-?0+(\.0+)?$/.test(value);

/** What can still be spent before the next income: one balance and the parts already committed. */
export function FreeFigure({
  free,
  className,
}: {
  free: FreeToSpendView;
  className?: string;
}) {
  const t = useTranslations("Planning");
  const common = useTranslations("Common");
  const day = useDayMonth();
  const until = day(free.until);
  const parts = taken.filter(([key]) => !isZero(free[key]));
  return (
    <AnchorFigure
      className={className}
      label={t("freeUntil", { date: until })}
      value={<MoneyValue value={free.amount} tone="auto" />}
      aside={
        free.perDay !== null &&
        t.rich("freePerDay", {
          days: free.days,
          amount: () => <MoneyValue value={free.perDay} />,
        })
      }
      help={
        <>
          {t("freeNote")}{" "}
          {free.nextIncome
            ? t.rich("freeNext", {
                name: free.nextIncome.name,
                date: day(free.nextIncome.date),
                amount: () => <MoneyValue value={free.nextIncome!.amount} />,
              })
            : t("freeNoIncome")}
        </>
      }
    >
      <ShareBar
        className="mt-3"
        parts={[
          { key: "amount", share: free.shares.amount, fill: "1" },
          ...parts.map(([key, , , fill]): SharePart => ({
            key,
            share: free.shares[key],
            fill,
          })),
        ]}
      />
      <Breakdown
        className="mt-2"
        items={[
          {
            key: "balance",
            label: t("freeBalance"),
            value: <MoneyValue value={free.balance} tone="auto" />,
            href: "/app/accounts",
          },
          ...parts.map(([key, label, href, fill]) => ({
            key,
            label: t(label),
            value: <MoneyValue value={free[key]} />,
            fill,
            minus: true,
            minusLabel: common("sum_minus"),
            href,
          })),
        ]}
      />
      {free.perDay === null && (
        <p className="mt-2 text-[13px] leading-5 text-danger">
          {t("freeNegative")}{" "}
          <Link
            href="/app/planning/projection"
            className="font-medium text-primary hover:underline"
          >
            {t("freeProjection")}
          </Link>
        </p>
      )}
    </AnchorFigure>
  );
}
