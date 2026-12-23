"use client";

import type { FormEvent, ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { usePlanningPage } from "@/lib/entity-selectors";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import { ScenarioBuilder } from "@/modules/planning/components/scenario-builder";
import { SavedScenario } from "@/modules/planning/components/saved-scenario";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { cn } from "@/lib/utils";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { CascadeChart } from "@/components/financial/cascade-chart";
import { ShareMark, type ShareFill } from "@/components/financial/share-bar";
import { Disclosure } from "@/components/ui/disclosure";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, Section } from "@/components/ui/panel";
import { Field } from "@/components/ui/field";
import { DateField } from "@/components/ui/date-field";
import { Checkbox } from "@/components/ui/checkbox";

export function ProjectionPageClient({
  input,
  skeleton,
}: {
  input: { until?: string; reserve?: string };
  skeleton: ReactNode;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const format = useFormatter();
  const router = useRouter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const filters = new URLSearchParams();
  if (typeof input.until === "string") filters.set("until", input.until);
  if (input.reserve === "no") filters.set("reserve", "no");
  const query = usePlanningPage("projection", filters.toString());
  if (query.error)
    return (
      <>
        <PageHeader title={t("nav_projection")} />
        <Notice tone="danger" role="alert">
          {x("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => query.retry()}
          >
            {x("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const { view, scenarios, categories } = query.data;
  const onFilter = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget))
      if (typeof value === "string") next.append(key, value);
    router.push(`/app/planning/projection?${next}`);
  };
  const { projection } = view;
  const { consolidated } = projection;
  const headers = {
    incomes: "incomes",
    expenses: "expenses",
    invoices: "invoices",
    pending: "pendingLabel",
    reserved: "reservedOf",
  } as const;
  const fillOf = (amount: string): ShareFill =>
    amount.startsWith("-") ? "expense" : "income";
  const signed = (amount: string) => (
    <span className="whitespace-nowrap">
      {!amount.startsWith("-") && "+"}
      <MoneyValue value={amount} />
    </span>
  );
  // An account only takes a line when something changes it until the date.
  const changed = projection.accounts.filter((row) => row.steps.length > 0);
  const still = projection.accounts.filter((row) => row.steps.length === 0);
  return (
    <>
      <PlanningTabs current="projection" />
      <PageHeader
        title={t("nav_projection")}
        description={t("projectionIntro")}
      />
      <Anchor>
        <AnchorFigure
          label={t("projectedUntil", { date: day(projection.until) })}
          value={<MoneyValue value={consolidated.projected} tone="auto" />}
          aside={
            view.automaticUntil && view.nextIncome
              ? t("untilNextIncome")
              : undefined
          }
          help={t("projectionNote")}
        >
          {view.path ? (
            <CascadeChart
              className="mt-3"
              zero={view.path.zero}
              rows={[
                {
                  key: "balance",
                  label: t("balanceToday"),
                  value: (
                    <MoneyValue value={consolidated.balance} tone="auto" />
                  ),
                  fill: "2",
                  ...view.path.from,
                },
                ...view.path.steps.map((step) => ({
                  ...step,
                  label: t(headers[step.key]),
                  value: signed(step.amount),
                  fill: fillOf(step.amount),
                })),
                {
                  key: "projected",
                  label: t("projectedLabel"),
                  value: (
                    <MoneyValue value={consolidated.projected} tone="auto" />
                  ),
                  fill: "1",
                  total: true,
                  ...view.path.to,
                },
              ]}
            />
          ) : (
            view.steps.length > 0 && (
              <Breakdown
                className="mt-2"
                items={view.steps.map((step) => ({
                  key: step.key,
                  label: t(headers[step.key]),
                  value: signed(step.amount),
                  fill: fillOf(step.amount),
                }))}
              />
            )
          )}
        </AnchorFigure>
      </Anchor>
      <Disclosure className="mt-1" summary={t("adjustProjection")}>
        <form
          method="get"
          onSubmit={onFilter}
          className="flex flex-wrap items-end gap-2"
        >
          <Field id="until" label={t("until")} className="max-sm:basis-full">
            <DateField name="until" defaultValue={projection.until} />
          </Field>
          <Checkbox
            name="reserve"
            value="no"
            defaultChecked={!view.deductReservations}
            label={t("ignoreReservations")}
          />
          <Button type="submit" variant="outline">
            {t("apply")}
          </Button>
        </form>
      </Disclosure>
      {projection.limitations.map((code) => (
        <Notice key={code} tone="warning" className="mt-2">
          {t(`limit_${code}`)}
        </Notice>
      ))}
      <Panel className="mt-2" flush title={t("byAccount")}>
        {changed.length > 0 && (
          <ul aria-label={t("byAccount")} className="rows">
            {changed.map((row) => (
              <li key={row.accountId} className="px-4 py-2.5 text-[13px]">
                <div className="flex items-baseline justify-between gap-3 leading-5">
                  <p className="min-w-0 truncate font-medium" title={row.name!}>
                    {row.name}
                  </p>
                  <p className="flex shrink-0 items-center gap-2">
                    {row.deficit && <Badge tone="danger">{t("deficit")}</Badge>}
                    <span className="sr-only">{t("projectedLabel")}</span>
                    <MoneyValue
                      value={row.projected}
                      tone="auto"
                      className="font-semibold"
                    />
                  </p>
                </div>
                <ul className="flex flex-wrap gap-x-4 text-xs leading-5 text-muted-foreground">
                  {row.steps.map((step) => (
                    <li key={step.key} className="flex items-center gap-1.5">
                      <ShareMark fill={fillOf(step.amount)} />
                      {t(headers[step.key])} {signed(step.amount)}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
        {still.length > 0 && (
          <Disclosure
            className={cn("px-4 py-1", changed.length > 0 && "row-line")}
            summary={t("unchangedAccounts", { count: still.length })}
          >
            <ul className="pb-2 text-[13px]">
              {still.map((row) => (
                <li
                  key={row.accountId}
                  className="flex justify-between gap-3 py-1 leading-5"
                >
                  <span className="min-w-0 truncate" title={row.name!}>
                    {row.name}
                  </span>
                  <MoneyValue value={row.balance} tone="auto" />
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
      </Panel>
      <Section
        title={t("scenarios")}
        description={t("scenariosNote")}
        actions={
          <FormDialog
            title={t("newScenario")}
            triggerLabel={t("newScenario")}
            triggerIcon="plus"
            description={t("scenariosNote")}
            size="lg"
          >
            <ScenarioBuilder
              categories={categories}
              month={view.today.slice(0, 7)}
            />
          </FormDialog>
        }
      >
        <Panel
          flush={scenarios.active.length > 0}
          heading="h3"
          title={t("savedScenarios")}
        >
          {scenarios.active.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {t("noScenarios")}
            </p>
          ) : (
            <ul className="rows">
              {scenarios.active.map((s) => (
                <SavedScenario
                  key={s.id}
                  scenario={s}
                  categories={categories}
                  month={view.today.slice(0, 7)}
                  summary={t("scenarioSummary", {
                    horizon: s.horizon,
                    count: s.adjustments.length,
                  })}
                />
              ))}
            </ul>
          )}
        </Panel>
      </Section>
    </>
  );
}
