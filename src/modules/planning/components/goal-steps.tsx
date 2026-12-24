"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { ChoiceGrid } from "@/components/forms/choices";
import { FieldControl } from "@/components/forms/field-control";
import type { Values } from "@/components/forms/fields";
import { DateChoice } from "@/components/forms/question-form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field";
import { useRecordDay } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { BudgetEntry } from "../domain/budget";
import {
  categoryAverages,
  essentialsOf,
  goalReading,
  isEmergency,
  usualDeadlines,
} from "../read-models/goal-answers";

/** Usual deadlines in one tap, any other day in the calendar, or none. */
export function DeadlineStep({
  value,
  today,
  onChoose,
}: {
  value: string;
  today: string;
  onChoose: (deadline: string) => void;
}) {
  const x = useTranslations("GoalFlow");
  const day = useRecordDay();
  const usual = usualDeadlines(today);
  const [picking, setPicking] = useState(
    !!value && !usual.some(({ date }) => date === value),
  );
  return (
    <>
      <ChoiceGrid
        label={x("deadlineQuestion_goal")}
        value={picking ? "date" : value}
        choices={[
          ...usual.map(({ months, date }) => ({
            value: date,
            label: x("inMonths", { count: months }),
            detail: day(date),
          })),
          { value: "date", label: x("pickDate") },
          { value: "none", label: x("noDeadline") },
        ]}
        onChoose={(chosen) => {
          if (chosen === "date") return setPicking(true);
          onChoose(chosen === "none" ? "" : chosen);
        }}
      />
      {picking && <DateChoice value={value} onChoose={onChoose} />}
    </>
  );
}

const usualMonths = ["3", "6", "12"];
/** How long the reserve has to last. */
export function MonthsStep({
  value,
  refused,
  onChange,
  onChoose,
}: {
  value: string;
  refused: boolean;
  onChange: (months: string) => void;
  onChoose: (months: string) => void;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("GoalFlow");
  const [other, setOther] = useState(!!value && !usualMonths.includes(value));
  return (
    <>
      <ChoiceGrid
        label={x("monthsQuestion")}
        value={other ? "other" : value}
        choices={[
          ...usualMonths.map((months) => ({
            value: months,
            label: x("months", { count: Number(months) }),
          })),
          { value: "other", label: x("otherMonths") },
        ]}
        onChoose={(chosen) =>
          chosen === "other" ? setOther(true) : onChoose(chosen)
        }
      />
      {other ? (
        <FieldControl
          id="goal-months"
          field={{
            name: "emergencyMonths",
            label: t("emergencyMonths"),
            type: "integer",
          }}
          value={value}
          onChange={(months) => onChange(String(months))}
          error={refused && x("monthsError")}
        />
      ) : (
        refused && <FieldError>{x("monthsError")}</FieldError>
      )}
    </>
  );
}

/** What one month costs: added from categories, by what they usually cost, or typed. */
export function EssentialsStep({
  values,
  categories,
  entries,
  today,
  refused,
  onChange,
}: {
  values: Values;
  categories: { id: string; name: string }[];
  entries: readonly BudgetEntry[];
  today: string;
  refused: boolean;
  onChange: (patch: Partial<Values>) => void;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("GoalFlow");
  const [typing, setTyping] = useState(
    !!values.essentialMonthly || categories.length === 0,
  );
  const chosen = essentialsOf(values);
  return (
    <>
      {typing ? (
        <FieldControl
          id="goal-monthly"
          field={{
            name: "essentialMonthly",
            label: x("manualLabel"),
            type: "money",
          }}
          focus
          value={values.essentialMonthly}
          onChange={(essentialMonthly) => onChange({ essentialMonthly })}
          error={refused && x("amountError")}
        />
      ) : (
        <fieldset>
          <legend className="sr-only">{t("essentialCategories")}</legend>
          <ul className="max-h-72 overflow-auto rounded-xl border border-divider px-3 py-1">
            {categoryAverages(categories, entries, today).map((category) => (
              <li
                key={category.id}
                className="flex items-center justify-between gap-3"
              >
                <Checkbox
                  label={category.name}
                  checked={chosen.includes(category.id)}
                  onChange={(event) =>
                    onChange({
                      essentialCategoryIds: (event.target.checked
                        ? [...chosen, category.id]
                        : chosen.filter((id) => id !== category.id)
                      ).join("|"),
                    })
                  }
                />
                {category.average && (
                  <span className="shrink-0 text-[13px] text-muted-foreground">
                    <MoneyValue value={category.average} />
                  </span>
                )}
              </li>
            ))}
          </ul>
          {refused && <FieldError>{x("essentialsError")}</FieldError>}
        </fieldset>
      )}
      {categories.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="-ms-3"
          onClick={() => {
            onChange(
              typing ? { essentialMonthly: "" } : { essentialCategoryIds: "" },
            );
            setTyping(!typing);
          }}
        >
          {x(typing ? "useCategories" : "typeAmount")}
        </Button>
      )}
      <ReserveSum values={values} entries={entries} today={today} />
    </>
  );
}

/** One month times how many: the reserve as a sum that closes. */
function ReserveSum({
  values,
  entries,
  today,
}: {
  values: Values;
  entries: readonly BudgetEntry[];
  today: string;
}) {
  const x = useTranslations("GoalFlow");
  const { emergency, target } = goalReading(values, entries, today);
  if (!emergency || !target)
    return (
      <p
        role="status"
        className="text-[13px] leading-5 text-muted-foreground empty:hidden"
      >
        {essentialsOf(values).length > 0 && x("noAverage")}
      </p>
    );
  return (
    <dl
      role="status"
      className="mb-3 space-y-1 rounded-xl bg-subtle/60 p-3 text-[13px] leading-5 [&>div]:flex [&>div]:flex-wrap [&>div]:justify-between [&>div]:gap-x-3"
    >
      <div>
        <dt className="text-muted-foreground">{x("oneMonth")}</dt>
        <dd>
          <MoneyValue value={emergency.monthlyBase} />
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">{x("monthsKept")}</dt>
        <dd className="tabular-nums">× {String(values.emergencyMonths)}</dd>
      </div>
      <div className="border-t border-divider pt-1 text-base font-semibold">
        <dt>{x("reserve")}</dt>
        <dd>
          <MoneyValue value={target} />
        </dd>
      </div>
    </dl>
  );
}

const maxSteps = 12;
/** The climb to the target, one step a month, and how much each one asks for. */
export function GoalFigure({
  values,
  entries,
  today,
}: {
  values: Values;
  entries: readonly BudgetEntry[];
  today: string;
}) {
  const x = useTranslations("GoalFlow");
  const { target, monthlyNeeded, monthsLeft } = goalReading(
    values,
    entries,
    today,
  );
  if (isEmergency(values) && !monthlyNeeded)
    return <ReserveSum values={values} entries={entries} today={today} />;
  const steps = Math.min(monthsLeft || maxSteps, maxSteps);
  return (
    <div className="mb-3 rounded-xl bg-subtle/60 p-3">
      <div aria-hidden="true" className="flex h-16 items-end gap-1">
        {Array.from({ length: steps }, (_, index) => (
          <span
            key={index}
            className={cn(
              "flex-1 rounded-t-sm",
              monthlyNeeded ? "bg-data-2" : "bg-data-soft",
            )}
            style={{ height: `${((index + 1) / steps) * 100}%` }}
          />
        ))}
      </div>
      <p className="mt-3 text-[13px] leading-5">
        {monthlyNeeded && monthsLeft
          ? x.rich("monthly", {
              count: monthsLeft,
              amount: () => (
                <MoneyValue
                  className="block text-2xl leading-9 font-semibold"
                  value={monthlyNeeded}
                />
              ),
              target: () => <MoneyValue value={target} />,
            })
          : x.rich(values.deadline ? "pastDeadline" : "openEnded", {
              target: () => <MoneyValue value={target} />,
            })}
      </p>
    </div>
  );
}
