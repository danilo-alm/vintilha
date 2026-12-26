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
import { InstitutionMark } from "@/components/financial/institution-identity";
import { CardsIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { FormFooter } from "@/components/ui/form-footer";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import { useDayMonth } from "@/lib/use-day-month";
import { useHydrated } from "@/lib/use-hydrated";
import { findInstitution } from "@/modules/institutions/catalog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import type { Card, Invoice } from "../domain/card";
import { accountOptions, type PayAccount } from "./pay-accounts";

const payable = /^(?=.*[1-9])(0|[1-9]\d{0,11})(\.\d{1,2})?$/u;

/** What left the account to settle a statement: all of it, today, from the usual account. */
export function PaymentForm({
  card,
  invoice,
  accounts,
  today,
}: {
  card: Pick<Card, "id" | "nickname" | "institutionId" | "payAccountId">;
  invoice: Pick<Invoice, "cycle" | "due" | "outstanding" | "status">;
  accounts: readonly PayAccount[];
  today: string;
}) {
  const t = useTranslations("Cards");
  const router = useRouter();
  const format = useFormatter();
  const day = useDayMonth();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const { pending, error, send } = useMutation();
  const [requestId] = useState(() => crypto.randomUUID());
  const [accountId, setAccountId] = useState(
    accounts.find((account) => account.id === card.payAccountId)?.id ??
      accounts[0]?.id ??
      "",
  );
  const [date, setDate] = useState(today);
  const [typing, setTyping] = useState(false);
  const [amount, setAmount] = useState(invoice.outstanding);
  const [refused, setRefused] = useState(false);
  const bank = findInstitution(card.institutionId);
  const normalized = normalizeAmount(amount);
  if (accounts.length === 0)
    return (
      <p className="text-[15px] leading-6 text-muted-foreground">
        {t("payNeedsAccount")}
      </p>
    );
  const save = async (form: HTMLFormElement) => {
    if (!payable.test(normalized) || !date) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    const saved = await send(`/api/cards/${card.id}/payments`, "POST", {
      requestId,
      cycle: invoice.cycle,
      accountId,
      date,
      amount: normalized,
      // Names the outflow in the ledger, in the person's language.
      description: t("payDescription", {
        month: format.dateTime(new Date(`${invoice.cycle}-15T12:00:00Z`), {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        }),
        card: card.nickname,
      }),
    });
    if (!saved) return;
    if (dialog) dialog.complete(t("paySaved"));
    else notify(t("paySaved"));
    router.refresh();
  };
  const quick = [today, ...(invoice.due > today ? [invoice.due] : [])];
  return (
    <form
      noValidate
      className="@container"
      onSubmit={(event) => {
        event.preventDefault();
        void save(event.currentTarget);
      }}
    >
      <fieldset
        disabled={!ready || pending}
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4.5"
      >
        <legend className="sr-only">{t("registerPayment")}</legend>
        <div className="flex items-center gap-2.5">
          <InstitutionMark
            accent={bank?.accent}
            secondaryAccent={bank?.secondaryAccent}
            logo={bank?.logo}
            icon={CardsIcon}
          />
          <div className="min-w-0">
            <p className="text-[15px] leading-5 font-semibold [overflow-wrap:anywhere]">
              {card.nickname}
            </p>
            <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
              {t("payState", {
                state: invoice.status,
                late: String(invoice.due < today),
                date: day(invoice.due),
              })}
            </p>
          </div>
        </div>
        <Field
          label={t("payQuestion")}
          error={refused && !payable.test(normalized) && t("amountError")}
        >
          <BigMoney
            currency="BRL"
            value={amount}
            onValueChange={setAmount}
            autoComplete="off"
          />
        </Field>
        <PillLine
          name="date"
          label={t("payWhen")}
          quick={[...quick, "other"]}
          options={[
            { value: today, label: t("payToday") },
            ...(invoice.due > today
              ? [{ value: invoice.due, label: t("payOnDue") }]
              : []),
            { value: "other", label: t("payOther") },
          ]}
          value={typing || !quick.includes(date) ? "other" : date}
          more={t("payOther")}
          onChoose={(chosen) => {
            setTyping(chosen === "other");
            if (chosen !== "other") setDate(chosen);
          }}
        />
        {typing && (
          <Field
            label={t("payDate")}
            error={refused && !date && t("dateError")}
          >
            <DateField
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
        )}
        <ul className={answerLines}>
          <MenuLine
            name="accountId"
            wide
            label={t("payFrom")}
            options={accountOptions(accounts)}
            value={accountId}
            onChoose={setAccountId}
          />
        </ul>
      </fieldset>
      <div className="mt-3 empty:hidden">
        <MutationError error={error} reviewHref={`/app/cards/${card.id}`} />
      </div>
      <FormFooter>
        <Button
          type="submit"
          className="max-sm:grow"
          disabled={!ready || pending}
          aria-busy={pending}
        >
          {t(pending ? "saving" : "pay")}
        </Button>
      </FormFooter>
    </form>
  );
}
