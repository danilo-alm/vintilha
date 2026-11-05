import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { privatePage } from "@/entrypoints/application";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import { BudgetEditor } from "@/modules/planning/components/budget-editor";
import { BudgetMethodNav } from "@/modules/planning/components/budget-method-nav";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Archive, Wallet } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Masked, Meter } from "@/components/ui/meter";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatGrid } from "@/components/ui/stat";
import { isApplicationFailure } from "@/modules/access/application/access";
import { todayInBrazil } from "@/lib/brazil-date";
import { cn } from "@/lib/utils";

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { planning, cookie } = await privatePage();
  const t = await getTranslations("Planning");
  const x = await getTranslations("PlanningExtras");
  const input = await searchParams;
  let view;
  try {
    view = await planning.budgets(
      cookie,
      typeof input.month === "string" ? { month: input.month } : {},
    );
  } catch (error) {
    if (!isApplicationFailure(error)) throw error;
    view = await planning.budgets(cookie, {});
  }
  const categoryName = (id: string | null) =>
    id
      ? (view.categories.find((c) => c.id === id)?.name ?? t("overall"))
      : t("overall");
  const categories = view.categories.map((c) => ({ id: c.id, name: c.name }));
  // What needs attention comes first; the order among equals stays as created.
  const severity = { over: 0, alert: 1, ok: 2 } as const;
  const items = [...view.items].sort(
    (a, b) => severity[a.result.state] - severity[b.result.state],
  );
  const overCount = items.filter((i) => i.result.state === "over").length;
  const alertCount = items.filter((i) => i.result.state === "alert").length;
  const tones = { ok: "success", alert: "warning", over: "danger" } as const;
  const meterTones = {
    ok: "primary",
    alert: "warning",
    over: "danger",
  } as const;
  return (
    <>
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
      <PlanningTabs current="budgets" />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <BudgetMethodNav current="limits" month={input.month && view.month} />
        <MonthSwitcher month={view.month} basePath="/app/planning/budgets" />
      </div>
      {(overCount > 0 || alertCount > 0) && (
        <Notice
          tone={overCount > 0 ? "danger" : "warning"}
          role="note"
          className="mb-3"
        >
          {[
            overCount > 0 && x("budgetAlertOver", { count: overCount }),
            alertCount > 0 && x("budgetAlertAttention", { count: alertCount }),
          ]
            .filter(Boolean)
            .join(" · ")}
          .{" "}
          <Link
            href="/app/notifications"
            className="font-medium whitespace-nowrap text-primary hover:underline"
          >
            {x("budgetAlertOpen")}
          </Link>
        </Notice>
      )}
      {view.items.length === 0 ? (
        <EmptyState
          icon={Wallet}
          heading="p"
          title={t("noBudgets")}
          description={t("noBudgetsNote")}
        />
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {items.map(({ budget, result }) => (
            <li key={budget.id} className="min-w-0">
              <Card
                className={cn(
                  "h-full p-3.5",
                  result.state === "over" && "border-danger/40",
                  result.state === "alert" && "border-warning/40",
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm leading-5 font-semibold">
                      {budget.name}
                    </h3>
                    <p className="text-xs leading-4 text-muted-foreground">
                      {categoryName(budget.categoryId)}
                    </p>
                  </div>
                  <Badge
                    tone={tones[result.state]}
                    role={result.state === "ok" ? undefined : "status"}
                  >
                    {t(`stateShort_${result.state}`)} ·{" "}
                    <Masked>{result.percent}%</Masked>
                  </Badge>
                </div>
                <Meter
                  className="mt-2.5"
                  value={result.percent}
                  tone={meterTones[result.state]}
                  label={t("usage", { name: budget.name })}
                />
                <StatGrid className="mt-3 grid-cols-3">
                  <Stat label={t("limit")}>
                    <MoneyValue value={result.limit} />
                  </Stat>
                  <Stat label={t("realized")}>
                    <MoneyValue value={result.realized} tone="auto" />
                  </Stat>
                  <Stat label={t("available")}>
                    <MoneyValue value={result.available} tone="auto" />
                  </Stat>
                  <Stat label={t("carryIn")}>
                    <MoneyValue value={result.carryIn} tone="auto" />
                  </Stat>
                  <Stat label={t("committed")}>
                    <MoneyValue value={result.committed} tone="auto" />
                  </Stat>
                  <Stat label={t("projected")}>
                    <MoneyValue value={result.projected} tone="auto" />
                  </Stat>
                </StatGrid>
                <p className="mt-2.5 text-xs leading-4 text-muted-foreground">
                  {t(
                    budget.cardBase === "consumption"
                      ? "baseConsumption"
                      : "baseCommitments",
                  )}{" "}
                  · {t(budget.carryOver === "carry" ? "carryYes" : "carryNo")}
                </p>
                <BudgetEditor
                  budget={budget}
                  categories={categories}
                  defaultMonth={view.month}
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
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
