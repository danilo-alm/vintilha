"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  answerLines,
  DayLine,
  InputLine,
  PillLine,
} from "@/components/forms/answer-lines";
import { BigDecimal } from "@/components/forms/big-money";
import { useFormDraft } from "@/components/forms/use-form-draft";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { FormFooter } from "@/components/ui/form-footer";
import { useRateEffect } from "@/lib/entity-selectors";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import { useHydrated } from "@/lib/use-hydrated";
import { findInstitution } from "@/modules/institutions/catalog";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  currencies,
  presentationCurrency,
  type CurrencyCode,
} from "../domain/fx";
import { rateDetailsOf, rateProblems } from "../read-models/rate-answers";
import { currencyLabel } from "./format";

const quick = ["USD", "EUR", "GBP"];

/** BRL for one unit of the currency. Informing the same currency and date replaces the rate. */
export function RateForm({
  today,
  initialCurrency,
  offered = currencies,
}: {
  today: string;
  initialCurrency?: string;
  /** Currencies in question where the form opens; one alone is not asked. */
  offered?: readonly string[];
}) {
  const t = useTranslations("Exchange");
  const locale = useLocale();
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const { pending, error, create } = useMutation();
  const [requestId] = useState(() => crypto.randomUUID());
  const options = offered.filter((code) => code !== presentationCurrency);
  const {
    values: answers,
    change,
    finish,
  } = useFormDraft(`rate-${initialCurrency ?? ""}`, {
    currency:
      options.find((code) => code === initialCurrency) ?? options[0] ?? "USD",
    rate: "",
    date: today,
    source: "",
  });
  const [refused, setRefused] = useState(false);
  const details = rateDetailsOf(answers, t("manual"));
  const refusals = rateProblems(details);
  const problems = refused ? refusals : [];
  const effect = useRateEffect(
    refusals.length
      ? null
      : {
          currency: answers.currency as CurrencyCode,
          date: details.date,
          rate: details.rate,
        },
  );
  const unit = t("unit", { code: answers.currency });
  const save = async (form: HTMLFormElement) => {
    if (refusals.length) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    if (!(await create("/api/ledger/rates", details, requestId))) return;
    finish();
    if (dialog) dialog.complete(t("saved"));
    else notify(t("saved"));
    // Opened from a "?currency=" link: a reload should not reopen the form.
    if (dialog && !dialog.preserveRoute)
      (dialog.leave ?? router.push)("/app/accounts/rates");
    router.refresh();
  };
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
        className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
      >
        <legend className="sr-only">{t("setRate")}</legend>
        {options.length > 1 && (
          <PillLine
            name="currency"
            label={t("currency")}
            quick={quick.filter((code) => options.includes(code))}
            options={options.map((code) => ({
              value: code,
              label: quick.includes(code)
                ? t("name", { code })
                : currencyLabel(code, locale),
            }))}
            value={answers.currency}
            more={t("otherCurrency")}
            onChoose={(currency) => change({ currency })}
          />
        )}
        <Field
          label={t("howMuch", { unit })}
          error={problems.includes("rate") && t("rateError")}
        >
          <BigDecimal
            currency={presentationCurrency}
            maxLength={24}
            value={answers.rate}
            onChange={(event) => change({ rate: event.target.value })}
          />
        </Field>
        <ul className={answerLines}>
          <DayLine
            name="date"
            label={t("from")}
            today={today}
            value={answers.date}
            error={problems.includes("date") && t("date")}
            onChange={(date) => change({ date })}
          />
          <InputLine
            label={t("source")}
            help={t("sourceHint")}
            placeholder={t("sourceEmpty")}
            maxLength={120}
            value={answers.source}
            onChange={(event) => change({ source: event.target.value })}
          />
        </ul>
        {effect.length > 0 && (
          <ul className="grid gap-2 rounded-xl bg-subtle px-3.5 py-3">
            {effect.map(({ account, from, to }) => {
              const bank = findInstitution(account.institutionId);
              return (
                <li
                  key={account.id}
                  className="flex items-start gap-2.5 text-sm leading-5"
                >
                  <InstitutionMark
                    size="xs"
                    accent={bank?.accent}
                    secondaryAccent={bank?.secondaryAccent}
                    logo={bank?.logo}
                  />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    {from === null
                      ? t.rich("effectNew", {
                          name: account.nickname,
                          to: () => <MoneyValue value={to} />,
                        })
                      : t.rich("effect", {
                          name: account.nickname,
                          from: () => <MoneyValue value={from} />,
                          to: () => <MoneyValue value={to} />,
                        })}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>
      <div className="mt-3 empty:hidden">
        <MutationError error={error} reviewHref="/app/accounts/rates" />
      </div>
      <FormFooter>
        <Button
          type="submit"
          className="max-sm:grow"
          disabled={!ready || pending}
          aria-busy={pending}
        >
          {t(pending ? "saving" : "save")}
        </Button>
      </FormFooter>
    </form>
  );
}
