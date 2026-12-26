"use client";
import { inset } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { notify } from "@/lib/notify";
import { MoneyInput } from "@/components/ui/money-input";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { Stat, StatGrid } from "@/components/ui/stat";
import { TableFrame } from "@/components/ui/table-frame";
import { Select } from "@/components/ui/select";
import { FormDialogCancel, useFormDialog } from "@/components/ui/form-dialog";
import { normalizeMoney } from "@/components/forms/resource-form";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  MutationError,
  useMutation,
} from "@/modules/transactions/components/mutation";
import type { Adjustment, SeriesPoint } from "../domain/projection";
import type { Scenario } from "../application/planning";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MonthField } from "@/components/ui/date-field";
import { FieldLegend } from "@/components/ui/field";

type Row = {
  key: number;
  type: Adjustment["type"];
  name: string;
  amount: string;
  installments: string;
  startMonth: string;
  endMonth: string;
  categoryId: string;
  percent: string;
};
export interface ScenarioRun {
  months: string[];
  baseline: SeriesPoint[];
  scenario: SeriesPoint[];
  comparison: {
    endBalanceDifference: string | null;
    totalNetDifference: string;
    baselineDeficits: string[];
    scenarioDeficits: string[];
  };
  premises: { startBalanceKnown: boolean };
}
const whole = (value: string, min: number, max: number) =>
  /^\d{1,3}$/.test(value.trim()) &&
  Number(value) >= min &&
  Number(value) <= max;
/** The fields of an adjustment the simulation cannot use, each named by its own message. */
function rowProblems(row: Row) {
  const amount = normalizeMoney(row.amount);
  return {
    amount: row.type !== "category-cut" && !/[1-9]/.test(amount),
    installments: row.type === "purchase" && !whole(row.installments, 1, 48),
    category: row.type === "category-cut" && !row.categoryId,
    percent: row.type === "category-cut" && !whole(row.percent, 1, 100),
    startMonth: !row.startMonth,
    endMonth:
      row.type !== "purchase" &&
      !!row.endMonth &&
      row.endMonth < row.startMonth,
  };
}
const blank = (month: string, key: number): Row => ({
  key,
  type: "purchase",
  name: "",
  amount: "",
  installments: "1",
  startMonth: month,
  endMonth: "",
  categoryId: "",
  percent: "10",
});

/** Draft scenarios are simulated on the server; nothing here creates a real movement. */
export function ScenarioBuilder({
  categories,
  month,
  scenario,
}: {
  categories: { id: string; name: string }[];
  month: string;
  scenario?: Scenario;
}) {
  const t = useTranslations("Planning");
  const router = useRouter();
  const dialog = useFormDialog();
  const id = useId();
  const nextKey = useRef(scenario?.adjustments.length ?? 1);
  const run = useMutation();
  const save = useMutation();
  const [name, setName] = useState(scenario?.name ?? "");
  const [horizon, setHorizon] = useState(String(scenario?.horizon ?? 6));
  const [rows, setRows] = useState<Row[]>(() =>
    scenario
      ? scenario.adjustments.map((adjustment, index) => ({
          ...blank(adjustment.startMonth, index),
          ...adjustment,
          amount: "amount" in adjustment ? adjustment.amount : "",
          installments:
            "installments" in adjustment
              ? String(adjustment.installments)
              : "1",
          endMonth: "endMonth" in adjustment ? (adjustment.endMonth ?? "") : "",
          categoryId: "categoryId" in adjustment ? adjustment.categoryId : "",
          percent: "percent" in adjustment ? String(adjustment.percent) : "10",
        }))
      : [blank(month, 0)],
  );
  const [result, setResult] = useState<ScenarioRun | null>(null);
  /** Problems show after the first attempt and leave as each field is fixed. */
  const [checked, setChecked] = useState(false);
  const pending = run.pending || save.pending;
  const badHorizon = !whole(horizon, 3, 24);
  const invalid =
    badHorizon || rows.some((r) => Object.values(rowProblems(r)).some(Boolean));
  const update = (key: number, patch: Partial<Row>) =>
    setRows((current) =>
      current.map((r) => (r.key === key ? { ...r, ...patch } : r)),
    );
  const draft = () => {
    const adjustments = rows.map((r) => {
      const common = {
        name: r.name.trim() || t(`adj_${r.type}`),
        startMonth: r.startMonth,
      };
      const end = r.endMonth || null;
      if (r.type === "purchase")
        return {
          type: r.type,
          ...common,
          amount: normalizeMoney(r.amount),
          installments: Number(r.installments),
        };
      if (r.type === "category-cut")
        return {
          type: r.type,
          ...common,
          categoryId: r.categoryId,
          percent: Number(r.percent),
          endMonth: end,
        };
      return {
        type: r.type,
        ...common,
        amount: normalizeMoney(r.amount),
        endMonth: end,
      };
    });
    return {
      name: name.trim() || t("scenarioDefaultName"),
      horizon: Number(horizon),
      adjustments,
    };
  };
  return (
    <div className="min-w-0" aria-busy={pending}>
      <fieldset
        disabled={pending}
        className="min-w-0"
        aria-label={t("scenario")}
      >
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field id={`${id}-scenario-name`} label={t("name")}>
            <Input
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field
            id={`${id}-scenario-horizon`}
            label={t("horizon")}
            error={checked && badHorizon && t("scenarioError_horizon")}
          >
            <Input
              inputMode="numeric"
              value={horizon}
              onChange={(e) => setHorizon(e.target.value)}
            />
          </Field>
        </div>
        <ul className="mt-3.5 space-y-3">
          {rows.map((row, index) => {
            const problems = rowProblems(row);
            const error = (name: keyof typeof problems) =>
              checked && problems[name] && t(`scenarioError_${name}`);
            return (
              <li key={row.key} className="rounded-lg bg-subtle/60 p-3">
                <fieldset className="grid gap-3 sm:grid-cols-2">
                  <FieldLegend className="mb-0">
                    {t("adjustment", { number: index + 1 })}
                  </FieldLegend>
                  <Field
                    id={`${id}-adj-type-${row.key}`}
                    label={t("adjustmentType")}
                  >
                    <Select
                      value={row.type}
                      onValueChange={(value) =>
                        update(row.key, { type: value as Row["type"] })
                      }
                      options={(
                        [
                          "purchase",
                          "recurring-expense",
                          "income-change",
                          "category-cut",
                        ] as const
                      ).map((v) => ({ value: v, label: t(`adj_${v}`) }))}
                    />
                  </Field>
                  <Field id={`${id}-adj-name-${row.key}`} label={t("name")}>
                    <Input
                      maxLength={80}
                      value={row.name}
                      onChange={(e) =>
                        update(row.key, { name: e.target.value })
                      }
                    />
                  </Field>
                  {row.type !== "category-cut" && (
                    <Field
                      id={`${id}-adj-amount-${row.key}`}
                      label={
                        row.type === "income-change"
                          ? t("incomeDelta")
                          : t("amount")
                      }
                      error={error("amount")}
                    >
                      <MoneyInput
                        currency="BRL"
                        allowNegative={row.type === "income-change"}
                        value={row.amount}
                        onValueChange={(value) =>
                          update(row.key, { amount: value })
                        }
                      />
                    </Field>
                  )}
                  {row.type === "purchase" && (
                    <Field
                      id={`${id}-adj-inst-${row.key}`}
                      label={t("installments")}
                      error={error("installments")}
                    >
                      <Input
                        inputMode="numeric"
                        value={row.installments}
                        onChange={(e) =>
                          update(row.key, { installments: e.target.value })
                        }
                      />
                    </Field>
                  )}
                  {row.type === "category-cut" && (
                    <>
                      <Field
                        id={`${id}-adj-cat-${row.key}`}
                        label={t("category")}
                        error={error("category")}
                      >
                        <Select
                          value={row.categoryId}
                          onValueChange={(value) =>
                            update(row.key, { categoryId: value })
                          }
                          options={[
                            { value: "", label: t("none") },
                            ...categories.map((c) => ({
                              value: c.id,
                              label: c.name,
                            })),
                          ]}
                        />
                      </Field>
                      <Field
                        id={`${id}-adj-pct-${row.key}`}
                        label={t("cutPercent")}
                        error={error("percent")}
                      >
                        <Input
                          inputMode="numeric"
                          value={row.percent}
                          onChange={(e) =>
                            update(row.key, { percent: e.target.value })
                          }
                        />
                      </Field>
                    </>
                  )}
                  <Field
                    id={`${id}-adj-start-${row.key}`}
                    label={t("startMonth")}
                    error={error("startMonth")}
                  >
                    <MonthField
                      value={row.startMonth}
                      onChange={(e) =>
                        update(row.key, { startMonth: e.target.value })
                      }
                    />
                  </Field>
                  {row.type !== "purchase" && (
                    <Field
                      id={`${id}-adj-end-${row.key}`}
                      label={t("endMonth")}
                      error={error("endMonth")}
                    >
                      <MonthField
                        value={row.endMonth}
                        onChange={(e) =>
                          update(row.key, { endMonth: e.target.value })
                        }
                      />
                    </Field>
                  )}
                </fieldset>
                {rows.length > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-3"
                    onClick={() =>
                      setRows((c) => c.filter((r) => r.key !== row.key))
                    }
                  >
                    {t("removeAdjustment")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        <div className="action-row mt-3.5 flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={rows.length >= 20}
            onClick={() => {
              const row = blank(month, nextKey.current++);
              setRows((current) => [...current, row]);
            }}
          >
            {t("addAdjustment")}
          </Button>
          <Button
            type="button"
            disabled={pending}
            onClick={async () => {
              setChecked(true);
              if (invalid) return;
              const body = draft();
              const response = await run.send(
                "/api/planning/scenarios/run",
                "POST",
                { draft: body },
              );
              if (response) setResult(response as ScenarioRun);
            }}
          >
            {run.pending ? t("simulating") : t("simulate")}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={async () => {
              setChecked(true);
              if (invalid) return;
              const details = draft();
              if (
                await save.send(
                  scenario
                    ? `/api/planning/scenarios/${scenario.id}`
                    : "/api/planning/scenarios",
                  scenario ? "PATCH" : "POST",
                  scenario
                    ? { action: "edit", version: scenario.version, details }
                    : details,
                )
              ) {
                if (dialog) dialog.complete(t("saved"));
                else notify(t("saved"));
                router.refresh();
              }
            }}
          >
            {save.pending
              ? t("saving")
              : t(scenario ? "saveChanges" : "saveScenario")}
          </Button>
          <FormDialogCancel />
        </div>
      </fieldset>
      <MutationError
        error={run.error ?? save.error}
        reviewHref="/app/planning/projection"
      />
      {result && <ScenarioResult result={result} />}
    </div>
  );
}
export function ScenarioResult({ result }: { result: ScenarioRun }) {
  const t = useTranslations("Planning");
  const format = useFormatter();
  const monthName = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [result]);
  return (
    <section
      aria-labelledby={id}
      className={cn(inset, "mt-4 min-w-0 overflow-hidden")}
    >
      <div className="space-y-2 p-3.5">
        <h3
          id={id}
          ref={heading}
          tabIndex={-1}
          className="text-sm font-semibold"
        >
          {t("scenarioResult")}
        </h3>
        {!result.premises.startBalanceKnown && (
          <Notice tone="warning">{t("scenarioNoBalance")}</Notice>
        )}
        <StatGrid className="grid-cols-1 sm:grid-cols-2">
          <Stat label={t("netDifference")} emphasis>
            <MoneyValue
              value={result.comparison.totalNetDifference}
              tone="auto"
            />
          </Stat>
          <Stat label={t("endDifference")} emphasis>
            <MoneyValue
              value={result.comparison.endBalanceDifference}
              tone="auto"
            />
          </Stat>
        </StatGrid>
        {result.comparison.scenarioDeficits.length > 0 && (
          <Notice tone="danger">
            {t("deficitMonths", {
              months: result.comparison.scenarioDeficits
                .map(monthName)
                .join(", "),
            })}
          </Notice>
        )}
      </div>
      <TableFrame label={t("scenarioResult")}>
        <table className="data-table min-w-[34rem]">
          <caption className="sr-only">{t("scenarioResult")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("month")}</th>
              <th scope="col" className="num">
                {t("net")} ({t("baseline")})
              </th>
              <th scope="col" className="num">
                {t("net")} ({t("scenario")})
              </th>
              <th scope="col" className="num">
                {t("balanceLabel")} ({t("baseline")})
              </th>
              <th scope="col" className="num">
                {t("balanceLabel")} ({t("scenario")})
              </th>
            </tr>
          </thead>
          <tbody>
            {result.months.map((month, index) => (
              <tr key={month}>
                <th scope="row">{monthName(month)}</th>
                <td className="num">
                  <MoneyValue value={result.baseline[index]!.net} tone="auto" />
                </td>
                <td className="num">
                  <MoneyValue value={result.scenario[index]!.net} tone="auto" />
                </td>
                <td className="num">
                  <MoneyValue
                    value={result.baseline[index]!.balance}
                    tone="auto"
                  />
                </td>
                <td className="num">
                  <MoneyValue
                    value={result.scenario[index]!.balance}
                    tone="auto"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <p className="p-3.5 text-xs leading-4 text-muted-foreground">
        {t("premises")}
      </p>
    </section>
  );
}
