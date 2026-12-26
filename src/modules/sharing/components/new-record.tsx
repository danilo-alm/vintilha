"use client";

import { useLocale, useTranslations } from "next-intl";
import { useFinancialPrivacy } from "@/components/financial/privacy-provider";
import { BigMoney } from "@/components/forms/big-money";
import type { Values } from "@/components/forms/fields";
import { QuestionForm } from "@/components/forms/question-form";
import { SharingIcon, TransactionsIcon } from "@/components/icons";
import { Field } from "@/components/ui/field";
import { FormDialog } from "@/components/ui/form-dialog";
import { IconTile } from "@/components/ui/icon-tile";
import { Select } from "@/components/ui/select";
import { formatMoney } from "@/lib/format-money";
import { useRecordDay } from "@/lib/use-day-month";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  isSplit,
  ownerKey,
  sharingAnswers,
  sharingDetailsOf,
  sharingProblems,
  splitReading,
} from "../read-models/sharing-answers";
import { SplitPeople } from "./split-people";

export interface LinkableEntry {
  id: string;
  date: string;
  dateLabel: string;
  description: string;
  amount: string;
}
type Props = {
  today: string;
  people: string[];
  entries: LinkableEntry[];
  /** An expense that is already known: only who shares it is left to answer. */
  start?: {
    entryId: string | null;
    date: string;
    description: string;
    total: string;
  } | null;
};

export function NewRecordAction(props: Props) {
  const t = useTranslations("Sharing");
  return (
    <FormDialog
      title={t("new")}
      triggerLabel={t("new")}
      defaultOpen={!!props.start}
      closeHref={props.start ? "/app/sharing" : undefined}
    >
      <NewRecordForm {...props} />
    </FormDialog>
  );
}

/** An expense that was split or an amount between two people: the first answer says which. */
export function NewRecordForm({ today, people, entries, start }: Props) {
  const t = useTranslations("Sharing");
  const day = useRecordDay();
  const nameOf = (row: { key: string; person: string }) =>
    row.key === ownerKey ? t("you") : row.person.trim();
  const split = (values: Values) => isSplit(values);
  const direct = (values: Values) => values.kind === "obligation";
  return (
    <QuestionForm
      name={start ? `sharing:${start.entryId ?? start.description}` : "sharing"}
      endpoint={(values) =>
        split(values) ? "/api/sharing" : "/api/sharing/obligations"
      }
      initial={{
        ...sharingAnswers(today),
        ...(start && {
          kind: "split",
          entryId: start.entryId ?? "",
          date: start.date,
          total: start.total,
          splitDescription: start.description,
        }),
      }}
      redirectTo={start ? () => "/app/sharing" : undefined}
      data={(values) => {
        const receives = values.direction === "receive";
        const { rows } = splitReading(values);
        return [
          {
            id: "kind",
            question: t("kindQuestion"),
            known: !!start,
            help: t("chooseTypeHelp"),
            fields: [
              {
                name: "kind",
                label: t("recordType"),
                type: "select",
                options: [
                  { value: "split", label: t("splitBadge") },
                  { value: "obligation", label: t("obligationBadge") },
                ],
              },
            ],
            choices: [
              {
                value: "split",
                label: t("splitType"),
                mark: <IconTile icon={SharingIcon} size="sm" />,
              },
              {
                value: "obligation",
                label: t("obligationType"),
                mark: <IconTile icon={TransactionsIcon} size="sm" />,
              },
            ],
          },
          {
            id: "total",
            question: split(values) && !start ? t("totalQuestion") : undefined,
            fields: [
              {
                name: "total",
                label: t("totalField"),
                type: "money",
                when: split,
              },
            ],
            content: ({ refused, change }) => (
              <SplitTotal
                values={values}
                entries={entries}
                refused={refused.includes("total")}
                onChange={change}
              />
            ),
          },
          {
            id: "splitDescription",
            question:
              split(values) && !start ? t("descriptionQuestion") : undefined,
            fields: [
              {
                name: "splitDescription",
                label: t("description"),
                type: "text",
                max: 160,
                when: split,
              },
            ],
          },
          {
            id: "people",
            question: split(values) ? t("peopleQuestion") : undefined,
            help: t("newNote"),
            label: t("participants"),
            show: rows.map(nameOf).join(", "),
            fields: [],
            content: ({ refused, change }) => (
              <SplitPeople
                values={values}
                people={people}
                refused={refused.includes("people")}
                onChange={change}
              />
            ),
          },
          {
            id: "payer",
            question: split(values) ? t("payerQuestion") : undefined,
            fields: [
              {
                name: "payer",
                label: t("paidBy"),
                type: "select",
                options: rows.map((row) => ({
                  value: row.key,
                  label: nameOf(row),
                })),
                when: split,
              },
            ],
          },
          {
            id: "direction",
            question: direct(values) ? t("directionQuestion") : undefined,
            help: t("obligationNote"),
            fields: [
              {
                name: "direction",
                label: t("obligationDirection"),
                type: "select",
                options: [
                  { value: "receive", label: t("willReceive") },
                  { value: "pay", label: t("willPay") },
                ],
                when: direct,
              },
            ],
          },
          {
            id: "person",
            question: direct(values)
              ? t(receives ? "whoOwesYou" : "whoYouOwe")
              : undefined,
            label: t("person"),
            fields: [
              {
                name: "person",
                label: t("personName"),
                type: "text",
                max: 80,
                suggestions: people,
                when: direct,
              },
            ],
          },
          {
            id: "amount",
            question: direct(values) ? t("amountQuestion") : undefined,
            fields: [
              {
                name: "amount",
                label: t("amountLabel"),
                type: "money",
                when: direct,
              },
            ],
          },
          {
            id: "description",
            question: direct(values) ? t("reasonQuestion") : undefined,
            fields: [
              {
                name: "description",
                label: t("description"),
                type: "text",
                max: 160,
                when: direct,
              },
            ],
          },
          {
            id: "date",
            fields: [{ name: "date", label: t("date"), type: "date" }],
          },
        ];
      }}
      build={sharingDetailsOf}
      problems={sharingProblems}
      message={(field) =>
        field === "total" || field === "amount"
          ? t("amountInvalid")
          : field === "person"
            ? t("personMissing")
            : undefined
      }
      summary={(values) =>
        split(values) ? (
          <ul className="mb-3 space-y-1 rounded-xl bg-subtle/60 p-3 text-[13px] leading-5">
            {splitReading(values).rows.map((row) => (
              <li key={row.key} className="flex justify-between gap-3">
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {nameOf(row)}
                </span>
                <MoneyValue
                  className="shrink-0 font-semibold"
                  value={row.share}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-2 text-[13px] leading-5 text-muted-foreground">
            {t(
              values.direction === "receive"
                ? "receiveFromSince"
                : "payToSince",
              {
                name: String(values.person).trim(),
                date: day(String(values.date)),
              },
            )}
          </p>
        )
      }
      submitLabel={t("save")}
      savedLabel={t("saved")}
      reviewHref="/app/sharing"
    />
  );
}

/** The total, typed or taken from a transaction that is already recorded. */
function SplitTotal({
  values,
  entries,
  refused,
  onChange,
}: {
  values: Values;
  entries: LinkableEntry[];
  refused: boolean;
  onChange: (patch: Partial<Values>) => void;
}) {
  const t = useTranslations("Sharing");
  const locale = useLocale();
  const { hidden } = useFinancialPrivacy();
  return (
    <>
      <Field
        id="sharing-total"
        label={t("totalField")}
        hint={!!values.entryId && t("totalLinked")}
        error={refused && t("amountInvalid")}
      >
        <BigMoney
          currency="BRL"
          autoComplete="off"
          value={String(values.total)}
          readOnly={!!values.entryId}
          onValueChange={(total) => onChange({ total })}
        />
      </Field>
      {entries.length > 0 && (
        <Field id="sharing-entry" label={t("linkEntry")}>
          <Select
            value={String(values.entryId)}
            onValueChange={(entryId) => {
              const entry = entries.find((item) => item.id === entryId);
              onChange({
                entryId,
                ...(entry && {
                  total: entry.amount,
                  date: entry.date,
                  ...(!String(values.splitDescription).trim() && {
                    splitDescription: entry.description,
                  }),
                }),
              });
            }}
            options={[
              { value: "", label: t("linkNone") },
              ...entries.map((entry) => ({
                value: entry.id,
                label: [
                  entry.dateLabel,
                  entry.description,
                  ...(hidden ? [] : [formatMoney(entry.amount, locale)]),
                ].join(" · "),
              })),
            ]}
          />
        </Field>
      )}
    </>
  );
}
