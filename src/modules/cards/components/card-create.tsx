"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { BigMoney } from "@/components/forms/big-money";
import { DayGrid } from "@/components/forms/choices";
import { DataLines, type SettleLines } from "@/components/forms/data-lines";
import { StepForm, StepFrame } from "@/components/forms/step-frame";
import { useStepFlow } from "@/components/forms/use-step-flow";
import {
  everydayName,
  placeChoice,
} from "@/components/financial/institution-choices";
import { BankIcon } from "@/components/icons";
import { InstitutionQuestion } from "@/components/financial/institution-question";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useFormDialog } from "@/components/ui/form-dialog";
import { HelpPopover } from "@/components/ui/help-popover";
import { Input } from "@/components/ui/input";
import { todayInBrazil } from "@/lib/brazil-date";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { reviewStep } from "@/modules/flows/domain/step-flow";
import { useHydrated } from "@/lib/use-hydrated";
import { findInstitution } from "@/modules/institutions/catalog";
import { institutionsForCard } from "@/modules/institutions/suggestions";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import {
  cardDetailsOf,
  cardProblems,
  cardSteps,
  newCardAnswers,
  otherBank,
  type CardAnswers,
} from "../read-models/card-answers";
import { CardFigure } from "./card-figure";
import { useCardLines } from "./card-lines";
import { PurchaseTimeline } from "./purchase-timeline";

/** One question at a time, and the card puts itself together with each answer. */
export function CardCreate({
  accounts,
  today = todayInBrazil(),
}: {
  /** The active ones: they pay the bill, and their banks are the suggested ones. */
  accounts: readonly {
    id: string;
    nickname: string;
    institutionId: string | null;
  }[];
  today?: string;
}) {
  const t = useTranslations("Cards");
  const steps = useTranslations("Steps");
  const bankT = useTranslations("BankChoice");
  const router = useRouter();
  const dialog = useFormDialog();
  const ready = useHydrated();
  const formId = useId();
  const { pending, error, create } = useMutation();
  const [refused, setRefused] = useState(false);
  const flow = useStepFlow({
    name: "card",
    steps: cardSteps,
    initial: newCardAnswers,
    counted: true,
  });
  const answers = flow.values;
  const institution = findInstitution(answers.bank);
  const suggestedName = institution
    ? t("suggestedName", { bank: everydayName(institution) })
    : "";
  const details = cardDetailsOf(answers, suggestedName);
  const { line, message } = useCardLines(answers, details.nickname, accounts);
  const answer = (patch: Partial<CardAnswers>) => {
    setRefused(false);
    flow.answer(patch);
  };
  const nameless = answers.bank === otherBank;
  const lines = useRef<SettleLines>(null);
  const save = async (form: HTMLFormElement) => {
    // A line still open is part of what is being saved.
    const settled = lines.current?.settle();
    if (settled === null) return;
    const details = cardDetailsOf(
      (settled as CardAnswers | undefined) ?? answers,
      suggestedName,
    );
    if (cardProblems(details).length) {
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

  const question = {
    bank: {
      title: t("bankQuestion"),
      content: (
        <InstitutionQuestion
          label={t("bankQuestion")}
          value={answers.bank}
          suggested={institutionsForCard(accounts)}
          other={placeChoice(otherBank, bankT("notListed"), BankIcon)}
          onChoose={(bank) => answer({ bank })}
        />
      ),
    },
    dueDay: {
      title: t("dueQuestion"),
      content: (
        <DayGrid
          label={t("dueQuestion")}
          value={Number(answers.dueDay) || undefined}
          onChoose={(day) => answer({ dueDay: String(day) })}
        />
      ),
    },
    closingDay: {
      title: t("closingQuestion"),
      help: t("dayHint"),
      content: (
        <DayGrid
          label={t("closingQuestion")}
          value={Number(answers.closingDay) || undefined}
          note={
            answers.dueDay
              ? { day: Number(answers.dueDay), label: t("dueNote") }
              : undefined
          }
          onChoose={(day) => answer({ closingDay: String(day) })}
        />
      ),
    },
    creditLimit: {
      title: t("limitQuestion"),
      content: (
        <StepForm
          action={steps(answers.creditLimit ? "continue" : "skip")}
          quiet={!answers.creditLimit}
          onSubmit={() => {
            const invalid = cardProblems(details).includes("creditLimit");
            setRefused(invalid);
            if (!invalid) answer({});
          }}
        >
          <Field
            label={t("limit")}
            help={
              <HelpPopover label={t("limit")}>{t("limitNote")}</HelpPopover>
            }
            error={
              refused &&
              cardProblems(details).includes("creditLimit") &&
              message("creditLimit", answers)
            }
          >
            <BigMoney
              currency="BRL"
              value={answers.creditLimit}
              onValueChange={(creditLimit) => flow.change({ creditLimit })}
              autoComplete="off"
            />
          </Field>
        </StepForm>
      ),
    },
    [reviewStep]: {
      title: steps("review"),
      content: (
        <>
          <PurchaseTimeline
            closingDay={details.closingDay}
            dueDay={details.dueDay}
            today={today}
          />
          <form
            id={formId}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void save(event.currentTarget);
            }}
          >
            {nameless && (
              <Field
                className="mb-3"
                label={t("nickname")}
                error={
                  refused &&
                  cardProblems(details).includes("nickname") &&
                  t("nicknameError")
                }
              >
                <Input
                  autoComplete="off"
                  maxLength={80}
                  data-step-focus=""
                  disabled={pending}
                  value={answers.nickname}
                  onChange={(event) =>
                    flow.change({ nickname: event.target.value })
                  }
                />
              </Field>
            )}
          </form>
          <DataLines
            ref={lines}
            id="card"
            lines={[
              ...(nameless ? [] : [line.nickname]),
              line.last4,
              line.brand,
              ...(accounts.length ? [line.payAccountId] : []),
              line.product,
            ]}
            values={answers}
            problems={(candidate) =>
              cardProblems(
                cardDetailsOf(candidate as CardAnswers, suggestedName),
              )
            }
            message={message}
            pending={pending}
            onSave={(candidate) => {
              flow.change(candidate as CardAnswers);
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
          <div className="mt-3 empty:hidden">
            <MutationError error={error} reviewHref="/app/cards" />
          </div>
        </>
      ),
    },
  }[flow.step]!;

  return (
    <StepFrame
      flow={flow}
      title={question.title}
      help={"help" in question ? question.help : undefined}
      lead={
        <CardFigure
          answers={answers}
          name={details.nickname}
          compact={flow.step === "bank"}
        />
      }
    >
      <fieldset disabled={!ready} className="contents">
        {question.content}
      </fieldset>
    </StepFrame>
  );
}
