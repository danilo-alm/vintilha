"use client";
import { useTranslations } from "next-intl";
import { ShareBar, ShareMark } from "@/components/financial/share-bar";
import { Masked } from "@/components/ui/meter";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { BudgetMonth, BudgetState } from "../domain/budget";

/**
 * One limit in one bar: solid is spent, outlined is expected, and the empty end is what is left.
 * Past the limit, a mark shows where it was and red is how far beyond.
 */
export function BudgetBar({
  name,
  state,
  percent,
  shares,
  cap,
  exceeded,
  size,
  marker,
  className,
}: {
  name: string;
  state: BudgetState;
  percent: number;
  shares: { realized: number; committed: number; limit: number };
  size?: "sm" | "md" | "lg" | "xl";
  /** Today within the month, in percent. */
  marker?: number;
  className?: string;
} & Pick<BudgetMonth, "cap" | "exceeded">) {
  const t = useTranslations("Planning");
  return (
    <div className={className}>
      <ShareBar
        size={size}
        marker={state === "over" ? shares.limit : marker}
        parts={
          state === "over"
            ? [
                { key: "within", share: shares.limit, fill: "trail" },
                { key: "beyond", share: 100 - shares.limit, fill: "danger" },
              ]
            : [
                { key: "realized", share: shares.realized, fill: "trail" },
                {
                  key: "committed",
                  share: shares.committed,
                  fill: "trail",
                  planned: true,
                },
              ]
        }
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

const isZero = (value: string) => /^-?0+(\.0+)?$/.test(value);

/** What is left in words, for a list line: "restam R$ 119,30", "nada gasto" or "R$ 19,17 além". */
export function BudgetLeftText({
  result,
  className,
}: {
  result: Pick<Left, "available" | "exceeded"> & { projected?: string };
  className?: string;
}) {
  const t = useTranslations("Planning");
  const over = result.exceeded !== null;
  const untouched = result.projected !== undefined && isZero(result.projected);
  return (
    <span
      className={cn(
        "shrink-0 text-sm leading-5 whitespace-nowrap",
        over ? "font-semibold" : "text-muted-foreground",
        className,
        over && "text-danger",
      )}
    >
      {untouched
        ? t("budgetUntouched")
        : t.rich(over ? "budgetBeyond" : "budgetRemaining", {
            amount: () => (
              <MoneyValue value={result.exceeded ?? result.available} />
            ),
          })}
    </span>
  );
}

/** The written side of the bar. What is expected only appears when there is something expected. */
export function BudgetParts({
  result,
  className,
}: {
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
          <ShareMark fill="trail" planned={planned} />
          <span>
            <MoneyValue value={result[key]} /> {t(`part_${key}`)}
          </span>
        </li>
      ))}
    </ul>
  );
}
