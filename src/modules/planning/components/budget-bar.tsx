"use client";
import { useTranslations } from "next-intl";
import {
  ShareBar,
  ShareMark,
  type ShareFill,
} from "@/components/financial/share-bar";
import { Masked } from "@/components/ui/meter";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { BudgetMonth, BudgetState } from "../domain/budget";

const fills: Record<BudgetState, ShareFill> = {
  ok: "2",
  alert: "warning",
  over: "danger",
};

/** One limit in one bar: solid is spent, hatched is expected, and the empty end is what is left. */
export function BudgetBar({
  name,
  state,
  percent,
  shares,
  cap,
  exceeded,
  size,
  className,
}: {
  name: string;
  state: BudgetState;
  percent: number;
  shares: { realized: number; committed: number };
  size?: "sm" | "md" | "lg";
  className?: string;
} & Pick<BudgetMonth, "cap" | "exceeded">) {
  const t = useTranslations("Planning");
  return (
    <div className={className}>
      <ShareBar
        size={size}
        parts={[
          { key: "realized", share: shares.realized, fill: fills[state] },
          {
            key: "committed",
            share: shares.committed,
            fill: fills[state],
            planned: true,
          },
        ]}
      />
      <span className="sr-only">
        {t("usage", { name })}: <Masked>{percent}%</Masked>
        {exceeded !== null && (
          <>
            {" "}
            (<MoneyValue value={exceeded} /> {t("overOf")}{" "}
            <MoneyValue value={cap} />)
          </>
        )}
      </span>
    </div>
  );
}

type Left = Pick<BudgetMonth, "available" | "cap" | "exceeded">;

/** What is left of a limit or, past it, how far past: never a negative amount "available". */
export function BudgetLeft({
  result,
  className,
}: {
  result: Pick<Left, "available" | "exceeded">;
  className?: string;
}) {
  return (
    <MoneyValue
      value={result.exceeded ?? result.available}
      tone={result.exceeded === null ? "auto" : "danger"}
      className={className}
    />
  );
}

/** The words after `BudgetLeft`: "available of" or "over limit of", and the limit. */
export function BudgetLeftOf({
  result,
}: {
  result: Pick<Left, "cap" | "exceeded">;
}) {
  const t = useTranslations("Planning");
  return (
    <>
      {t(result.exceeded === null ? "availableOf" : "overOf")}{" "}
      <MoneyValue value={result.cap} />
    </>
  );
}

/** `BudgetLeft` for a list line, where only being past the limit needs a word. */
export function BudgetLeftShort({
  result,
}: {
  result: Pick<Left, "available" | "exceeded">;
}) {
  const t = useTranslations("Planning");
  return (
    <span className="shrink-0 whitespace-nowrap">
      <BudgetLeft result={result} className="font-medium" />
      {result.exceeded !== null && ` ${t("overShort")}`}
    </span>
  );
}

const isZero = (value: string) => /^-?0+(\.0+)?$/.test(value);

/** The written side of the bar. What is expected only appears when there is something expected. */
export function BudgetParts({
  state,
  result,
  className,
}: {
  state: BudgetState;
  result: { realized: string; committed: string };
  className?: string;
}) {
  const t = useTranslations("Planning");
  const parts = [
    ["realized", false],
    ...(isZero(result.committed) ? [] : [["committed", true] as const]),
  ] as const;
  return (
    <ul
      className={cn(
        "flex flex-wrap gap-x-4 gap-y-0.5 text-[13px] leading-5 text-muted-foreground",
        className,
      )}
    >
      {parts.map(([key, planned]) => (
        <li key={key} className="flex items-center gap-1.5">
          <ShareMark fill={fills[state]} planned={planned} />
          <span>
            <MoneyValue
              value={result[key]}
              className="font-medium text-foreground"
            />{" "}
            {t(`part_${key}`)}
          </span>
        </li>
      ))}
    </ul>
  );
}
