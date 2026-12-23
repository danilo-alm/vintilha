"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import {
  BudgetBar,
  BudgetLeft,
  BudgetLeftOf,
  BudgetParts,
} from "@/modules/planning/components/budget-bar";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { BudgetEditor } from "@/modules/planning/components/budget-editor";
import { BudgetMethodNav } from "@/modules/planning/components/budget-method-nav";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Archive } from "lucide-react";
import { BudgetIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { todayInBrazil } from "@/lib/brazil-date";
import { cn } from "@/lib/utils";
import { budgetGroups } from "@/modules/planning/read-models/planning";

export function BudgetsPageClient({
  input,
  skeleton,
}: {
  input: { month?: string };
  skeleton: ReactNode;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const query = new URLSearchParams();
  if (typeof input.month === "string") query.set("month", input.month);
  const result = usePlanningPage("budgets", query.toString());
  if (result.error)
    return (
      <>
        <PageHeader title={t("tab_budgets")} />
        <Notice tone="danger" role="alert">
          {x("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => result.retry()}
          >
            {x("retry")}
          </button>
        </Notice>
      </>
    );
  if (!result.data) return skeleton;
  const view = result.data;
  const categoryName = (id: string | null) =>
    id
      ? (view.categories.find((c) => c.id === id)?.name ?? t("overall"))
      : t("overall");
  const categories = view.categories.map((c) => ({ id: c.id, name: c.name }));
  const { over, alert } = view.alerts;
  const overall = view.items.find(({ budget }) => budget.categoryId === null);
  // Every budget is seen in the list: here goes only how many ask for something.
  const attention = [
    over > 0 && x("budgetAlertOver", { count: over }),
    alert > 0 && x("budgetAlertAttention", { count: alert }),
  ].filter(Boolean);
  const details = (
    { budget, result }: Pick<(typeof view.items)[number], "budget" | "result">,
    className: string,
  ) => (
    <Disclosure className={className} summary={t("details")}>
      <StatGrid className="mt-2 grid-cols-2">
        <Stat label={t("budgetCategory")}>
          {categoryName(budget.categoryId)}
        </Stat>
        <Stat label={t("projected")}>
          <MoneyValue value={result.projected} tone="auto" />
        </Stat>
        {budget.carryOver === "carry" && (
          <Stat label={t("carryIn")}>
            <MoneyValue value={result.carryIn} tone="auto" />
          </Stat>
        )}
        <Stat label={t("carryOver")}>
          {t(budget.carryOver === "carry" ? "carryYes" : "carryNo")}
        </Stat>
        <Stat label={t("cardBase")}>
          {t(
            budget.cardBase === "consumption"
              ? "baseConsumption"
              : "baseCommitments",
          )}
        </Stat>
      </StatGrid>
      <BudgetEditor
        budget={budget}
        categories={categories}
        defaultMonth={view.month}
      />
    </Disclosure>
  );
  const attentionLink = attention.length > 0 && (
    <p role="note" className="mt-1 text-[13px] leading-5">
      <Link
        href="/app/notifications"
        className="inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-6"
      >
        {attention.join(" · ")}
      </Link>
    </p>
  );
  // The overall budget is already the block above; the list holds the others.
  const listed = view.items.filter((item) => item !== overall);
  return (
    <>
      <PlanningTabs current="budgets" />
      <PageHeader
        title={t("tab_budgets")}
        description={t("budgetsIntro")}
        actions={
          <FormDialog
            title={t("newBudget")}
            triggerLabel={t("newBudget")}
            triggerIcon="plus"
            description={t("budgetNote")}
            size="lg"
          >
            <BudgetEditor
              categories={categories}
              defaultMonth={todayInBrazil().slice(0, 7)}
            />
          </FormDialog>
        }
      />
      <Anchor
        period={
          <MonthSwitcher month={view.month} basePath="/app/planning/budgets" />
        }
      >
        {view.items.length > 0 &&
          (overall ? (
            <AnchorFigure
              label={overall.budget.name}
              value={<BudgetLeft result={overall.result} />}
              aside={<BudgetLeftOf result={overall.result} />}
              help={t("budgetNote")}
            >
              <BudgetBar
                className="mt-3"
                size="lg"
                name={overall.budget.name}
                {...overall.result}
                shares={overall.shares}
              />
              <BudgetParts
                className="mt-2"
                state={overall.result.state}
                result={overall.result}
              />
              {attentionLink}
              {details(overall, "mt-1")}
            </AnchorFigure>
          ) : (
            // Without an overall limit there is no total: the sum of categories would be another
            // number, so the answer is the state of the limits.
            <AnchorFigure
              label={t("budgetsState")}
              value={
                attention.length > 0 ? (
                  <Link
                    href="/app/notifications"
                    className="underline decoration-divider decoration-1 underline-offset-4 hover:decoration-current"
                  >
                    {attention[0]}
                  </Link>
                ) : (
                  x("budgetsFine")
                )
              }
              aside={attention[1]}
              help={t("budgetNote")}
            />
          ))}
      </Anchor>
      <Section
        className="mt-5"
        title={x("byCategory")}
        actions={
          <BudgetMethodNav current="limits" month={input.month && view.month} />
        }
      >
        {view.items.length === 0 ? (
          <EmptyState
            icon={BudgetIcon}
            heading="p"
            title={t("noBudgets")}
            description={t("noBudgetsNote")}
          />
        ) : (
          budgetGroups(listed).map(({ key, items }, index) => (
            <section
              key={key}
              aria-labelledby={`budgets-${key}`}
              className={index > 0 ? "mt-5" : undefined}
            >
              <h3
                id={`budgets-${key}`}
                className={cn(
                  "mb-2 text-sm leading-5 font-semibold",
                  key === "over" && "text-danger",
                )}
              >
                {t(key === "over" ? "stateShort_over" : "stateShort_ok")}{" "}
                <span
                  className={cn(
                    "ms-1 font-normal tabular-nums",
                    key === "within" && "text-muted-foreground",
                  )}
                >
                  {items.length}
                </span>
              </h3>
              <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {items.map(({ budget, result, shares }) => (
                  <li key={budget.id} className="min-w-0">
                    <Card className="flex h-full flex-col p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4
                          className="min-w-0 truncate text-sm leading-5 font-semibold"
                          title={budget.name}
                        >
                          {budget.name}
                        </h4>
                        {result.state === "alert" && (
                          <Badge tone="warning">{t("stateShort_alert")}</Badge>
                        )}
                      </div>
                      <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-5">
                        <BudgetLeft
                          result={result}
                          className="text-xl leading-7 font-semibold tracking-[-0.01em]"
                        />
                        <span className="text-muted-foreground">
                          <BudgetLeftOf result={result} />
                        </span>
                      </p>
                      <BudgetBar
                        className="mt-2"
                        name={budget.name}
                        {...result}
                        shares={shares}
                      />
                      <BudgetParts
                        className="mt-1.5"
                        state={result.state}
                        result={result}
                      />
                      {details({ budget, result }, "mt-auto pt-1")}
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </Section>
      {view.archived.length > 0 && (
        <Disclosure
          variant="card"
          className="mt-3"
          icon={Archive}
          summary={t("archivedBudgets")}
          meta={<Badge>{view.archived.length}</Badge>}
        >
          <ul className="divide-y divide-divider text-[13px]">
            {view.archived.map((budget) => (
              <li
                key={budget.id}
                className="flex flex-wrap items-center justify-between gap-2 py-1.5"
              >
                {budget.name}
                <BudgetEditor
                  budget={budget}
                  categories={[]}
                  defaultMonth={view.month}
                  restoreOnly
                />
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </>
  );
}
