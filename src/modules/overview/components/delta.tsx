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
  partialOf,
}: {
  change: { amount: string; percent: string | null } | null;
  rising: "good" | "bad";
  /**
   * Name of the reference month while the current one is still running. The difference then says
   * more about what has not been paid yet than about the month, so the arrow has no color and there
   * is no percentage; the comparison with the same days is spoken.
   */
  partialOf?: string;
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
        <span className="sr-only">
          {partialOf ? t("partialSame", { month: partialOf }) : t("deltaSame")}
        </span>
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
          !partialOf && (good ? "text-success" : "text-danger"),
        )}
      />
      <span className="sr-only">{t(falling ? "deltaDown" : "deltaUp")} </span>
      <MoneyValue
        value={amount}
        className={partialOf ? undefined : "font-medium text-foreground"}
      />
      {partialOf && (
        <span className="sr-only">
          {" "}
          {t("partialThan", { month: partialOf })}
        </span>
      )}
      {!partialOf && change.percent !== null && (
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
