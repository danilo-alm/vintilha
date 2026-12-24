"use client";

import { useTranslations } from "next-intl";
import type { Values } from "@/components/forms/fields";
import { RecordForm } from "@/components/forms/record-form";
import {
  AccountsIcon,
  AgendaIcon,
  BankIcon,
  CardsIcon,
  DebtIcon,
  HousingIcon,
  PaymentIcon,
  TransportIcon,
  type IconComponent,
} from "@/components/icons";
import { IconTile } from "@/components/ui/icon-tile";
import { useRecordDay } from "@/lib/use-day-month";
import { lastInstallmentDate } from "../domain/performance";
import type { NetWorthItem } from "../domain/portfolio";
import {
  answersOfItem,
  hasTerms,
  isDebt,
  kindsOf,
  netWorthDetailsOf,
  netWorthProblems,
  newNetWorthAnswers,
  type NetWorthAnswers,
  type NetWorthKind,
} from "../read-models/net-worth-answers";
import { useNetWorthLines } from "./net-worth-lines";

const kindIcon: Record<string, IconComponent> = {
  property: HousingIcon,
  vehicle: TransportIcon,
  "other-asset": AccountsIcon,
  loan: DebtIcon,
  financing: BankIcon,
  "card-debt": CardsIcon,
  "other-debt": DebtIcon,
};
const mark = (icon: IconComponent) => <IconTile icon={icon} />;

/** An asset or a debt: asked one thing at a time, and changed one datum at a time. */
export function NetWorthItemForm({
  item,
  today,
}: {
  item?: Omit<NetWorthItem, "history">;
  today: string;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const day = useRecordDay();
  const { linesOf, message } = useNetWorthLines(today);
  const nameOf = (values: Values) =>
    values.kind ? t(`item_${values.kind as NetWorthKind}`) : "";
  const details = (values: Values) =>
    netWorthDetailsOf(values as NetWorthAnswers, item ? "" : nameOf(values));
  const asked = (values: Values) => {
    const side = isDebt(values) ? "liability" : "asset";
    const line = linesOf(values as NetWorthAnswers);
    const [terms, amount, remaining, due] = line.terms.fields;
    return [
      {
        id: "side",
        question: extras("itemSideQuestion"),
        label: extras("itemSideLine"),
        clears: ["kind", "hasTerms"],
        fields: [
          {
            name: "side",
            label: t("itemSide"),
            type: "select" as const,
            options: (["asset", "liability"] as const).map((value) => ({
              value,
              label: extras(`itemSide_${value}`),
              icon: mark(value === "asset" ? AccountsIcon : DebtIcon),
            })),
          },
        ],
      },
      {
        ...line.kind,
        question: extras(`itemKindQuestion_${side}`),
        choices: kindsOf(values).map((kind) => ({
          value: kind,
          label: t(`item_${kind}`),
          mark: mark(kindIcon[kind]!),
        })),
      },
      {
        ...line.name,
        question: extras("itemNameQuestion"),
        suggestion: nameOf(values),
        show: details(values).name,
      },
      {
        ...line.value,
        question: extras(`itemValueQuestion_${side}`),
        fields: [line.value.fields[0]!],
      },
      {
        id: "hasTerms",
        question: extras("itemTermsQuestion"),
        label: extras("itemTermsLine"),
        fields: [{ ...terms!, when: isDebt }],
        choices: (["yes", "no"] as const).map((value) => ({
          value,
          label: extras(`itemTerms_${value}`),
          mark: mark(value === "yes" ? AgendaIcon : PaymentIcon),
        })),
      },
      {
        id: "installmentAmount",
        question: extras("itemInstallmentQuestion"),
        label: extras("itemInstallmentLine"),
        fields: [{ ...amount!, when: hasTerms }],
      },
      {
        id: "installmentsRemaining",
        question: extras("itemRemainingQuestion"),
        label: extras("itemRemainingLine"),
        show: extras("itemRemaining", {
          count: Number(values.installmentsRemaining),
        }),
        fields: [{ ...remaining!, when: hasTerms }],
      },
      {
        id: "nextDue",
        question: extras("itemNextDueQuestion"),
        label: extras("itemNextDueLine"),
        fields: [{ ...due!, when: hasTerms }],
      },
      line.valueDate,
      ...(isDebt(values) ? [line.principal] : []),
      ...(hasTerms(values) ? [line.annualRate, line.debtNature] : []),
      line.note,
    ];
  };
  const kept = (values: Values) => {
    const line = linesOf(values as NetWorthAnswers);
    return [
      line.value,
      line.valueDate,
      line.name,
      line.kind,
      ...(isDebt(values) ? [line.principal, line.terms] : []),
      ...(hasTerms(values) ? [line.annualRate, line.debtNature] : []),
      line.note,
    ];
  };
  return (
    <RecordForm
      record={item}
      name={item ? "item" : "net-worth-item"}
      url="/api/investments/items"
      recordKey="item"
      answers={(record) =>
        record ? answersOfItem(record) : newNetWorthAnswers(today)
      }
      data={(values, record) => (record ? kept(values) : asked(values))}
      details={details}
      problems={(values) => netWorthProblems(details(values))}
      message={message}
      summary={(values) => {
        const { debt, valueDate } = details(values);
        return (
          <p className="mb-2 text-[13px] leading-5 text-muted-foreground">
            {debt
              ? extras("itemLastDue", { date: day(lastInstallmentDate(debt)) })
              : t("valuedOn", { date: day(valueDate) })}
          </p>
        );
      }}
      submitLabel={extras("itemSave")}
      savedLabel={t("saved")}
      reviewHref="/app/investments/net-worth"
    />
  );
}
