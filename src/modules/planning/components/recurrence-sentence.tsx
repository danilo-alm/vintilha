"use client";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { Values } from "@/components/forms/fields";
import { useRecordDay } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";
import type { RecurrenceUnit } from "../domain/recurrence";
import { intervalOf } from "../read-models/recurrence-answers";

/**
 * What repeats, as a sentence that completes itself: each answer is a gap in it, and a tap on the
 * gap opens its question. The sentence is one message in each language, never joined from pieces.
 */
export function RecurrenceSentence({
  values,
  step,
  pending,
  accounts,
  open,
}: {
  values: Values;
  step: string;
  pending: boolean;
  accounts: { id: string; nickname: string }[];
  open: (step: string) => void;
}) {
  const t = useTranslations("Recurrence");
  const day = useRecordDay();
  const go = (target: string) => {
    if (!pending && step !== target) open(target);
  };
  const gap = (
    target: string,
    name: string,
    filled: ReactNode,
    empty: string,
    /** Names are free text and may break; the rest is short and reads better whole. */
    whole = true,
  ) => (
    // A <button> is a box of its own: a long answer would break the line around it.
    <span
      role="button"
      tabIndex={pending ? -1 : 0}
      aria-disabled={pending || undefined}
      aria-current={step === target ? "step" : undefined}
      onClick={() => go(target)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        go(target);
      }}
      className={cn(
        "cursor-pointer rounded-md box-decoration-clone py-1 font-semibold underline decoration-dotted decoration-1 underline-offset-4 transition-colors [overflow-wrap:anywhere] hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
        whole && "whitespace-nowrap",
        filled ? "text-primary" : "text-muted-foreground",
        step === target && "bg-primary-soft",
      )}
    >
      <span className="sr-only">{name}: </span>
      {filled || empty}
    </span>
  );
  const amount = positiveAmount(String(values.amount));
  const interval = intervalOf(values);
  return (
    <p className="mb-5 text-lg leading-9">
      {t.rich(
        `sentence_${values.kind as "income" | "expense"}_${values.amountType as "fixed" | "estimated"}`,
        {
          kind: (text) => gap("kind", t("kindLine"), text, ""),
          name: () =>
            gap(
              "what",
              t("nameLine"),
              String(values.name).trim(),
              t("noName"),
              false,
            ),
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
              "what",
              t("amountLine"),
              amount && <MoneyValue value={amount} />,
              t("noAmount"),
            ),
          start: () =>
            gap(
              "startDate",
              t("startLine"),
              !!values.startDate && day(String(values.startDate)),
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
