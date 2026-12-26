"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MenuLine } from "@/components/forms/answer-lines";
import { StepFrame } from "@/components/forms/step-frame";
import { useStepFlow } from "@/components/forms/use-step-flow";
import {
  everydayName,
  placeChoice,
} from "@/components/financial/institution-choices";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { InstitutionQuestion } from "@/components/financial/institution-question";
import { BankIcon, CardsIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { FormFooter } from "@/components/ui/form-footer";
import { HelpPopover } from "@/components/ui/help-popover";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { todayInBrazil } from "@/lib/brazil-date";
import { useNicknames } from "@/lib/entity-selectors";
import { freeName } from "@/modules/common/domain/free-name";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { useHydrated } from "@/lib/use-hydrated";
import { findInstitution } from "@/modules/institutions/catalog";
import { institutionsForCard } from "@/modules/institutions/suggestions";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import {
  cardSteps,
  newCardAnswers,
  newCardOf,
  newCardProblems,
  otherBank,
} from "../read-models/card-answers";
import { StatementDays, useCardMessage } from "./card-fields";
import { accountOptions, type PayAccount } from "./pay-accounts";

/** The bank everyone knows by its logo, and then what the bill says, in one screen. */
export function CardCreate({
  accounts,
  today = todayInBrazil(),
}: {
  /** The active ones: they pay the bill, and their banks are the suggested ones. */
  accounts: readonly PayAccount[];
  today?: string;
}) {
  const t = useTranslations("Cards");
  const steps = useTranslations("Steps");
  const bankT = useTranslations("BankChoice");
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const message = useCardMessage();
  const { pending, error, create } = useMutation();
  const [refused, setRefused] = useState(false);
  const taken = useNicknames("cards.cards");
  const flow = useStepFlow({
    name: "card",
    steps: cardSteps,
    initial: newCardAnswers,
    counted: true,
    footer: true,
  });
  const answers = flow.values;
  const institution = findInstitution(answers.bank);
  const suggestedFor = (id: string) => {
    const bank = findInstitution(id);
    return bank
      ? freeName([t("suggestedName", { bank: everydayName(bank) })], taken)
      : "";
  };

  if (flow.step === "bank")
    return (
      <StepFrame flow={flow} title={t("bankQuestion")}>
        <fieldset disabled={!ready} className="contents">
          <InstitutionQuestion
            label={t("bankQuestion")}
            value={answers.bank}
            suggested={institutionsForCard(accounts)}
            other={placeChoice(otherBank, bankT("notListed"), BankIcon)}
            onChoose={(bank) =>
              flow.answer({
                bank,
                // The suggestion is only a start: a name already written stays.
                ...((!answers.nickname ||
                  answers.nickname === suggestedFor(answers.bank)) && {
                  nickname: suggestedFor(bank),
                }),
              })
            }
          />
        </fieldset>
      </StepFrame>
    );

  const details = newCardOf(answers, "", t("openInvoiceName"));
  const problems = refused ? newCardProblems(details) : [];
  const errorOf = (field: string) =>
    problems.includes(field) && message(field, answers);
  const save = async (form: HTMLFormElement) => {
    if (newCardProblems(details).length) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    const created = await create("/api/cards", details, flow.requestId);
    if (!created) return;
    flow.finish();
    dialog?.complete(t("saved"));
    if (!dialog?.preserveRoute)
      (dialog?.leave ?? router.push)(
        `/app/cards/${created.card?.id ?? flow.requestId}`,
      );
    router.refresh();
  };
  return (
    <StepFrame
      flow={flow}
      title={institution ? everydayName(institution) : bankT("notListed")}
      note={t("bankChosen")}
      mark={
        <InstitutionMark
          accent={institution?.accent}
          secondaryAccent={institution?.secondaryAccent}
          logo={institution?.logo}
          icon={CardsIcon}
        />
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save(event.currentTarget);
        }}
      >
        <fieldset
          disabled={!ready || pending}
          className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4"
        >
          <legend className="sr-only">{t("new")}</legend>
          <StatementDays
            answers={answers}
            today={today}
            errorOf={errorOf}
            onChange={flow.change}
          />
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-x-6 gap-y-2 @min-[34rem]:grid-cols-2">
            <div className="grid grid-cols-2 items-start gap-x-3">
              <Field
                label={t("limitLine")}
                hint={t("optional")}
                help={
                  <HelpPopover label={t("limitLine")}>
                    {t("limitNote")}
                  </HelpPopover>
                }
                error={errorOf("creditLimit")}
              >
                <MoneyInput
                  currency="BRL"
                  value={answers.creditLimit}
                  onValueChange={(creditLimit) => flow.change({ creditLimit })}
                  autoComplete="off"
                />
              </Field>
              <Field
                label={t("endingLine")}
                hint={t("optional")}
                help={
                  <HelpPopover label={t("endingLine")}>
                    {t("last4Hint")}
                  </HelpPopover>
                }
                error={errorOf("last4")}
              >
                <Input
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  value={answers.last4}
                  onChange={(event) =>
                    flow.change({ last4: event.target.value })
                  }
                />
              </Field>
              <Field
                className="col-span-2 mt-2"
                label={t("openInvoice")}
                hint={t("optional")}
                help={
                  <HelpPopover label={t("openInvoice")}>
                    {t("openInvoiceNote")}
                  </HelpPopover>
                }
                error={errorOf("openInvoice")}
              >
                <MoneyInput
                  currency="BRL"
                  value={answers.openInvoice}
                  onValueChange={(openInvoice) => flow.change({ openInvoice })}
                  autoComplete="off"
                />
              </Field>
            </div>
            {accounts.length > 0 && (
              <ul className="-mx-2 min-w-0 @min-[34rem]:mt-5">
                <MenuLine
                  name="payAccountId"
                  label={t("payWith")}
                  options={[
                    { value: "", label: t("notInformed") },
                    ...accountOptions(accounts),
                  ]}
                  value={answers.payAccountId}
                  onChoose={(payAccountId) => flow.change({ payAccountId })}
                />
              </ul>
            )}
          </div>
        </fieldset>
        <div className="mt-3 empty:hidden">
          <MutationError error={error} reviewHref="/app/cards" />
        </div>
        <FormFooter>
          <Button variant="soft" disabled={pending} onClick={() => flow.back()}>
            {steps("backShort")}
          </Button>
          <Button
            type="submit"
            className="max-sm:grow"
            disabled={!ready || pending}
            aria-busy={pending}
          >
            {t(pending ? "saving" : "create")}
          </Button>
        </FormFooter>
      </form>
    </StepFrame>
  );
}
