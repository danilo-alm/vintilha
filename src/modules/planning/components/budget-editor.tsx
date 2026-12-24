"use client";
import { useFormatter, useTranslations } from "next-intl";
import { BigMoney } from "@/components/forms/big-money";
import type { Values } from "@/components/forms/fields";
import { RecordForm } from "@/components/forms/record-form";
import { ActionButton } from "@/components/forms/action-button";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormDialog } from "@/components/ui/form-dialog";
import { useSpendingFacts } from "@/lib/entity-selectors";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { StarterCategories } from "@/modules/transactions/components/starter-categories";
import { recentSpending, type Budget } from "../domain/budget";
import {
  budgetAnswers,
  budgetDetailsOf,
  budgetProblems,
} from "../read-models/budget-answers";
import { limitReading } from "../read-models/spending";

type BudgetRecord = Partial<Budget> & Pick<Budget, "id" | "version" | "name">;

/** Create form, contextual editing and archive/restore actions for one budget. */
export function BudgetEditor({
  budget,
  categories,
  defaultMonth,
  limited = [],
  restoreOnly = false,
}: {
  budget?: BudgetRecord;
  categories: { id: string; name: string }[];
  defaultMonth: string;
  /** Categories that already have a limit; null is the overall one. */
  limited?: readonly (string | null)[];
  restoreOnly?: boolean;
}) {
  const t = useTranslations("Planning");
  if (restoreOnly && budget)
    return (
      <ActionButton
        endpoint={`/api/planning/budgets/${budget.id}`}
        body={{ action: "archive", version: budget.version, archived: false }}
        label={t("restore")}
        reviewHref="/app/planning/budgets"
      />
    );
  const form = (
    <BudgetForm
      budget={budget}
      categories={categories}
      defaultMonth={defaultMonth}
      limited={limited}
    />
  );
  return budget ? (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <FormDialog
        title={`${t("edit")}: ${budget.name}`}
        triggerLabel={t("edit")}
        triggerVariant="outline"
        triggerIcon="pencil"
        description={t("budgetNote")}
      >
        {form}
      </FormDialog>
      <ActionButton
        endpoint={`/api/planning/budgets/${budget.id}`}
        body={{ action: "archive", version: budget.version, archived: true }}
        label={t("archive")}
        reviewHref="/app/planning/budgets"
      />
    </div>
  ) : (
    <div className="space-y-4">
      {categories.length === 0 && <StarterCategories />}
      {form}
    </div>
  );
}

/** What to limit, with what it already costs, and then the limit over the last three months. */
function BudgetForm({
  budget,
  categories,
  defaultMonth,
  limited,
}: {
  budget?: BudgetRecord;
  categories: { id: string; name: string }[];
  defaultMonth: string;
  limited: readonly (string | null)[];
}) {
  const t = useTranslations("Planning");
  const format = useFormatter();
  const facts = useSpendingFacts();
  const nameOf = (values: Values) =>
    categories.find(({ id }) => id === values.categoryId)?.name;
  const details = (values: Values) =>
    budgetDetailsOf(values, nameOf(values) ?? t("overallName"));
  const known = (id: string) => {
    if (limited.includes(id || null)) return t("alreadyLimited");
    const { average } = recentSpending(
      { categoryId: id || null, cardBase: "commitments" },
      facts,
    );
    return average && <MoneyValue value={average} />;
  };
  return (
    <RecordForm<BudgetRecord>
      record={budget}
      name="budget"
      url="/api/planning/budgets"
      recordKey="budget"
      answers={(record) => budgetAnswers(defaultMonth, record)}
      data={(values, record) => {
        const category = {
          name: "categoryId",
          label: t("budgetCategory"),
          type: "select" as const,
          options: [
            { value: "", label: t("overall") },
            ...categories.map(({ id, name }) => ({ value: id, label: name })),
          ],
        };
        return [
          {
            id: "categoryId",
            question: t("budgetQuestion"),
            help: t("budgetNote"),
            fields: [category],
            show: nameOf(values) ?? t("overall"),
            // Each average walks the history: only the question needs them.
            choices: record
              ? undefined
              : category.options.map(({ value, label }) => ({
                  value,
                  label,
                  detail: known(value),
                })),
          },
          {
            id: "limit",
            question: nameOf(values)
              ? t("limitQuestion", { category: nameOf(values)! })
              : t("limitQuestionOverall"),
            fields: [{ name: "limit", label: t("limit"), type: "money" }],
            content: record
              ? undefined
              : ({ refused, change }) => (
                  <LimitStep
                    values={values}
                    facts={facts}
                    refused={refused.includes("limit")}
                    onChange={(limit) => change({ limit })}
                  />
                ),
          },
          {
            id: "name",
            show: details(values).name,
            start: { name: details(values).name },
            fields: [{ name: "name", label: t("name"), type: "text", max: 80 }],
          },
          {
            id: "startMonth",
            fields: [
              { name: "startMonth", label: t("startMonth"), type: "month" },
            ],
          },
          {
            id: "carryOver",
            fields: [
              {
                name: "carryOver",
                label: t("carryOver"),
                type: "select",
                options: [
                  { value: "reset", label: t("carryNo") },
                  { value: "carry", label: t("carryYes") },
                ],
              },
            ],
          },
          {
            id: "cardBase",
            fields: [
              {
                name: "cardBase",
                label: t("cardBase"),
                type: "select",
                options: [
                  { value: "commitments", label: t("baseCommitments") },
                  { value: "consumption", label: t("baseConsumption") },
                ],
                hint: t("cardBaseHint"),
              },
            ],
          },
          {
            id: "alertPercent",
            label: t("alertLine"),
            show: `${String(values.alertPercent)}%`,
            fields: [
              {
                name: "alertPercent",
                label: t("alertPercent"),
                type: "integer",
                min: 1,
                max: 100,
              },
            ],
          },
        ];
      }}
      details={details}
      problems={(values) => budgetProblems(details(values))}
      message={(field) =>
        field === "limit"
          ? t("limitError")
          : field === "alertPercent"
            ? t("alertError")
            : undefined
      }
      summary={(values) => (
        <p className="mb-2 text-[13px] leading-5 text-muted-foreground">
          {t("budgetSummary", {
            month: format.dateTime(
              new Date(`${String(values.startMonth)}-15T12:00:00Z`),
              { month: "long", year: "numeric", timeZone: "UTC" },
            ),
            percent: String(values.alertPercent),
            rest: String(values.carryOver),
          })}
        </p>
      )}
      submitLabel={t("createBudget")}
      savedLabel={t("saved")}
      reviewHref="/app/planning/budgets"
    />
  );
}

/** The limit over what the last three months already cost. */
function LimitStep({
  values,
  facts,
  refused,
  onChange,
}: {
  values: Values;
  facts: ReturnType<typeof useSpendingFacts>;
  refused: boolean;
  onChange: (limit: string) => void;
}) {
  const t = useTranslations("Planning");
  const format = useFormatter();
  const { average, limit, limitShare, months, over } = limitReading(
    {
      categoryId: String(values.categoryId) || null,
      cardBase: values.cardBase as Budget["cardBase"],
    },
    String(values.limit),
    facts,
  );
  const month = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "short",
      timeZone: "UTC",
    });
  return (
    <>
      <Field
        id="budget-limit"
        label={t("limit")}
        error={refused && t("limitError")}
      >
        <BigMoney
          currency="BRL"
          autoComplete="off"
          value={String(values.limit)}
          onValueChange={onChange}
        />
      </Field>
      {average ? (
        <>
          <Button
            variant="soft"
            size="sm"
            className="max-w-full"
            onClick={() => onChange(average)}
          >
            {t("useAverage")} <MoneyValue value={average} />
          </Button>
          <div className="rounded-xl bg-subtle/60 p-3">
            {/* The names and amounts under the bars say the same as the drawing. */}
            <div className="relative h-24" aria-hidden="true">
              <div className="grid h-full grid-cols-3 items-end gap-3 px-4">
                {months.map((item) => (
                  <span
                    key={item.month}
                    className="min-h-0.5 rounded-t-md bg-data-2 transition-[height] duration-(--motion-move)"
                    style={{ height: `${item.share}%` }}
                  />
                ))}
              </div>
              {limitShare !== null && (
                <span
                  className="absolute inset-x-0 border-t-2 border-dashed border-foreground transition-[bottom] duration-(--motion-move)"
                  style={{ bottom: `${limitShare}%` }}
                />
              )}
            </div>
            <ul
              aria-label={t("lastMonths")}
              className="mt-1.5 grid grid-cols-3 gap-3 text-center text-xs leading-4"
            >
              {months.map((item) => (
                <li key={item.month} className="min-w-0">
                  <span className="text-muted-foreground">
                    {month(item.month)}
                  </span>{" "}
                  <MoneyValue
                    className="block font-medium [overflow-wrap:anywhere] whitespace-normal!"
                    value={item.amount}
                  />
                </li>
              ))}
            </ul>
            <p role="status" className="mt-3 text-[13px] leading-5">
              {limit === null
                ? t("limitCompare")
                : t("limitOver", { count: over! })}
            </p>
          </div>
        </>
      ) : (
        <p className="text-[13px] leading-5 text-muted-foreground">
          {t("noSpending")}
        </p>
      )}
    </>
  );
}
