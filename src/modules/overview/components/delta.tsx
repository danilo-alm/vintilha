"use client";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowDownRight, ArrowUpRight, Equal } from "lucide-react";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";

/**
 * Change against the reference period. Direction and percentage reveal private amounts, so hiding
 * values keeps only the masked amount. `rising` says how to read an increase.
 */
export function Delta({
  change,
  rising,
}: {
  change: { amount: string; percent: string | null } | null;
  rising: "good" | "bad";
}) {
  const t = useTranslations("OverviewExtras");
  const format = useFormatter();
  const { hidden } = useFinancialPrivacy();
  if (!change) return null;
  const zero = /^-?0+(\.0+)?$/.test(change.amount);
  const falling = change.amount.startsWith("-");
  const amount = falling ? change.amount.slice(1) : change.amount;
  if (hidden)
    return (
      <span className="text-muted-foreground">
        <span className="sr-only">{t("comparedTo")} </span>
        <MoneyValue value={amount} />
      </span>
    );
  if (zero)
    return (
      <span className="inline-flex items-center gap-1 text-muted-foreground">
        <Equal aria-hidden="true" className="size-3 shrink-0" />
        {t("deltaSame")}
      </span>
    );
  const Icon = falling ? ArrowDownRight : ArrowUpRight;
  const good = falling ? rising === "bad" : rising === "good";
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1 text-muted-foreground">
      <Icon
        aria-hidden="true"
        className={cn(
          "size-3.5 shrink-0",
          good ? "text-success" : "text-danger",
        )}
      />
      <span className="sr-only">{t(falling ? "deltaDown" : "deltaUp")} </span>
      <MoneyValue value={amount} className="font-medium text-foreground" />
      {change.percent !== null && (
        <span className="tabular-nums">
          (
          {format.number(Math.abs(Number(change.percent)) / 100, {
            style: "percent",
            maximumFractionDigits: 1,
          })}
          )
        </span>
      )}
    </span>
  );
}
