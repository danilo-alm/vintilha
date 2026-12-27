"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { ActionButton } from "@/components/forms/action-button";
import {
  answerLines,
  InputLine,
  MenuLine,
  PillLine,
} from "@/components/forms/answer-lines";
import { BigMoney } from "@/components/forms/big-money";
import { OneScreenForm } from "@/components/forms/one-screen-form";
import { useFormDraft } from "@/components/forms/use-form-draft";
import { Button } from "@/components/ui/button";
import { MonthField } from "@/components/ui/date-field";
import { Disclosure } from "@/components/ui/disclosure";
import { Field } from "@/components/ui/field";
import { FormDialog } from "@/components/ui/form-dialog";
import { useFormDialog } from "@/components/ui/form-dialog-context";
import { useSpendingFacts } from "@/lib/entity-selectors";
import { focusFirstInvalid } from "@/lib/focus-first-invalid";
import { notify } from "@/lib/notify";
import { categoryOptions } from "@/modules/transactions/components/category-options";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { useMutation } from "@/modules/transactions/components/mutation";
import { StarterCategories } from "@/modules/transactions/components/starter-categories";
import { groupsFirst } from "@/modules/transactions/domain/categories";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";
import type { Budget } from "../domain/budget";
import {
  budgetAnswers,
  budgetDetailsOf,
  budgetProblems,
} from "../read-models/budget-answers";
import { limitReading } from "../read-models/spending";

type BudgetRecord = Partial<Budget> & Pick<Budget, "id" | "version" | "name">;
export interface PlanCategory {
  id: string;
  name: string;
  icon: LabelIconKey;
  parentId: string | null;
}
const review = "/app/planning/budgets";
/** The answer that means everything: the empty text is a limit still without a subject. */
const everything = "all";

/** Create form, contextual editing and archive/restore actions for one budget. */
export function BudgetEditor({
  budget,
  categories,
  defaultMonth,
  limited = [],
  suggested,
  restoreOnly = false,
}: {
  budget?: BudgetRecord;
  categories: readonly PlanCategory[];
  defaultMonth: string;
  /** Categories that already have a limit; null is the overall one. */
  limited?: readonly (string | null)[];
  /** The category that a new limit starts from. */
  suggested?: string;
  restoreOnly?: boolean;
}) {
  const t = useTranslations("Planning");
  if (restoreOnly && budget)
    return (
      <ActionButton
        endpoint={`/api/planning/budgets/${budget.id}`}
        body={{ action: "archive", version: budget.version, archived: false }}
        label={t("restore")}
        reviewHref={review}
      />
    );
  const form = (
    <BudgetForm
      budget={budget}
      categories={categories}
      defaultMonth={defaultMonth}
      limited={limited}
      suggested={suggested}
    />
  );
  return budget ? (
    <div className="flex flex-wrap items-center gap-2">
      <FormDialog
        title={`${t("edit")}: ${budget.name}`}
        triggerLabel={t("edit")}
        triggerVariant="soft"
        triggerSize="sm"
        triggerIcon="none"
        description={t("budgetNote")}
      >
        {form}
      </FormDialog>
      <ActionButton
        endpoint={`/api/planning/budgets/${budget.id}`}
        body={{ action: "archive", version: budget.version, archived: true }}
        label={t("archive")}
        variant="text"
        reviewHref={review}
      />
    </div>
  ) : (
    <div className="space-y-4">
      {categories.length === 0 && <StarterCategories />}
      {form}
    </div>
  );
}

/** What to limit and how much, over what it usually costs. */
function BudgetForm({
  budget,
  categories,
  defaultMonth,
  limited,
  suggested,
}: {
  budget?: BudgetRecord;
  categories: readonly PlanCategory[];
  defaultMonth: string;
  limited: readonly (string | null)[];
  suggested?: string;
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const router = useRouter();
  const dialog = useFormDialog();
  const facts = useSpendingFacts();
  const { pending, error, send, create } = useMutation();
  const [requestId] = useState(() => crypto.randomUUID());
  const [refused, setRefused] = useState(false);
  const start = budgetAnswers(defaultMonth, budget);
  const { values, change, finish } = useFormDraft(
    budget ? `budget-${budget.id}` : `budget-${suggested ?? "new"}`,
    {
      ...start,
      categoryId: budget
        ? (budget.categoryId ?? everything)
        : (suggested ?? ""),
    },
  );
  const answers = {
    ...values,
    categoryId: values.categoryId === everything ? "" : values.categoryId,
  };
  const nameOf = (id: string) => categories.find((c) => c.id === id)?.name;
  const details = budgetDetailsOf(
    answers,
    nameOf(answers.categoryId) ?? t("overallName"),
  );
  const problems = [
    ...budgetProblems(details),
    ...(values.categoryId ? [] : ["categoryId"]),
  ];
  const wrong = (field: string) => refused && problems.includes(field);
  const free = groupsFirst(categories).filter(
    ({ id }) => !limited.includes(id),
  );
  const taken = categories.filter(({ id }) => limited.includes(id));
  const options = [
    ...(limited.includes(null)
      ? []
      : [{ value: everything, label: t("overall") }]),
    ...free.map(({ id, name, icon }) => ({
      value: id,
      label: name,
      icon: <LabelIcon icon={icon} />,
    })),
  ];
  const reading = limitReading(
    {
      categoryId: answers.categoryId || null,
      cardBase: answers.cardBase as Budget["cardBase"],
    },
    answers.limit,
    facts,
  );
  const save = async (form: HTMLFormElement) => {
    if (problems.length) {
      setRefused(true);
      focusFirstInvalid(form);
      return;
    }
    const saved = budget
      ? await send(`/api/planning/budgets/${budget.id}`, "PATCH", {
          action: "edit",
          version: budget.version,
          details,
        })
      : await create("/api/planning/budgets", details, requestId);
    if (!saved) return;
    finish();
    if (dialog) dialog.complete(t("saved"));
    else notify(t("saved"));
    router.refresh();
  };
  const more = (
    <ul className={answerLines}>
      <InputLine
        label={t("name")}
        maxLength={80}
        placeholder={details.name}
        value={values.name}
        onChange={(event) => change({ name: event.target.value })}
      />
      <li className="min-w-0 px-2 py-1.5">
        <Field label={t("startMonth")}>
          <MonthField
            value={values.startMonth}
            onChange={(event) => change({ startMonth: event.target.value })}
          />
        </Field>
      </li>
      <MenuLine
        name="carryOver"
        label={t("carryOver")}
        options={[
          { value: "reset", label: t("carryNo") },
          { value: "carry", label: t("carryYes") },
        ]}
        value={values.carryOver}
        onChoose={(carryOver) => change({ carryOver })}
      />
      <MenuLine
        name="cardBase"
        label={t("cardBase")}
        help={t("cardBaseHint")}
        options={[
          { value: "commitments", label: t("baseCommitments") },
          { value: "consumption", label: t("baseConsumption") },
        ]}
        value={values.cardBase}
        onChoose={(cardBase) => change({ cardBase })}
      />
      <InputLine
        label={t("alertPercent")}
        inputMode="numeric"
        maxLength={3}
        value={values.alertPercent}
        error={wrong("alertPercent") && t("alertError")}
        onChange={(event) => change({ alertPercent: event.target.value })}
      />
    </ul>
  );
  return (
    <OneScreenForm
      legend={budget ? `${t("edit")}: ${budget.name}` : t("newBudget")}
      submitLabel={t(budget ? "saveChanges" : "createBudget")}
      pending={pending}
      error={error}
      reviewHref={review}
      onSubmit={(form) => void save(form)}
    >
      {!budget && (
        <PillLine
          name="categoryId"
          label={p("limitWhat")}
          quick={free.slice(0, 3).map(({ id }) => id)}
          options={options}
          value={values.categoryId}
          more={p("another")}
          onChoose={(categoryId) => change({ categoryId })}
          error={wrong("categoryId") && p("limitWhatError")}
        />
      )}
      <Field label={p("limitMonth")} error={wrong("limit") && t("limitError")}>
        <BigMoney
          currency="BRL"
          autoComplete="off"
          value={values.limit}
          onValueChange={(limit) => change({ limit })}
        />
      </Field>
      {values.categoryId &&
        (reading.average ? (
          <div>
            <p className="flex items-baseline justify-between gap-3 text-sm leading-5 text-muted-foreground">
              {p("usualSpending")}
              <MoneyValue
                value={reading.average}
                className="text-base leading-6 font-semibold text-foreground"
              />
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
              <Button
                variant="soft"
                size="sm"
                onClick={() => change({ limit: reading.average! })}
              >
                <span>
                  {p.rich("useAmount", {
                    amount: () => <MoneyValue value={reading.average} />,
                  })}
                </span>
              </Button>
              {reading.limit !== null && (
                <p
                  role="status"
                  className="text-[13px] leading-[1.125rem] text-muted-foreground"
                >
                  {t("limitOver", { count: reading.over! })}
                </p>
              )}
            </div>
          </div>
        ) : (
          <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
            {t("noSpending")}
          </p>
        ))}
      {budget ? (
        <ul className={answerLines}>
          <MenuLine
            name="categoryId"
            label={t("budgetCategory")}
            options={[
              { value: everything, label: t("overall") },
              ...categoryOptions(categories),
            ]}
            value={values.categoryId}
            onChoose={(categoryId) => change({ categoryId })}
          />
        </ul>
      ) : (
        taken.length > 0 && (
          <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
            {p("alreadyHave", {
              count: taken.length,
              names: format.list(taken.map(({ name }) => name)),
            })}
          </p>
        )
      )}
      {budget ? (
        more
      ) : (
        <Disclosure
          summary={p("limitDetails")}
          open={wrong("alertPercent") || undefined}
        >
          {more}
        </Disclosure>
      )}
    </OneScreenForm>
  );
}
