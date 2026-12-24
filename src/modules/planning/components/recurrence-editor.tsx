"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChoiceGrid } from "@/components/forms/choices";
import type { Datum } from "@/components/forms/datum";
import { FieldControl } from "@/components/forms/field-control";
import type { Field, Values } from "@/components/forms/fields";
import { QuestionForm } from "@/components/forms/question-form";
import { RecordForm } from "@/components/forms/record-form";
import { useRecordDay } from "@/lib/use-day-month";
import { intervalLimit } from "../contracts/validation";
import {
  recurrenceUnits,
  type Recurrence,
  type RecurrenceDetails,
  type RecurrenceUnit,
} from "../domain/recurrence";
import {
  intervalOf,
  recurrenceAnswers,
  recurrenceDetailsOf,
  recurrenceProblems,
} from "../read-models/recurrence-answers";
import { RecurrenceMonths } from "./recurrence-months";
import { RecurrenceSentence } from "./recurrence-sentence";

type Series = Omit<Recurrence, "exceptions" | "links">;

/**
 * A bill or income that repeats. New ones are written as a sentence; the ones that exist change
 * one datum at a time ("edit") or from a date on, leaving the past as it was ("future").
 */
export function RecurrenceEditor({
  recurrence,
  prefill,
  mode,
  accounts,
  categories,
  today,
  id,
}: {
  recurrence?: Series;
  prefill?: Partial<RecurrenceDetails>;
  mode: "create" | "edit" | "future";
  accounts: { id: string; nickname: string }[];
  categories: { id: string; name: string }[];
  today: string;
  id: string;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("Recurrence");
  const day = useRecordDay();
  const start = {
    today,
    accountId: accounts.length === 1 ? accounts[0]!.id : "",
  };
  const income = (values: Values) => values.kind === "income";
  const dataOf = (values: Values): Record<string, Datum> => {
    const name: Field = {
      name: "name",
      label: t("name"),
      type: "text",
      max: 80,
    };
    const amount: Field = { name: "amount", label: t("amount"), type: "money" };
    const interval = intervalOf(values);
    return {
      kind: {
        id: "kind",
        known: true,
        question: x("kindQuestion"),
        label: x("kindLine"),
        fields: [
          {
            name: "kind",
            label: t("kind"),
            type: "select",
            options: [
              { value: "expense", label: t("expense") },
              { value: "income", label: t("income") },
            ],
          },
        ],
        choices: (["expense", "income"] as const).map((kind) => ({
          value: kind,
          label: x(`kind_${kind}`),
        })),
      },
      what: {
        id: "what",
        question: x(income(values) ? "whatQuestion_income" : "whatQuestion"),
        fields: [name, amount],
      },
      name: { id: "name", fields: [name] },
      amount: { id: "amount", fields: [amount] },
      cadence: {
        id: "cadence",
        known: true,
        question: x("cadenceQuestion"),
        label: x("cadenceLine"),
        show:
          interval > 0
            ? t("every", { unit: String(values.unit), interval })
            : null,
        fields: [
          {
            name: "interval",
            label: t("interval"),
            type: "integer",
            min: 1,
            max: intervalLimit[values.unit as RecurrenceUnit],
          },
          {
            name: "unit",
            label: t("unit"),
            type: "select",
            options: recurrenceUnits.map((unit) => ({
              value: unit,
              label: t(`unit_${unit}`),
            })),
          },
        ],
        content: ({ refused, change, choose }) => (
          <CadenceStep
            values={values}
            refused={refused}
            onChange={change}
            onChoose={choose}
          />
        ),
      },
      startDate: {
        id: "startDate",
        question: x(income(values) ? "startQuestion_income" : "startQuestion"),
        help: t("startDateHint"),
        fields: [
          {
            name: "startDate",
            label: t("startDate"),
            type: "date",
            hint: t("startDateHint"),
          },
        ],
      },
      accountId: {
        id: "accountId",
        known: accounts.length === 1,
        question: x(
          income(values) ? "accountQuestion_income" : "accountQuestion",
        ),
        fields: [
          {
            name: "accountId",
            label: t("account"),
            type: "select",
            options: accounts.map((account) => ({
              value: account.id,
              label: account.nickname,
            })),
          },
        ],
      },
      amountType: {
        id: "amountType",
        fields: [
          {
            name: "amountType",
            label: t("amountType"),
            type: "select",
            options: [
              { value: "fixed", label: t("amountSame") },
              { value: "estimated", label: t("amountVaries") },
            ],
            hint: t("amountTypeHint"),
          },
        ],
      },
      categoryId: {
        id: "categoryId",
        fields: [
          {
            name: "categoryId",
            label: t("category"),
            type: "select",
            options: [
              { value: "", label: t("none") },
              ...categories.map((c) => ({ value: c.id, label: c.name })),
            ],
            when: (v) => !income(v),
          },
        ],
      },
      endDate: {
        id: "endDate",
        label: x("endLine"),
        fields: [
          {
            name: "endDate",
            label: t("endDate"),
            type: "date",
            optional: true,
          },
        ],
      },
      from: {
        id: "from",
        question: x("fromQuestion"),
        help: t("changeFromHint"),
        fields: [{ name: "from", label: t("changeFrom"), type: "date" }],
      },
    };
  };
  const pick = (values: Values, ...names: string[]) => {
    const all = dataOf(values);
    return names.map((name) => all[name]!);
  };
  const message = (field: string, values: Values) =>
    field === "amount"
      ? x("amountError")
      : field === "name"
        ? x("nameError")
        : field === "interval"
          ? x("intervalError", {
              max: intervalLimit[values.unit as RecurrenceUnit],
            })
          : field === "endDate"
            ? x("endError")
            : undefined;
  const shared = {
    message,
    savedLabel: t("saved"),
    reviewHref: "/app/planning/agenda",
  };
  if (mode === "edit" && recurrence)
    return (
      <RecordForm<Series>
        {...shared}
        record={recurrence}
        name="recurrence"
        url="/api/planning/recurrences"
        recordKey="recurrence"
        answers={(record) => recurrenceAnswers(start, record)}
        data={(values) =>
          pick(
            values,
            "amount",
            "name",
            "cadence",
            "startDate",
            "accountId",
            "categoryId",
            "kind",
            "amountType",
            "endDate",
          )
        }
        details={(values, record) =>
          recurrenceDetailsOf(values, record?.active)
        }
        problems={recurrenceProblems}
        submitLabel={t("saveChanges")}
      />
    );
  if (mode === "future" && recurrence)
    return (
      <QuestionForm
        {...shared}
        name={`${id}-future`}
        method="PATCH"
        endpoint={`/api/planning/recurrences/${recurrence.id}`}
        initial={recurrenceAnswers(start, { ...recurrence, ...prefill })}
        data={(values) => [
          { ...dataOf(values).amount!, question: x("newAmountQuestion") },
          ...pick(values, "from"),
          // Kept as they are unless the person opens them.
          ...pick(values, "name", "kind", "cadence", "startDate", "accountId")
            .concat(pick(values, "categoryId", "amountType", "endDate"))
            .map((datum) => ({
              ...datum,
              question: undefined,
              content: undefined,
            })),
        ]}
        build={(values) => ({
          action: "changeFuture",
          version: recurrence.version,
          from: values.from,
          details: recurrenceDetailsOf(values, recurrence.active),
        })}
        problems={recurrenceProblems}
        summary={(values) => (
          <>
            <RecurrenceMonths
              details={recurrenceDetailsOf(values)}
              since={String(values.from)}
            />
            <p className="mb-2 text-[13px] leading-5 text-muted-foreground">
              {x("futureNote", { date: day(String(values.from)) })}
            </p>
          </>
        )}
        submitLabel={t("changeFuture")}
      />
    );
  return (
    <QuestionForm
      {...shared}
      name={id}
      endpoint="/api/planning/recurrences"
      initial={recurrenceAnswers(start, prefill)}
      answered={!!prefill}
      data={(values) =>
        pick(
          values,
          "kind",
          "what",
          "cadence",
          "startDate",
          "accountId",
          "categoryId",
          "amountType",
          "endDate",
        )
      }
      lead={(answers) => (
        <RecurrenceSentence {...answers} accounts={accounts} />
      )}
      build={(values) => recurrenceDetailsOf(values)}
      problems={recurrenceProblems}
      summary={(values) => (
        <RecurrenceMonths details={recurrenceDetailsOf(values)} since={today} />
      )}
      submitLabel={t("createRecurrence")}
    />
  );
}

const usualCadences = [
  { interval: "1", unit: "month" },
  { interval: "1", unit: "week" },
  { interval: "2", unit: "week" },
  { interval: "1", unit: "year" },
] as const;

/** The usual rhythms in one tap; any other one opens its two fields. */
function CadenceStep({
  values,
  refused,
  onChange,
  onChoose,
}: {
  values: Values;
  refused: readonly string[];
  onChange: (patch: Partial<Values>) => void;
  onChoose: (patch: Partial<Values>) => void;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("Recurrence");
  const key = `${String(values.interval)}-${String(values.unit)}`;
  const usual = usualCadences.some(
    ({ interval, unit }) => `${interval}-${unit}` === key,
  );
  const [other, setOther] = useState(!usual);
  return (
    <>
      <ChoiceGrid
        label={x("cadenceQuestion")}
        value={other ? "other" : key}
        choices={[
          ...usualCadences.map(({ interval, unit }) => ({
            value: `${interval}-${unit}`,
            label: t("every", { unit, interval: Number(interval) }),
          })),
          { value: "other", label: x("otherCadence") },
        ]}
        onChoose={(value) => {
          if (value === "other") return setOther(true);
          const [interval, unit] = value.split("-") as [string, string];
          onChoose({ interval, unit });
        }}
      />
      {other && (
        <div className="grid grid-cols-2 gap-3">
          <FieldControl
            id="cadence-interval"
            field={{ name: "interval", label: t("interval"), type: "integer" }}
            value={values.interval}
            onChange={(interval) => onChange({ interval })}
            error={
              refused.includes("interval") &&
              x("intervalError", {
                max: intervalLimit[values.unit as RecurrenceUnit],
              })
            }
          />
          <FieldControl
            id="cadence-unit"
            field={{
              name: "unit",
              label: t("unit"),
              type: "select",
              options: recurrenceUnits.map((unit) => ({
                value: unit,
                label: t(`unit_${unit}`),
              })),
            }}
            value={values.unit}
            onChange={(unit) => onChange({ unit })}
          />
        </div>
      )}
    </>
  );
}
