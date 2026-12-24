"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Star } from "lucide-react";
import { BigMoney } from "@/components/forms/big-money";
import { DataLines, type SettleLines } from "@/components/forms/data-lines";
import { LabelIn } from "@/components/forms/field-control";
import { StepFrame } from "@/components/forms/step-frame";
import { useStepFlow } from "@/components/forms/use-step-flow";
import {
  everydayName,
  placeChoice,
} from "@/components/financial/institution-choices";
import {
  InstitutionIdentity,
  institutionStyle,
} from "@/components/financial/institution-identity";
import { InstitutionQuestion } from "@/components/financial/institution-question";
import { CashIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog";
import { HelpPopover } from "@/components/ui/help-popover";
import { Input } from "@/components/ui/input";
import { todayInBrazil } from "@/lib/brazil-date";
import { confirmWrite } from "@/lib/confirmed-write";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { useHydrated } from "@/lib/use-hydrated";
import { findInstitution } from "@/modules/institutions/catalog";
import { mostUsedInstitutions } from "@/modules/institutions/suggestions";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { normalizeAmount } from "@/modules/transactions/read-models/split-balance";
import type { AccountType, AccountView } from "../domain/account";
import {
  accountDetailsOf,
  accountProblems,
  accountSteps,
  cashPlace,
  choosePlace,
  newAccountAnswers,
  otherPlace,
  type AccountAnswers,
} from "../read-models/account-answers";
import { accountTypeIcon } from "./account-type-icon";
import { useAccountLines } from "./account-lines";

/** Where the money is, and the account appears ready: only the balance is left to type. */
export function AccountCreate({
  basePath,
  apiPath,
}: {
  basePath: string;
  apiPath: string;
}) {
  const t = useTranslations("PersistentAccounts");
  const steps = useTranslations("Steps");
  const router = useRouter();
  const queryClient = useQueryClient();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const formId = useId();
  const { pending, error, send } = useMutation();
  const lines = useRef<SettleLines>(null);
  const [unnamed, setUnnamed] = useState(false);
  const flow = useStepFlow({
    name: "account",
    steps: accountSteps,
    initial: newAccountAnswers,
  });
  const answers = flow.values;
  const institution = findInstitution(answers.place);
  const suggestedName =
    answers.place === cashPlace
      ? t("cashPlace")
      : institution
        ? t("suggestedName", { bank: everydayName(institution) })
        : "";
  const details = accountDetailsOf(answers, suggestedName);
  const { line, message } = useAccountLines(answers, details.nickname);

  if (flow.step === "place")
    return (
      <StepFrame flow={flow} title={t("placeQuestion")}>
        <fieldset disabled={!ready} className="contents">
          <InstitutionQuestion
            label={t("placeQuestion")}
            value={answers.place}
            suggested={mostUsedInstitutions}
            places={[placeChoice(cashPlace, t("cashPlace"), CashIcon)]}
            other={otherPlace}
            onChoose={(place) => flow.answer(choosePlace(answers, place))}
          />
        </fieldset>
      </StepFrame>
    );

  const cash = answers.place === cashPlace;
  const nameless = answers.place === otherPlace;
  const typed = normalizeAmount(answers.openingBalance);
  const balance = /\d/u.test(typed) ? typed : null;
  const save = async (form: HTMLFormElement) => {
    // A line still open is part of what is being saved.
    const settled = lines.current?.settle();
    if (settled === null) return;
    const details = accountDetailsOf(
      (settled as AccountAnswers | undefined) ?? answers,
      suggestedName,
    );
    if (accountProblems(details).length) {
      setUnnamed(true);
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
            date: todayInBrazil(),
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

  return (
    <StepFrame
      flow={flow}
      title={steps("review")}
      lead={
        <section
          aria-label={t("preview")}
          className="relative mb-5 overflow-hidden rounded-xl bg-background p-4"
        >
          {institution?.accent && (
            <span
              aria-hidden="true"
              className="institution-stripe absolute inset-x-0 top-0 h-[3px]"
              style={institutionStyle(
                institution.accent,
                institution.secondaryAccent,
              )}
            />
          )}
          <InstitutionIdentity
            compact
            name={details.nickname || t("nickname")}
            detail={[institution && everydayName(institution), t(details.type)]
              .filter(Boolean)
              .join(" · ")}
            accent={institution?.accent}
            secondaryAccent={institution?.secondaryAccent}
            logo={institution?.logo}
            icon={accountTypeIcon[details.type as AccountType]}
          />
          <p className="mt-2 text-xl leading-7 font-semibold tabular-nums">
            <MoneyValue
              value={balance}
              currency={details.currency}
              tone="auto"
            />
          </p>
        </section>
      }
    >
      <div className="grid grid-cols-1 gap-x-8 gap-y-3 @lg:grid-cols-2">
        <form
          id={formId}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save(event.currentTarget);
          }}
        >
          <fieldset disabled={!ready || pending} className="min-w-0 space-y-4">
            <legend className="sr-only">{t("new")}</legend>
            {nameless && (
              <Field
                label={t("nickname")}
                error={
                  unnamed &&
                  accountProblems(details).includes("nickname") &&
                  t("nicknameError")
                }
              >
                <Input
                  autoComplete="off"
                  maxLength={80}
                  data-step-focus=""
                  value={answers.nickname}
                  onChange={(event) =>
                    flow.change({ nickname: event.target.value })
                  }
                />
              </Field>
            )}
            <div>
              <Field
                label={
                  <LabelIn currency={details.currency}>
                    {t("openingBalance")}
                  </LabelIn>
                }
                help={
                  <HelpPopover label={t("openingBalance")}>
                    {t(cash ? "cashBalanceHint" : "openingBalanceHint")}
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
          </fieldset>
        </form>
        <DataLines
          ref={lines}
          className="contents"
          id="account"
          lines={[
            ...(nameless ? [] : [line.nickname]),
            ...(cash ? [] : [line.type]),
            line.currency,
            line.maskedIdentifier,
          ]}
          toggles={[
            {
              id: "favorite",
              label: t("favorite"),
              icon: <Star aria-hidden="true" />,
              pressed: answers.favorite,
              onToggle: () => flow.change({ favorite: !answers.favorite }),
            },
          ]}
          values={answers}
          problems={(candidate) =>
            accountProblems(
              accountDetailsOf(candidate as AccountAnswers, suggestedName),
            )
          }
          message={message}
          pending={pending}
          onSave={(candidate) => {
            flow.change(candidate as AccountAnswers);
            return true;
          }}
          end={
            <Button
              type="submit"
              form={formId}
              disabled={!ready || pending}
              aria-busy={pending}
            >
              {t(pending ? "saving" : "save")}
            </Button>
          }
        />
      </div>
      <div className="mt-3 empty:hidden">
        <MutationError error={error} reviewHref={`${basePath}/accounts`} />
      </div>
    </StepFrame>
  );
}
