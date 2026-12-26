"use client";

import { useTranslations } from "next-intl";
import { StateDot } from "@/components/financial/state-dot";
import { Field } from "@/components/ui/field";
import { HelpPopover } from "@/components/ui/help-popover";
import { Input } from "@/components/ui/input";
import { useDayMonth } from "@/lib/use-day-month";
import { purchaseToday, type CardAnswers } from "../read-models/card-answers";

export function useCardMessage() {
  const t = useTranslations("Cards");
  return (field: string, { creditLimit }: Pick<CardAnswers, "creditLimit">) =>
    ({
      nickname: t("nicknameError"),
      last4: t("last4Error"),
      dueDay: t("dayError"),
      closingDay: t("dayError"),
      creditLimit: t(
        /[1-9]/u.test(creditLimit) ? "limitError" : "limitPositive",
      ),
    })[field] ?? t("nicknameError");
}

const validDay = (value: string) =>
  /^\d{1,2}$/u.test(value) && Number(value) >= 1 && Number(value) <= 31;

/** The name and the two days of the bill, with what they mean for a purchase made today. */
export function StatementDays({
  answers,
  today,
  effect = true,
  errorOf,
  onChange,
}: {
  answers: CardAnswers;
  today: string;
  /** Writes when a purchase of today is due. */
  effect?: boolean;
  errorOf: (field: string) => string | false;
  onChange: (patch: Partial<CardAnswers>) => void;
}) {
  const t = useTranslations("Cards");
  const day = useDayMonth();
  const dated =
    effect && validDay(answers.closingDay) && validDay(answers.dueDay)
      ? purchaseToday(
          {
            closingDay: Number(answers.closingDay),
            dueDay: Number(answers.dueDay),
          },
          today,
        )
      : null;
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-6 gap-y-4 @min-[34rem]:grid-cols-2">
        <Field label={t("nickname")} error={errorOf("nickname")}>
          <Input
            autoComplete="off"
            maxLength={80}
            value={answers.nickname}
            onChange={(event) => onChange({ nickname: event.target.value })}
          />
        </Field>
        <div className="grid grid-cols-2 items-start gap-x-3">
          {(["closingDay", "dueDay"] as const).map((field) => (
            <Field
              key={field}
              label={t(field === "closingDay" ? "closesOnDay" : "dueOnDay")}
              help={
                field === "closingDay" && (
                  <HelpPopover label={t("closesOnDay")}>
                    {t("dayHint")}
                  </HelpPopover>
                )
              }
              error={errorOf(field)}
            >
              <Input
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                value={answers[field]}
                onChange={(event) =>
                  onChange({
                    [field]: event.target.value.replace(/\D/gu, ""),
                  })
                }
              />
            </Field>
          ))}
        </div>
      </div>
      {dated && (
        <p className="flex items-center gap-2.5 rounded-lg bg-subtle px-3 py-2.5 text-sm leading-5">
          <StateDot state="plan" className="bg-transparent" />
          {t("purchasesUntil", {
            closing: day(dated.closing),
            due: day(dated.due),
          })}
        </p>
      )}
    </>
  );
}
