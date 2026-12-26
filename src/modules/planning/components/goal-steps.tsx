"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { FieldControl } from "@/components/forms/field-control";
import type { Values } from "@/components/forms/fields";
import { GoalTrail } from "@/components/financial/goal-trail";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError } from "@/components/ui/field";
import { useDayMonth } from "@/lib/use-day-month";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { BudgetEntry } from "../domain/budget";
import {
  categoryAverages,
  essentialsOf,
  goalReading,
} from "../read-models/goal-answers";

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
          variant="text"
          size="sm"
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

/** The way to the target: today, how much a month and the day it ends. */
export function GoalFigure({
  values,
  entries,
  today,
}: {
  values: Values;
  entries: readonly BudgetEntry[];
  today: string;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("GoalFlow");
  const p = useTranslations("Plans");
  const day = useDayMonth();
  const { target, monthlyNeeded } = goalReading(values, entries, today);
  if (!target) return null;
  return (
    <div role="status">
      <GoalTrail
        percent={0}
        label={t("goalProgress", { name: String(values.name) })}
      />
      {monthlyNeeded ? (
        <p className="mt-2 flex justify-between gap-3 text-sm leading-5 text-muted-foreground">
          <span>{p("todayLower")}</span>
          <strong className="font-semibold text-foreground">
            {p.rich("perMonth", {
              amount: () => <MoneyValue value={monthlyNeeded} />,
            })}
          </strong>
          <span>{day(String(values.deadline))}</span>
        </p>
      ) : (
        <p className="mt-2 text-sm leading-5 text-muted-foreground">
          {x.rich(values.deadline ? "pastDeadline" : "openEnded", {
            target: () => <MoneyValue value={target} />,
          })}
        </p>
      )}
    </div>
  );
}
