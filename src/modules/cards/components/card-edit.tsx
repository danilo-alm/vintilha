"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  answerLines,
  InputLine,
  MenuLine,
} from "@/components/forms/answer-lines";
import { useFormDraft } from "@/components/forms/use-form-draft";
import { institutionOptions } from "@/components/financial/institution-choices";
import { Button } from "@/components/ui/button";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { FormFooter } from "@/components/ui/form-footer";
import { MoneyInput } from "@/components/ui/money-input";
import { todayInBrazil } from "@/lib/brazil-date";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import { useHydrated } from "@/lib/use-hydrated";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { cardBrands, currentCycle, type Card } from "../domain/card";
import {
  answersOfCard,
  cardDetailsOf,
  cardProblems,
  otherBank,
} from "../read-models/card-answers";
import { StatementDays } from "./card-fields";
import { useCardMessage } from "./card-message";
import { accountOptions, type PayAccount } from "./pay-accounts";
import { useTermsPreview } from "./terms-preview";
import { TermsReview } from "./terms-review";

/** Everything the card says about itself, changed and saved at once. */
export function CardEdit({
  card,
  accounts,
  cycles = [],
  today = todayInBrazil(),
}: {
  card: Omit<Card, "connectionReference" | "connectionImports">;
  accounts: readonly PayAccount[];
  /** Known invoices of the card, offered as the starting point of new closing or due days. */
  cycles?: readonly string[];
  today?: string;
}) {
  const t = useTranslations("Cards");
  const extras = useTranslations("CardsExtras");
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const message = useCardMessage();
  const { pending, error, send } = useMutation();
  const {
    values: answers,
    change,
    finish,
  } = useFormDraft(`card-${card.id}`, answersOfCard(card));
  const [refused, setRefused] = useState(false);
  const details = cardDetailsOf(answers, "");
  const refusals = cardProblems(details);
  const problems = refused ? refusals : [];
  const errorOf = (field: string) =>
    problems.includes(field) && message(field, answers);

  const current = currentCycle(card, today);
  const [chosenCycle, setFromCycle] = useState<string | null>(null);
  const fromCycle = chosenCycle ?? current;
  // New days, once both are valid: their effect on each statement is shown before saving.
  const newDays =
    refusals.includes("closingDay") ||
    refusals.includes("dueDay") ||
    (details.closingDay === card.closingDay && details.dueDay === card.dueDay)
      ? null
      : {
          closingDay: details.closingDay,
          dueDay: details.dueDay,
          fromCycle,
        };
  const preview = useTermsPreview(card.id, newDays);

  const save = async (form: HTMLFormElement) => {
    if (refusals.length || (newDays && !preview.invoices)) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    const saved = await send(`/api/cards/${card.id}`, "PATCH", {
      action: "edit",
      version: card.version,
      details,
      ...(newDays && { effectiveFromCycle: fromCycle }),
    });
    if (!saved) return;
    finish();
    if (dialog) dialog.complete(t("saved"));
    else notify(t("saved"));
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
        <legend className="sr-only">{t("edit")}</legend>
        <StatementDays
          effect={false}
          answers={answers}
          today={today}
          errorOf={errorOf}
          onChange={change}
        />
        {newDays && (
          <TermsReview
            cycles={cycles}
            current={current}
            fromCycle={fromCycle}
            onFromCycle={setFromCycle}
            invoices={preview.invoices}
            failed={preview.failed}
            retry={preview.retry}
            blocked={refused}
          />
        )}
        <ul className={answerLines}>
          <MenuLine
            name="bank"
            label={t("bankLine")}
            options={[
              { value: otherBank, label: t("noInstitution") },
              ...institutionOptions(),
            ]}
            value={answers.bank}
            onChoose={(bank) => change({ bank })}
          />
          <InputLine label={t("limitLine")} error={errorOf("creditLimit")}>
            <MoneyInput
              currency="BRL"
              autoComplete="off"
              aria-invalid={problems.includes("creditLimit") || undefined}
              value={answers.creditLimit}
              onValueChange={(creditLimit) => change({ creditLimit })}
              className="-my-3 w-fit max-w-full border-0 bg-transparent font-medium @min-[34rem]:ms-auto [&>span:first-child]:ps-0"
              inputClassName="[field-sizing:content] ps-1.5 pe-0"
            />
          </InputLine>
          <InputLine
            label={t("endingLine")}
            help={t("last4Hint")}
            placeholder={t("notInformed")}
            inputMode="numeric"
            maxLength={4}
            value={answers.last4}
            error={errorOf("last4")}
            onChange={(event) => change({ last4: event.target.value })}
          />
          <MenuLine
            name="payAccountId"
            label={t("payWith")}
            options={[
              { value: "", label: t("notInformed") },
              ...accountOptions(accounts),
            ]}
            value={answers.payAccountId}
            onChoose={(payAccountId) => change({ payAccountId })}
          />
          <InputLine
            label={t("productLine")}
            placeholder={t("notInformed")}
            maxLength={80}
            value={answers.product}
            onChange={(event) => change({ product: event.target.value })}
          />
          <MenuLine
            name="brand"
            label={t("brandLine")}
            options={[
              { value: "", label: t("brandUnknown") },
              ...cardBrands.map((brand) => ({
                value: brand,
                label: extras(`brand_${brand}`),
              })),
            ]}
            value={answers.brand}
            onChoose={(brand) => change({ brand })}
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
          {t(pending ? "saving" : "save")}
        </Button>
      </FormFooter>
    </form>
  );
}
