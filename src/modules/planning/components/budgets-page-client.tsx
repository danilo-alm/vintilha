"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Archive, ChevronDown } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { BudgetIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Stat, StatGrid } from "@/components/ui/stat";
import { todayInBrazil } from "@/lib/brazil-date";
import { usePlanningPage } from "@/lib/entity-selectors";
import { BlockTitle } from "@/modules/overview/components/home-blocks";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { monthRange } from "@/modules/reports/read-models/closings";
import type { BudgetMonth } from "../domain/budget";
import type { budgetsPage } from "../read-models/pages";
import {
  BudgetBar,
  BudgetLeft,
  BudgetLeftText,
  BudgetParts,
} from "./budget-bar";
import { BudgetEditor } from "./budget-editor";
import { BudgetHead } from "./budget-method-nav";
import { PlanningFailure } from "./planning-head";

type View = ReturnType<typeof budgetsPage>;
type Item = View["items"][number];
const isZero = (value: string) => /^-?0+(\.0+)?$/.test(value);

function StateBadge({ state }: { state: BudgetMonth["state"] }) {
  const t = useTranslations("Plans");
  return state === "over" ? (
    <Badge tone="danger">{t("over")}</Badge>
  ) : state === "alert" ? (
    <Badge tone="warning">{t("near")}</Badge>
  ) : null;
}

/** What was spent and, only when there is something ahead, what is expected. */
function Used({ result }: { result: BudgetMonth }) {
  const t = useTranslations("Plans");
  const { realized, committed } = result;
  const spent = !isZero(realized) || isZero(committed);
  return t.rich(
    !spent ? "expected" : isZero(committed) ? "spent" : "spentAndExpected",
    {
      amount: () => <MoneyValue value={spent ? realized : committed} />,
      expected: () => <MoneyValue value={committed} />,
    },
  );
}

function BudgetDetails({ item, view }: { item: Item; view: View }) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const { budget, result } = item;
  const { from, to } = monthRange(view.month);
  const evidence = new URLSearchParams({ metric: "expense", from, to });
  if (budget.categoryId) evidence.append("categoryIds", budget.categoryId);
  return (
    <div className="space-y-3 pt-3">
      <StatGrid className="grid-cols-2 sm:grid-cols-4">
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
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <BudgetEditor
          budget={budget}
          categories={view.categories}
          defaultMonth={view.month}
        />
        <Link
          href={`/app/transactions/evidence?${evidence}`}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline pointer-fine:min-h-8"
        >
          {p("seeSpending")}
        </Link>
      </div>
    </div>
  );
}

/** One category against its limit: a line that opens what is behind it. */
function BudgetRow({ item, view }: { item: Item; view: View }) {
  const p = useTranslations("Plans");
  const { budget, result, shares } = item;
  const icon =
    view.categories.find(({ id }) => id === budget.categoryId)?.icon ?? "tag";
  const bar = (
    <BudgetBar name={budget.name} {...result} shares={shares} size="lg" />
  );
  return (
    <li className="border-b border-divider last:border-b-0">
      <details className="@container py-1">
        <summary className="-mx-2 cursor-pointer list-none rounded-lg px-2 py-2.5 transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
          <span className="flex flex-col gap-2 @3xl:hidden">
            <span className="flex items-center gap-2.5">
              <LabelIcon icon={icon} className="size-[19px]" />
              <span
                className="min-w-0 flex-1 truncate text-[15px] leading-5 font-medium"
                title={budget.name}
              >
                {budget.name}
              </span>
              <StateBadge state={result.state} />
              <BudgetLeftText result={result} className="text-foreground" />
            </span>
            {bar}
            <span className="flex flex-wrap justify-between gap-x-3 text-[13px] leading-[1.125rem] text-muted-foreground">
              <span>
                <Used result={result} />
              </span>
              <span>
                {p.rich("limitOf", {
                  amount: () => <MoneyValue value={result.cap} />,
                })}
              </span>
            </span>
          </span>
          <span className="hidden items-center gap-4.5 @3xl:flex">
            <span className="flex w-52 shrink-0 items-center gap-2.5">
              <LabelIcon icon={icon} className="size-5" />
              <span
                className="min-w-0 truncate text-[15px] leading-5 font-medium"
                title={budget.name}
              >
                {budget.name}
              </span>
            </span>
            <span className="min-w-0 flex-1">{bar}</span>
            <span className="w-58 shrink-0 text-end text-sm leading-5 text-muted-foreground">
              {p.rich(
                isZero(result.realized) && !isZero(result.committed)
                  ? "expectedOf"
                  : "spentOf",
                {
                  amount: () => (
                    <MoneyValue
                      value={
                        isZero(result.realized)
                          ? result.committed
                          : result.realized
                      }
                    />
                  ),
                  cap: () => <MoneyValue value={result.cap} />,
                },
              )}
            </span>
            <span className="w-15 shrink-0 text-end">
              <StateBadge state={result.state} />
            </span>
            <BudgetLeftText
              result={result}
              className="w-36 text-end text-[15px] text-foreground"
            />
          </span>
        </summary>
        <div className="pb-3">
          <BudgetDetails item={item} view={view} />
        </div>
      </details>
    </li>
  );
}

export function BudgetsPageClient({
  input,
  skeleton,
}: {
  input: { month?: string };
  skeleton: ReactNode;
}) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const query = new URLSearchParams();
  if (typeof input.month === "string") query.set("month", input.month);
  const result = usePlanningPage("budgets", query.toString());
  if (result.error) return <PlanningFailure onRetry={() => result.retry()} />;
  if (!result.data) return skeleton;
  const view = result.data;
  const overall = view.items.find(({ budget }) => budget.categoryId === null);
  // The overall budget is already the block above; the list holds the others.
  const listed = view.items.filter((item) => item !== overall);
  const { over, alert } = view.alerts;
  const attention = [
    over > 0 && x("budgetAlertOver", { count: over }),
    alert > 0 && x("budgetAlertAttention", { count: alert }),
  ].filter((text) => typeof text === "string");
  const limited = view.items.map(({ budget }) => budget.categoryId);
  const createMonth = todayInBrazil().slice(0, 7);
  const create = (short: boolean) => (
    <FormDialog
      title={t("newBudget")}
      triggerLabel={t("newBudget")}
      triggerShort={short ? p("newShortM") : undefined}
      triggerIcon="plus"
    >
      <BudgetEditor
        categories={view.categories}
        defaultMonth={createMonth}
        limited={limited}
      />
    </FormDialog>
  );
  const rest = view.withoutLimit;
  return (
    <>
      <BudgetHead
        current="limits"
        month={view.month}
        chosen={Boolean(input.month)}
        create={create}
      />
      {view.items.length === 0 ? (
        <EmptyState
          icon={BudgetIcon}
          title={t("noBudgets")}
          description={t("noBudgetsNote")}
        />
      ) : (
        <Anchor moment={view.month}>
          {overall ? (
            <AnchorFigure
              label={p(
                overall.result.exceeded === null ? "stillFits" : "pastTotal",
              )}
              value={<BudgetLeft result={overall.result} />}
              aside={
                <span>
                  {p.rich("ofTotal", {
                    amount: () => <MoneyValue value={overall.result.cap} />,
                  })}
                </span>
              }
              help={t("budgetNote")}
            >
              <BudgetBar
                className="mt-4"
                size="xl"
                name={overall.budget.name}
                {...overall.result}
                shares={overall.shares}
                marker={view.place?.share}
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 text-[13px] leading-5 text-muted-foreground">
                <BudgetParts result={overall.result} />
                {view.place && overall.result.state !== "over" && (
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-3.5 w-0.5 bg-foreground"
                    />
                    {p("dayOfMonth", view.place)}
                  </span>
                )}
              </div>
              <details className="mt-1.5">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm font-semibold text-primary hover:underline pointer-fine:min-h-8 [&::-webkit-details-marker]:hidden">
                  {t("details")}
                  <ChevronDown
                    aria-hidden="true"
                    className="size-4 transition-transform [details[open]>summary>&]:rotate-180"
                  />
                </summary>
                <BudgetDetails item={overall} view={view} />
              </details>
            </AnchorFigure>
          ) : (
            // Without an overall limit there is no total: the sum of categories would be another
            // number, so the answer is the state of the limits.
            <AnchorFigure
              label={t("budgetsState")}
              value={attention[0] ?? x("budgetsFine")}
              aside={attention[1]}
              help={t("budgetNote")}
            />
          )}
        </Anchor>
      )}
      {(listed.length > 0 || rest) && (
        <Card className="mt-3 min-w-0 px-4 py-4.5 sm:mt-4 sm:px-6 sm:py-5.5">
          <section>
            <BlockTitle title={x("byCategory")} note={p("cardAndAccount")} />
            <ul className="mt-1">
              {listed.map((item) => (
                <BudgetRow key={item.budget.id} item={item} view={view} />
              ))}
            </ul>
            {rest && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-divider pt-3.5">
                <p className="min-w-0 flex-[1_1_12.5rem] text-[15px] leading-6 text-muted-foreground">
                  {p("withoutLimit", {
                    names: rest.categories
                      .slice(0, 3)
                      .map(({ name }) => name)
                      .join(", "),
                    count: Math.max(rest.categories.length - 3, 0),
                  })}
                </p>
                <MoneyValue
                  value={rest.total}
                  className="text-[15px] leading-6 font-semibold"
                />
                <FormDialog
                  title={t("newBudget")}
                  triggerLabel={p("setLimit")}
                  triggerVariant="text"
                  triggerIcon="none"
                >
                  <BudgetEditor
                    categories={view.categories}
                    defaultMonth={createMonth}
                    limited={limited}
                    suggested={rest.categories[0]!.id}
                  />
                </FormDialog>
              </div>
            )}
          </section>
        </Card>
      )}
      {view.archived.length > 0 && (
        <Disclosure
          variant="card"
          className="mt-3 sm:mt-4"
          icon={Archive}
          summary={t("archivedBudgets")}
          meta={<Badge>{view.archived.length}</Badge>}
        >
          <ul className="divide-y divide-divider text-[15px]">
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
