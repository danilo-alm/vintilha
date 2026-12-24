"use client";
import { useFormatter, useTranslations } from "next-intl";
import type { Values } from "@/components/forms/fields";
import { QuestionForm } from "@/components/forms/question-form";
import { AgendaIcon, CardsIcon } from "@/components/icons";
import { IconTile } from "@/components/ui/icon-tile";
import { Notice } from "@/components/ui/notice";
import { Stat, StatGrid } from "@/components/ui/stat";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { addMonths, obligationTypes } from "../domain/card";
import {
  isRevolving,
  obligationAnswers,
  obligationDetailsOf,
  obligationProblems,
  obligationReading,
} from "../read-models/obligation-answers";

/**
 * Invoice financing or revolving credit. Every figure comes from the issuer: the charges shown are
 * the difference between what will be paid and what was financed, never an estimated rate.
 */
export function ObligationForm({
  cardId,
  cycle,
  outstanding,
}: {
  cardId: string;
  cycle: string;
  outstanding: string;
}) {
  const t = useTranslations("CardsExtras");
  const cardsT = useTranslations("Cards");
  const format = useFormatter();
  const invoice = { cycle, outstanding };
  const month = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const details = (values: Values, requestId = "") =>
    obligationDetailsOf(values, invoice, requestId);
  const above = (values: Values) =>
    obligationReading(values, invoice).aboveOutstanding;
  return (
    <QuestionForm
      name={`obligation-${cardId}-${cycle}`}
      endpoint={`/api/cards/${cardId}/obligations`}
      initial={obligationAnswers(invoice)}
      data={(values) => {
        const revolving = isRevolving(values);
        return [
          {
            id: "type",
            question: t("obligationQuestion"),
            fields: [
              {
                name: "type",
                label: t("obligationType"),
                type: "select",
                options: obligationTypes.map((type) => ({
                  value: type,
                  label: cardsT(`kind_${type}`),
                })),
              },
            ],
            choices: obligationTypes.map((type) => ({
              value: type,
              label: t(`obligationHint_${type}`),
              mark: (
                <IconTile
                  size="sm"
                  icon={type === "revolving" ? CardsIcon : AgendaIcon}
                />
              ),
            })),
          },
          {
            id: "financed",
            question: t(
              revolving ? "revolvingAmountQuestion" : "financedQuestion",
            ),
            label: t("summaryFinanced"),
            fields: [
              {
                name: "financed",
                label: t(revolving ? "revolvingAmount" : "financedAmount"),
                type: "money",
              },
            ],
            extra: () => (
              <p className="text-[13px] leading-5 text-muted-foreground">
                {t("financedHint")} <MoneyValue value={outstanding} />
              </p>
            ),
          },
          {
            id: "count",
            question: t("countQuestion"),
            fields: [
              {
                name: "count",
                label: cardsT("installments"),
                type: "integer",
                min: 1,
                max: 48,
                when: (v) => !isRevolving(v),
              },
            ],
          },
          {
            id: "installment",
            question: t(
              revolving ? "revolvingTotalQuestion" : "installmentQuestion",
            ),
            label: t(revolving ? "obligationCharged" : "obligationInstallment"),
            fields: [
              {
                name: "installment",
                label: t(revolving ? "revolvingTotal" : "installmentAmount"),
                type: "money",
              },
            ],
          },
          {
            id: "first",
            fields: [
              {
                name: "first",
                label: t(revolving ? "revolvingCycle" : "firstCycle"),
                type: "month",
              },
            ],
          },
          {
            id: "note",
            label: t("obligationNoteLine"),
            fields: [
              {
                name: "note",
                label: t("note"),
                type: "text",
                max: 160,
                optional: true,
              },
            ],
          },
        ];
      }}
      build={details}
      problems={(values) => obligationProblems(values, invoice)}
      message={(field, values) =>
        field === "financed"
          ? t(above(values) ? "financedAbove" : "financedError")
          : field === "count"
            ? t("countError")
            : field === "installment"
              ? cardsT("amountError")
              : field === "first"
                ? t("firstCycleError")
                : undefined
      }
      summary={(values) => {
        const { charges, total, financed } = obligationReading(values, invoice);
        const { firstCycle, installments: count } = details(values);
        return (
          <div className="mb-3">
            <StatGrid className="grid-cols-3 [&_dd]:[overflow-wrap:anywhere]">
              <Stat label={t("summaryFinanced")}>
                <MoneyValue className="whitespace-normal!" value={financed} />
              </Stat>
              <Stat label={t("summaryTotal")}>
                <MoneyValue className="whitespace-normal!" value={total} />
              </Stat>
              <Stat label={t("charges")}>
                <MoneyValue className="whitespace-normal!" value={charges} />
              </Stat>
            </StatGrid>
            <p className="mt-2 text-[13px] leading-5 text-muted-foreground">
              {t(isRevolving(values) ? "summaryRevolving" : "summaryPlan", {
                count,
                from: month(firstCycle),
                to: month(addMonths(firstCycle, count - 1)),
                origin: month(cycle),
              })}
            </p>
            {charges?.startsWith("-") && (
              <Notice tone="warning" role="note" className="mt-2">
                {t("chargesNegative")}
              </Notice>
            )}
          </div>
        );
      }}
      submitLabel={t("obligationConfirm")}
      savedLabel={t("obligationSaved")}
      reviewHref={`/app/cards/${cardId}`}
    />
  );
}
