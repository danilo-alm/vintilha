"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import {
  answerLines,
  DayLine,
  InputLine,
  MenuLine,
} from "@/components/forms/answer-lines";
import { BigMoney } from "@/components/forms/big-money";
import { ChoiceRows } from "@/components/forms/choices";
import { StepFrame } from "@/components/forms/step-frame";
import { useStepFlow } from "@/components/forms/use-step-flow";
import {
  everydayName,
  placeChoice,
} from "@/components/financial/institution-choices";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { InstitutionQuestion } from "@/components/financial/institution-question";
import { CashIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { FormFooter } from "@/components/ui/form-footer";
import { HelpPopover } from "@/components/ui/help-popover";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { todayInBrazil } from "@/lib/brazil-date";
import { confirmWrite } from "@/lib/confirmed-write";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { useHydrated } from "@/lib/use-hydrated";
import {
  currencyLabel,
  currencyName,
} from "@/modules/currencies/components/format";
import { useNicknames } from "@/lib/entity-selectors";
import { freeName } from "@/modules/common/domain/free-name";
import { currencies } from "@/modules/currencies/domain/fx";
import { findInstitution } from "@/modules/institutions/catalog";
import { mostUsedInstitutions } from "@/modules/institutions/suggestions";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import type { AccountType, AccountView } from "../domain/account";
import {
  accountDetailsOf,
  accountProblems,
  accountSteps,
  choosePlace,
  newAccountAnswers,
  otherPlace,
  typesFor,
} from "../read-models/account-answers";
import { accountTypeIcon } from "./account-type-icon";

/** Where the money is, what kind of account it is, and then only the balance is left to type. */
export function AccountCreate({
  basePath,
  apiPath,
}: {
  basePath: string;
  apiPath: string;
}) {
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const steps = useTranslations("Steps");
  const locale = useLocale();
  const router = useRouter();
  const queryClient = useQueryClient();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const today = todayInBrazil();
  const { pending, error, send } = useMutation();
  const [refused, setRefused] = useState(false);
  const taken = useNicknames("accounts.accounts");
  const flow = useStepFlow({
    name: "account",
    steps: accountSteps,
    initial: newAccountAnswers,
    counted: true,
    footer: true,
  });
  const answers = flow.values;
  const institution = findInstitution(answers.place);
  const suggestedFor = (place: string, type: string) => {
    const bank = findInstitution(place);
    const name = bank && t("suggestedName", { bank: everydayName(bank) });
    return name
      ? freeName(
          // A second account in the bank is told apart by what it is.
          type ? [name, `${name}, ${t(type as AccountType)}`] : [name],
          taken,
        )
      : type === "cash"
        ? t("cashPlace")
        : "";
  };

  if (flow.step === "place")
    return (
      <StepFrame flow={flow} title={t("placeQuestion")}>
        <fieldset disabled={!ready} className="contents">
          <InstitutionQuestion
            label={t("placeQuestion")}
            value={answers.place}
            suggested={mostUsedInstitutions}
            other={placeChoice(otherPlace, t("cashOrOther"), CashIcon)}
            onChoose={(place) =>
              flow.answer({
                ...choosePlace(answers, place),
                // The name suggested for another bank goes with it.
                ...(answers.nickname ===
                  suggestedFor(answers.place, answers.type) && {
                  nickname: "",
                }),
              })
            }
          />
        </fieldset>
      </StepFrame>
    );
  if (flow.step === "type")
    return (
      <StepFrame flow={flow} title={t("typeQuestion")}>
        <ChoiceRows
          label={t("typeQuestion")}
          value={flow.done.includes("type") ? answers.type : undefined}
          choices={typesFor(answers.place).map((type) =>
            placeChoice(type, t(type), accountTypeIcon[type]),
          )}
          onChoose={(type) =>
            flow.answer({
              type,
              // The suggestion is only a start: a name already written stays.
              nickname:
                answers.nickname &&
                answers.nickname !== suggestedFor(answers.place, answers.type)
                  ? answers.nickname
                  : suggestedFor(answers.place, type),
            })
          }
        />
      </StepFrame>
    );

  const cash = answers.type === "cash";
  const details = accountDetailsOf(answers, "");
  const problems = refused ? accountProblems(details) : [];
  const typed = normalizeAmount(answers.openingBalance);
  const balance = /\d/u.test(typed) ? typed : null;
  const date = answers.balanceDate || today;
  const save = async (form: HTMLFormElement) => {
    if (accountProblems(details).length) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    const created = (await send(`${apiPath}/accounts`, "POST", details, {
      "Idempotency-Key": flow.requestId,
    })) as { account: AccountView } | null;
    if (!created) return;
    flow.finish();
    // The account exists from here on: a balance that could not be saved is asked again on its
    // page, never by creating the account twice.
    let saved = t("saved");
    if (balance !== null) {
      dialog?.setPending(true);
      const recorded = await fetch(
        `${apiPath}/accounts/${created.account.id}/balance`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            version: null,
            date,
            amount: balance,
            note: "",
          }),
        },
      ).catch(() => null);
      if (recorded?.ok)
        await confirmWrite(
          queryClient,
          (await recorded.json().catch(() => null))?.sync,
        );
      else saved = t("savedWithoutBalance");
      dialog?.setPending(false);
    }
    dialog?.complete(saved);
    if (!dialog?.preserveRoute)
      (dialog?.leave ?? router.push)(
        `${basePath}/accounts/${created.account.id}`,
      );
    router.refresh();
  };

  const type = t(answers.type as AccountType);
  return (
    <StepFrame
      flow={flow}
      title={
        institution
          ? `${everydayName(institution)}, ${type.toLocaleLowerCase(locale)}`
          : type
      }
      note={t("inCurrency", {
        code: answers.currency,
        currency: currencyName(answers.currency, locale).toLocaleLowerCase(
          locale,
        ),
      })}
      mark={
        <InstitutionMark
          accent={institution?.accent}
          secondaryAccent={institution?.secondaryAccent}
          logo={institution?.logo}
          icon={accountTypeIcon[answers.type as AccountType]}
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
          <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-4 @min-[34rem]:grid-cols-2">
            <div className="min-w-0">
              <Field
                label={t(date === today ? "howMuch" : "howMuchOn")}
                help={
                  <HelpPopover label={t("howMuch")}>
                    {t("openingBalanceHint")}
                  </HelpPopover>
                }
              >
                <BigMoney
                  allowNegative
                  currency={details.currency}
                  value={answers.openingBalance}
                  onValueChange={(openingBalance) =>
                    flow.change({ openingBalance })
                  }
                  autoComplete="off"
                />
              </Field>
              {!cash && (
                // The number keyboard of a phone has no minus sign.
                <Checkbox
                  className="mt-1"
                  label={t("overdrawn")}
                  checked={answers.openingBalance.startsWith("-")}
                  onChange={(event) =>
                    flow.change({
                      openingBalance: event.target.checked
                        ? `-${answers.openingBalance}`
                        : answers.openingBalance.replace("-", ""),
                    })
                  }
                />
              )}
            </div>
            <Field
              label={t("nameLine")}
              error={problems.includes("nickname") && t("nicknameError")}
            >
              <Input
                autoComplete="off"
                maxLength={80}
                value={answers.nickname}
                onChange={(event) =>
                  flow.change({ nickname: event.target.value })
                }
              />
            </Field>
          </div>
          <ul className={answerLines}>
            <DayLine
              name="balanceDate"
              label={t("balanceOf")}
              today={today}
              value={date}
              onChange={(balanceDate) => flow.change({ balanceDate })}
            />
            <InputLine
              label={t("endingLine")}
              help={extras("identifierHint")}
              placeholder={t("noEnding")}
              maxLength={8}
              value={answers.maskedIdentifier}
              error={
                problems.includes("maskedIdentifier") &&
                extras("identifierError")
              }
              onChange={(event) =>
                flow.change({ maskedIdentifier: event.target.value })
              }
            />
            <MenuLine
              name="currency"
              label={extras("currency")}
              help={extras("currencyForeignHint")}
              options={currencies.map((code) => ({
                value: code,
                label: currencyLabel(code, locale),
              }))}
              value={answers.currency}
              onChoose={(currency) => flow.change({ currency })}
            >
              {currencyName(answers.currency, locale)}
            </MenuLine>
          </ul>
          <Switch
            label={t("favorite")}
            note={t("favoriteNote")}
            checked={answers.favorite}
            onChange={(favorite) => flow.change({ favorite })}
          />
        </fieldset>
        <div className="mt-3 empty:hidden">
          <MutationError error={error} reviewHref={`${basePath}/accounts`} />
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
