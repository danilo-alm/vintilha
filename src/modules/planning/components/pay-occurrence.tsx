"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import {
  answerLines,
  MenuLine,
  PillLine,
} from "@/components/forms/answer-lines";
import { BigMoney } from "@/components/forms/big-money";
import { OneScreenForm } from "@/components/forms/one-screen-form";
import { DateField } from "@/components/ui/date-field";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { Notice } from "@/components/ui/notice";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import {
  accountOptions,
  type PayAccount,
} from "@/modules/cards/components/pay-accounts";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { useMutation } from "@/modules/transactions/components/mutation";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";
import { positiveAmount } from "@/modules/transactions/read-models/amounts";

/** What was paid or received of one date of a series: usually that amount, today or on its date. */
export function PayOccurrence({
  recurrenceId,
  name,
  icon,
  kind,
  date,
  effectiveDate,
  today,
  amount,
  estimated,
  accountId,
  accounts,
  candidates,
}: {
  recurrenceId: string;
  name: string;
  icon: LabelIconKey | "uncategorized";
  kind: "income" | "expense";
  /** Date of the series, which names the occurrence. */
  date: string;
  /** Day on which the money moves. */
  effectiveDate: string;
  today: string;
  amount: string;
  estimated: boolean;
  accountId: string;
  accounts: readonly PayAccount[];
  /** There is a transaction that may already be this payment. */
  candidates: boolean;
}) {
  const t = useTranslations("Plans");
  const cards = useTranslations("Cards");
  const x = useTranslations("PlanningExtras");
  const planning = useTranslations("Planning");
  const router = useRouter();
  const format = useFormatter();
  const dialog = useFormDialog();
  const { pending, error, send } = useMutation();
  const [requestId] = useState(() => crypto.randomUUID());
  // A future bill paid in advance left the account today, not on its due date.
  const [paidOn, setPaidOn] = useState(
    effectiveDate <= today ? effectiveDate : today,
  );
  const [typing, setTyping] = useState(false);
  const [value, setValue] = useState(amount);
  const [account, setAccount] = useState(
    accounts.find(({ id }) => id === accountId)?.id ?? accounts[0]!.id,
  );
  const [refused, setRefused] = useState(false);
  const income = kind === "income";
  const paid = positiveAmount(value);
  const quick = [today, ...(effectiveDate !== today ? [effectiveDate] : [])];
  const save = async (form: HTMLFormElement) => {
    if (!paid || !paidOn) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    const saved = await send(
      `/api/planning/recurrences/${recurrenceId}/pay`,
      "POST",
      { requestId, date, paidOn, amount: paid, accountId: account },
    );
    if (!saved) return;
    if (dialog) dialog.complete(planning("saved"));
    else notify(planning("saved"));
    router.refresh();
  };
  return (
    <OneScreenForm
      legend={x(income ? "markReceived" : "markPaid")}
      submitLabel={x(income ? "markReceived" : "markPaid")}
      pending={pending}
      error={error}
      reviewHref="/app/planning/agenda"
      onSubmit={(form) => void save(form)}
    >
      <div className="flex items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-subtle">
          <LabelIcon icon={icon} className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[15px] leading-5 font-semibold [overflow-wrap:anywhere]">
            {name}
          </p>
          <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
            {t(income ? "expectedOn" : "dueOn", {
              date: format.dateTime(new Date(`${date}T12:00:00Z`), {
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              }),
            })}
          </p>
        </div>
      </div>
      {candidates && (
        <Notice tone="warning" role="note">
          {x("payCandidates")}
        </Notice>
      )}
      <Field
        label={t(income ? "receivedQuestion" : "paidQuestion")}
        hint={estimated ? x("payEstimated") : undefined}
        error={refused && !paid && cards("amountError")}
      >
        <BigMoney
          currency="BRL"
          value={value}
          onValueChange={setValue}
          autoComplete="off"
        />
      </Field>
      <PillLine
        name="paidOn"
        label={cards("payWhen")}
        quick={[...quick, "other"]}
        options={[
          { value: today, label: cards("payToday") },
          ...(effectiveDate !== today
            ? [
                {
                  value: effectiveDate,
                  label: income ? t("onDate") : cards("payOnDue"),
                },
              ]
            : []),
          { value: "other", label: cards("payOther") },
        ]}
        value={typing || !quick.includes(paidOn) ? "other" : paidOn}
        more={cards("payOther")}
        onChoose={(chosen) => {
          setTyping(chosen === "other");
          if (chosen !== "other") setPaidOn(chosen);
        }}
      />
      {typing && (
        <Field
          label={x(income ? "receivedOn" : "paidOn")}
          error={refused && !paidOn && cards("dateError")}
        >
          <DateField
            value={paidOn}
            onChange={(event) => setPaidOn(event.target.value)}
          />
        </Field>
      )}
      <ul className={answerLines}>
        <MenuLine
          name="accountId"
          wide
          label={income ? t("arrivedIn") : cards("payFrom")}
          options={accountOptions(accounts)}
          value={account}
          onChoose={setAccount}
        />
      </ul>
      <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
        {t("payEffect")}
      </p>
    </OneScreenForm>
  );
}
