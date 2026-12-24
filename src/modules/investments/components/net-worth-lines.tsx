"use client";

import { useLocale, useTranslations } from "next-intl";
import type { Datum } from "@/components/forms/datum";
import { useRecordDay } from "@/lib/use-day-month";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  isDebt,
  kindsOf,
  type NetWorthAnswers,
  type NetWorthKind,
} from "../read-models/net-worth-answers";
import { formatDecimal } from "./format-decimal";

/** Each datum of an asset or debt as a line, the same in the review and when it is changed later. */
export function useNetWorthLines(today: string) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const locale = useLocale();
  const day = useRecordDay();
  const paysTerms = (values: Record<string, unknown>) =>
    values.hasTerms === "yes";
  const linesOf = (answers: NetWorthAnswers) => {
    const side = isDebt(answers) ? "liability" : "asset";
    return {
      name: {
        id: "name",
        label: t("assetName"),
        show: answers.name,
        fields: [
          { name: "name", label: t("assetName"), type: "text", max: 80 },
        ],
      },
      kind: {
        id: "kind",
        label: t("itemKind"),
        show: answers.kind && t(`item_${answers.kind as NetWorthKind}`),
        fields: [
          {
            name: "kind",
            label: t("itemKind"),
            type: "select",
            options: kindsOf(answers).map((kind) => ({
              value: kind,
              label: t(`item_${kind}`),
            })),
          },
        ],
      },
      value: {
        id: "value",
        label: extras(`itemValueLine_${side}`),
        show: <MoneyValue value={answers.value || null} />,
        // A new value is almost always the one of today; the date stays in view to be corrected.
        start: { valueDate: today },
        fields: [
          {
            name: "value",
            label: t("itemValue"),
            type: "money",
            hint: t("itemValueHint"),
          },
          { name: "valueDate", label: t("valueDate"), type: "date" },
        ],
      },
      valueDate: {
        id: "valueDate",
        label: t("valueDate"),
        show: answers.valueDate && day(answers.valueDate),
        fields: [{ name: "valueDate", label: t("valueDate"), type: "date" }],
      },
      principal: {
        id: "principal",
        label: extras("itemPrincipalLine"),
        show: answers.principal ? (
          <MoneyValue value={answers.principal} />
        ) : null,
        fields: [
          {
            name: "principal",
            label: t("principal"),
            type: "money",
            optional: true,
          },
        ],
      },
      terms: {
        id: "terms",
        label: extras("itemTermsLine"),
        show:
          answers.hasTerms === "yes" && answers.nextDue ? (
            <>
              <MoneyValue value={answers.installmentAmount || null} />
              <span className="block text-xs leading-4 font-normal text-muted-foreground">
                {extras("itemPlan", {
                  count: Number(answers.installmentsRemaining),
                  date: day(answers.nextDue),
                })}
              </span>
            </>
          ) : null,
        start: { hasTerms: "yes" },
        fields: [
          {
            name: "hasTerms",
            label: extras("itemTermsQuestion"),
            type: "select",
            options: (["yes", "no"] as const).map((value) => ({
              value,
              label: extras(`itemTerms_${value}`),
            })),
          },
          {
            name: "installmentAmount",
            label: extras("installmentAmount"),
            type: "money",
            when: paysTerms,
          },
          {
            name: "installmentsRemaining",
            label: extras("installmentsRemaining"),
            type: "integer",
            min: 1,
            max: 600,
            when: paysTerms,
          },
          {
            name: "nextDue",
            label: extras("nextDue"),
            type: "date",
            when: paysTerms,
          },
        ],
      },
      annualRate: {
        id: "annualRate",
        label: extras("itemRateLine"),
        show: answers.annualRate
          ? `${formatDecimal(answers.annualRate.replace(",", "."), locale)}%`
          : null,
        fields: [
          {
            name: "annualRate",
            label: extras("annualRate"),
            type: "decimal",
            places: 4,
            optional: true,
            hint: extras("annualRateHint"),
          },
        ],
      },
      debtNature: {
        id: "debtNature",
        label: extras("itemNatureLine"),
        show: extras(
          `nature_${answers.debtNature as "informed" | "estimated"}`,
        ),
        fields: [
          {
            name: "debtNature",
            label: extras("debtNature"),
            type: "select",
            hint: extras("debtNatureHint"),
            options: (["informed", "estimated"] as const).map((value) => ({
              value,
              label: extras(`nature_${value}`),
            })),
          },
        ],
      },
      note: {
        id: "note",
        label: extras("itemNoteLine"),
        show: answers.note || null,
        fields: [
          {
            name: "note",
            label: t("note"),
            type: "text",
            max: 300,
            optional: true,
          },
        ],
      },
    } satisfies Record<string, Datum>;
  };
  const message = (field: string) =>
    ({
      name: extras("itemNameError"),
      value: extras("itemValueError"),
      installmentAmount: extras("itemValueError"),
      installmentsRemaining: extras("itemRemainingError"),
    })[field] ?? t("invalidField");
  return { linesOf, message };
}
