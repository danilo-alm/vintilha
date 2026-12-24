"use client";
import { useTranslations } from "next-intl";
import type { Field, Values } from "@/components/forms/fields";
import { RecordForm } from "@/components/forms/record-form";
import { ResourceForm, normalizeMoney } from "@/components/forms/resource-form";
import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/ui/form-dialog";
import {
  AgendaIcon,
  GoalIcon,
  SavingsIcon,
  type IconComponent,
} from "@/components/icons";
import { IconTile } from "@/components/ui/icon-tile";
import { useSpendingFacts } from "@/lib/entity-selectors";
import { useRecordDay } from "@/lib/use-day-month";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { goalKinds, type Goal, type GoalKind } from "../domain/goal";
import {
  essentialsOf,
  goalAnswers,
  goalDetailsOf,
  goalProblems,
  goalReading,
  isEmergency,
} from "../read-models/goal-answers";
import {
  DeadlineStep,
  EssentialsStep,
  GoalFigure,
  MonthsStep,
} from "./goal-steps";

const kindIcon: Record<GoalKind, IconComponent> = {
  goal: GoalIcon,
  provision: AgendaIcon,
  emergency: SavingsIcon,
};

type GoalRecord = Omit<Goal, "contributions">;

export function GoalEditor({
  goal,
  accounts,
  categories,
}: {
  goal?: GoalRecord;
  accounts: { id: string; nickname: string }[];
  categories: { id: string; name: string }[];
}) {
  const t = useTranslations("Planning");
  const form = (
    <GoalForm goal={goal} accounts={accounts} categories={categories} />
  );
  if (!goal) return form;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <FormDialog
        title={`${t("edit")}: ${goal.name}`}
        triggerLabel={t("edit")}
        triggerVariant="outline"
        triggerIcon="pencil"
      >
        {form}
      </FormDialog>
      <div className="contents">
        {goal.status === "active" ? (
          <>
            <ActionButton
              endpoint={`/api/planning/goals/${goal.id}`}
              body={{
                action: "setStatus",
                version: goal.version,
                status: "completed",
              }}
              label={t("complete")}
              variant="outline"
              reviewHref="/app/planning/goals"
            />
            <ActionButton
              endpoint={`/api/planning/goals/${goal.id}`}
              body={{
                action: "setStatus",
                version: goal.version,
                status: "archived",
              }}
              label={t("archive")}
              reviewHref="/app/planning/goals"
            />
          </>
        ) : (
          <ActionButton
            endpoint={`/api/planning/goals/${goal.id}`}
            body={{
              action: "setStatus",
              version: goal.version,
              status: "active",
            }}
            label={t("reopen")}
            reviewHref="/app/planning/goals"
          />
        )}
      </div>
    </div>
  );
}

/** What the money is for decides the questions; the figure says how much to set aside a month. */
function GoalForm({
  goal,
  accounts,
  categories,
}: {
  goal?: GoalRecord;
  accounts: { id: string; nickname: string }[];
  categories: { id: string; name: string }[];
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("GoalFlow");
  const day = useRecordDay();
  const { entries, today } = useSpendingFacts();
  const usualName = (values: Values) =>
    isEmergency(values) ? t("kind_emergency") : "";
  const details = (values: Values) => goalDetailsOf(values, usualName(values));
  const goalKind = (values: Values) =>
    values.kind === "provision" ? "provision" : "goal";
  return (
    <RecordForm<GoalRecord>
      record={goal}
      name="goal"
      url="/api/planning/goals"
      recordKey="goal"
      answers={goalAnswers}
      data={(values, record) => {
        const emergency = isEmergency(values);
        const months: Field = {
          name: "emergencyMonths",
          label: t("emergencyMonths"),
          type: "integer",
          min: 1,
          max: 60,
          when: isEmergency,
        };
        const essentials: Field = {
          name: "essentialCategoryIds",
          label: t("essentialCategories"),
          type: "multi",
          options: categories.map((c) => ({ value: c.id, label: c.name })),
          hint: t("essentialHint"),
          optional: true,
          when: isEmergency,
        };
        const manual: Field = {
          name: "essentialMonthly",
          label: t("essentialMonthly"),
          type: "money",
          optional: true,
          when: isEmergency,
          hint: t("essentialMonthlyHint"),
        };
        return [
          {
            id: "kind",
            question: x("kindQuestion"),
            help: t("goalKindHint"),
            // A bill needs its due date even when the goal before had none.
            clears: ["deadline"],
            fields: [
              {
                name: "kind",
                label: t("goalKind"),
                type: "select",
                options: goalKinds.map((kind) => ({
                  value: kind,
                  label: t(`kind_${kind}`),
                })),
                hint: t("goalKindHint"),
              },
            ],
            choices: goalKinds.map((kind) => ({
              value: kind,
              label: x(`kind_${kind}`),
              note: x(`kindNote_${kind}`),
              mark: <IconTile size="sm" icon={kindIcon[kind]} />,
            })),
          },
          {
            id: "name",
            question: emergency
              ? undefined
              : x(`nameQuestion_${goalKind(values)}`),
            show: details(values).name || null,
            start: { name: details(values).name },
            fields: [{ name: "name", label: t("name"), type: "text", max: 80 }],
          },
          {
            id: "target",
            question: emergency
              ? undefined
              : x(`targetQuestion_${goalKind(values)}`),
            fields: [
              {
                name: "target",
                label: t("target"),
                type: "money",
                when: (v) => !isEmergency(v),
              },
            ],
          },
          {
            id: "deadline",
            question: emergency
              ? undefined
              : x(`deadlineQuestion_${goalKind(values)}`),
            show: values.deadline
              ? day(String(values.deadline))
              : record || emergency
                ? null
                : x("noDeadline"),
            fields: [
              {
                name: "deadline",
                label: t("deadline"),
                type: "date",
                optional: values.kind !== "provision",
                hint: t("deadlineHint"),
              },
            ],
            tapped: true,
            content:
              record || values.kind !== "goal"
                ? undefined
                : ({ choose }) => (
                    <DeadlineStep
                      value={String(values.deadline)}
                      today={today}
                      onChoose={(deadline) => choose({ deadline })}
                    />
                  ),
          },
          {
            id: "emergencyMonths",
            question: emergency ? x("monthsQuestion") : undefined,
            label: x("monthsLine"),
            fields: [months],
            show: values.emergencyMonths
              ? x("months", { count: Number(values.emergencyMonths) })
              : null,
            content: record
              ? undefined
              : ({ refused, change, choose }) => (
                  <MonthsStep
                    value={String(values.emergencyMonths)}
                    refused={refused.includes("emergencyMonths")}
                    onChange={(emergencyMonths) => change({ emergencyMonths })}
                    onChoose={(emergencyMonths) => choose({ emergencyMonths })}
                  />
                ),
          },
          {
            id: "essentials",
            question: emergency ? x("essentialsQuestion") : undefined,
            help: t("essentialHint"),
            label: x("essentialsLine"),
            show: record ? (
              essentialsOf(values).length > 0 ? (
                x("categories", { count: essentialsOf(values).length })
              ) : null
            ) : (
              <MoneyValue
                value={
                  goalReading(values, entries, today).emergency?.monthlyBase ??
                  null
                }
              />
            ),
            fields: record ? [essentials] : [essentials, manual],
            content: record
              ? undefined
              : ({ refused, change }) => (
                  <EssentialsStep
                    values={values}
                    categories={categories}
                    entries={entries}
                    today={today}
                    refused={refused.length > 0}
                    onChange={change}
                  />
                ),
          },
          // Its own line afterwards; while creating, it is part of the question above.
          ...(record
            ? [
                {
                  id: "essentialMonthly",
                  label: x("manualLine"),
                  fields: [manual],
                },
              ]
            : []),
          {
            id: "accountId",
            label: x("accountLine"),
            fields: [
              {
                name: "accountId",
                label: t("reserveAccount"),
                type: "select",
                options: [
                  { value: "", label: t("none") },
                  ...accounts.map((a) => ({ value: a.id, label: a.nickname })),
                ],
                hint: t("reserveAccountHint"),
              },
            ],
          },
          {
            id: "categoryId",
            label: x("categoryLine"),
            fields: [
              {
                name: "categoryId",
                label: t("provisionCategory"),
                type: "select",
                options: [
                  { value: "", label: t("none") },
                  ...categories.map((c) => ({ value: c.id, label: c.name })),
                ],
                when: (v) => v.kind === "provision",
              },
            ],
          },
          {
            id: "priority",
            fields: [
              {
                name: "priority",
                label: t("priority"),
                type: "select",
                options: (["1", "2", "3"] as const).map((value) => ({
                  value,
                  label: t(`priority_${value}`),
                })),
              },
            ],
          },
        ];
      }}
      details={details}
      problems={(values) => goalProblems(details(values))}
      message={(field, values) =>
        field === "target" || field === "essentialMonthly"
          ? x(
              isEmergency(values) && !values.essentialMonthly
                ? "essentialsError"
                : "amountError",
            )
          : field === "essentialCategoryIds"
            ? x("essentialsError")
            : field === "emergencyMonths"
              ? x("monthsError")
              : field === "name"
                ? x("nameError")
                : field === "deadline"
                  ? x("deadlineError")
                  : undefined
      }
      summary={(values) => (
        <GoalFigure values={values} entries={entries} today={today} />
      )}
      submitLabel={t("createGoal")}
      savedLabel={t("saved")}
      reviewHref="/app/planning/goals"
    />
  );
}

/** The next step of a goal: record money set aside for it. */
export function GoalContribution({
  goal,
  today,
}: {
  goal: Omit<Goal, "contributions">;
  today: string;
}) {
  const t = useTranslations("Planning");
  return (
    <FormDialog
      title={`${t("contribute")}: ${goal.name}`}
      triggerLabel={t("contributeShort")}
      triggerVariant="soft"
      triggerIcon="plus"
      description={t("reserveStaysInBalance")}
    >
      <ResourceForm
        id={`contribute-${goal.id}`}
        fields={[
          { name: "date", label: t("date"), type: "date" },
          {
            name: "amount",
            label: t("contributionAmount"),
            type: "signed-money",
            hint: t("contributionHint"),
          },
          {
            name: "note",
            label: t("note"),
            type: "text",
            max: 200,
            optional: true,
            wide: true,
          },
        ]}
        initial={{ date: today, amount: "", note: "" }}
        endpoint={`/api/planning/goals/${goal.id}`}
        method="PATCH"
        build={(v, requestId) => ({
          action: "contribute",
          version: goal.version,
          requestId,
          date: v.date,
          amount: normalizeMoney(String(v.amount)),
          note: String(v.note).trim(),
        })}
        submitLabel={t("registerContribution")}
        savingLabel={t("saving")}
        savedLabel={t("saved")}
        invalidLabel={t("invalidField")}
        reviewHref="/app/planning/goals"
        resetOnSuccess
        idempotent
      />
    </FormDialog>
  );
}
