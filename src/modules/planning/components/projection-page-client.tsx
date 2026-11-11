"use client";

import type { FormEvent, ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { usePlanningPageQuery } from "@/lib/private-query";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import { ScenarioBuilder } from "@/modules/planning/components/scenario-builder";
import { SavedScenario } from "@/modules/planning/components/saved-scenario";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Layers,
  Scale,
  TrendingUp,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { MetricCard } from "@/components/financial/metric-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, Section } from "@/components/ui/panel";
import { TableFrame } from "@/components/ui/table-frame";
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
  const query = usePlanningPageQuery("projection", filters.toString());
  if (query.isError)
    return (
      <>
        <PageHeader title={t("tab_projection")} />
        <Notice tone="danger" role="alert">
          {x("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => void query.refetch()}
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
  const rows = [
    { key: "all", label: t("consolidated"), row: projection.consolidated },
    ...projection.accounts.map((a) => ({
      key: a.accountId!,
      label: a.name ?? "",
      row: a,
    })),
  ];
  const consolidated = projection.consolidated;
  const columns = [
    "balance",
    "incomes",
    "expenses",
    "invoices",
    "pending",
    "reserved",
  ] as const;
  const headers = {
    balance: "balanceLabel",
    incomes: "incomes",
    expenses: "expenses",
    invoices: "invoices",
    pending: "pendingLabel",
    reserved: "reservedOf",
  } as const;
  return (
    <>
      <PageHeader
        title={t("tab_projection")}
        description={t("projectionIntro")}
      />
      <PlanningTabs current="projection" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          primary={consolidated.projected !== null}
          tone="warning"
          className="col-span-2 lg:col-span-1"
          label={t("projectedLabel")}
          value={<MoneyValue value={consolidated.projected} />}
          description={`${t("projectedUntil", { date: day(projection.until) })}${
            view.automaticUntil && view.nextIncome
              ? ` · ${t("untilNextIncome")}`
              : ""
          }`}
          icon={TrendingUp}
        />
        <MetricCard
          label={t("balanceLabel")}
          value={<MoneyValue value={consolidated.balance} tone="auto" />}
          icon={Scale}
          tone="primary"
        />
        <MetricCard
          label={t("incomes")}
          value={<MoneyValue value={consolidated.incomes} tone="auto" />}
          icon={ArrowDownLeft}
          tone="success"
        />
        <MetricCard
          className="col-span-2 lg:col-span-1"
          label={t("expenses")}
          value={<MoneyValue value={consolidated.expenses} tone="auto" />}
          icon={ArrowUpRight}
          tone="rose"
        />
      </div>
      {projection.limitations.map((code) => (
        <Notice key={code} tone="warning" className="mt-2">
          {t(`limit_${code}`)}
        </Notice>
      ))}
      <Panel
        className="mt-3"
        flush
        title={t("byAccount")}
        description={t("projectionNote")}
        actions={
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
        }
      >
        <TableFrame label={t("tab_projection")}>
          <table className="data-table data-table-stack sm:min-w-[44rem]">
            <caption className="sr-only">{t("tab_projection")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("account")}</th>
                {columns.map((column) => (
                  <th key={column} scope="col" className="num">
                    {t(headers[column])}
                  </th>
                ))}
                <th scope="col" className="num">
                  {t("projectedLabel")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ key, label, row }) => (
                <tr key={key}>
                  <th
                    scope="row"
                    className={cn(key === "all" && "font-semibold")}
                  >
                    {label}
                  </th>
                  {columns.map((column) => (
                    <td
                      key={column}
                      className="num"
                      data-label={t(headers[column])}
                    >
                      <MoneyValue value={row[column]} tone="auto" />
                    </td>
                  ))}
                  <td
                    className={`num font-semibold ${row.deficit ? "text-danger" : ""}`}
                    data-label={t("projectedLabel")}
                  >
                    <div>
                      <MoneyValue value={row.projected} />
                      {row.deficit && (
                        <Badge tone="danger" className="ms-1.5">
                          {t("deficit")}
                        </Badge>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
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
          icon={Layers}
          tone="sky"
          heading="h3"
          title={t("savedScenarios")}
        >
          {scenarios.active.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {t("noScenarios")}
            </p>
          ) : (
            <ul className="divide-y divide-divider">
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
