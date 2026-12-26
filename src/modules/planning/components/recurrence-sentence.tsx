"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useRecordDay } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";
import type { RecurrenceUnit } from "../domain/recurrence";
import {
  intervalOf,
  type RecurrencePart,
} from "../read-models/recurrence-answers";

/**
 * What repeats, as a sentence that completes itself: each answer is a gap in it, and a tap on the
 * gap opens it below. The sentence is one message in each language, never joined from pieces.
 */
export function RecurrenceSentence({
  values,
  part,
  disabled,
  accounts,
  open,
}: {
  values: Readonly<Record<string, string>>;
  part: RecurrencePart | null;
  disabled: boolean;
  accounts: readonly { id: string; nickname: string }[];
  open: (part: RecurrencePart) => void;
}) {
  const t = useTranslations("Recurrence");
  const day = useRecordDay();
  const gap = (
    target: RecurrencePart,
    name: string,
    filled: ReactNode,
    empty: string,
    /** Names are free text and may break; the rest is short and reads better whole. */
    whole = true,
  ) => (
    // A <button> is a box of its own: a long answer would break the line around it.
    <span
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      aria-expanded={part === target}
      onClick={() => !disabled && open(target)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!disabled) open(target);
      }}
      className={cn(
        "cursor-pointer rounded-[5px] border-b-2 border-primary box-decoration-clone px-1 font-semibold transition-colors [overflow-wrap:anywhere] hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
        whole && "whitespace-nowrap",
        filled ? "text-primary" : "text-muted-foreground",
        part === target && "bg-primary-soft",
      )}
    >
      <span className="sr-only">{name}: </span>
      {filled || empty}
    </span>
  );
  const amount = positiveAmount(values.amount!);
  const interval = intervalOf(values);
  const monthly = values.unit === "month" && !!values.startDate;
  return (
    <p className="text-lg leading-9 font-medium sm:text-[21px]">
      {t.rich(
        `sentence_${values.kind as "income" | "expense"}_${values.amountType as "fixed" | "estimated"}`,
        {
          monthly: String(monthly),
          kind: (text) => gap("kind", t("kindLine"), text, ""),
          name: () =>
            gap("name", t("nameLine"), values.name!.trim(), t("noName"), false),
          cadence: () =>
            gap(
              "cadence",
              t("cadenceLine"),
              interval > 0 &&
                t(`cadence_${values.unit as RecurrenceUnit}`, {
                  count: interval,
                }),
              t("noCadence"),
            ),
          amount: () =>
            gap(
              "amount",
              t("amountLine"),
              amount && <MoneyValue value={amount} />,
              t("noAmount"),
            ),
          start: () =>
            gap(
              "startDate",
              t("startLine"),
              monthly
                ? String(Number(values.startDate!.slice(8)))
                : !!values.startDate && day(values.startDate),
              t("noStart"),
            ),
          account: () =>
            gap(
              "accountId",
              t("accountLine"),
              accounts.find(({ id }) => id === values.accountId)?.nickname,
              t("noAccount"),
              false,
            ),
        },
      )}
    </p>
  );
}
