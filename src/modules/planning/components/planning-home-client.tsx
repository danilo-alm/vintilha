"use client";

import { GoalAmount } from "./goal-amount";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { Meter } from "@/components/ui/meter";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { usePlanningSummary } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { BudgetBar, BudgetLeftShort } from "./budget-bar";
import { FreeFigure } from "./free-figure";
import { PlanningHomeSkeleton } from "./planning-home-skeleton";
import { PlanningTabs } from "./planning-tabs";

export function PlanningHomeClient() {
  const t = useTranslations("Planning");
  const day = useDayMonth();
  const query = usePlanningSummary();
  if (query.error)
    return (
      <>
        <PlanningTabs current="" />
        <PageHeader title={t("title")} description={t("intro")} />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => query.retry()}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return <PlanningHomeSkeleton />;

  const { budgets, agenda, goals, free } = query.data;
  const open = (href: string, label: string) => (
    <Link
      href={href}
      aria-label={`${t("open")}: ${label}`}
      className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
    >
      {t("open")}
      <ArrowRight aria-hidden="true" className="size-3" />
    </Link>
  );
  return (
    <>
      <PlanningTabs current="" />
      <PageHeader title={t("title")} description={t("intro")} />
      <Anchor>
        {free ? (
          <FreeFigure free={free} />
        ) : (
          <AnchorFigure
            label={t("freeLabel")}
            value={<MoneyValue value={null} tone="auto" />}
            help={t("freeNote")}
          >
            <p className="mt-1 text-[13px] leading-5 text-muted-foreground">
              {t("freeMissing")}{" "}
              <Link
                href="/app/accounts"
                className="font-medium text-primary hover:underline"
              >
                {t("openAccounts")}
              </Link>
            </p>
          </AnchorFigure>
        )}
      </Anchor>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-3">
        <Panel
          flush={agenda.length > 0}
          title={t("nav_agenda")}
          actions={open("/app/planning/agenda", t("nav_agenda"))}
        >
          {agenda.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {t("agendaEmpty")}
            </p>
          ) : (
            <ul className="rows">
              {agenda.map((item) => (
                <li
                  key={`${item.type}-${item.refId}-${item.date}`}
                  className="flex items-center justify-between gap-3 px-4 py-2 text-[13px]"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium">
                      {item.title}
                    </span>
                    <span className="block text-xs leading-4 text-muted-foreground">
                      {day(item.effectiveDate)}
                      {/* A bill or an income is told by its sign; the rest needs its name. */}
                      {item.type !== "occurrence" &&
                        ` · ${t(`type_${item.type}`)}`}
                    </span>
                  </span>
                  {/* The invoice is owed on its due date: repeating it here would read as two bills. */}
                  {item.amount && item.type !== "invoice-closing" && (
                    <span
                      className={
                        item.kind === "income"
                          ? "font-medium text-success"
                          : "font-medium"
                      }
                    >
                      {item.kind === "income" && "+"}
                      <MoneyValue value={item.amount} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          title={t("tab_budgets")}
          actions={open("/app/planning/budgets", t("tab_budgets"))}
        >
          {budgets.items.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {t("noBudgets")}
            </p>
          ) : (
            <ul className="space-y-3">
              {budgets.items.map((item) => (
                <li key={item.id}>
                  <p className="flex items-baseline justify-between gap-3 text-[13px] leading-5">
                    <span className="min-w-0 truncate font-medium">
                      {item.name}
                    </span>
                    <BudgetLeftShort result={item} />
                  </p>
                  <BudgetBar {...item} className="mt-1" size="sm" />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          title={t("nav_goals")}
          actions={open("/app/planning/goals", t("nav_goals"))}
        >
          {goals.items.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">{t("noGoals")}</p>
          ) : (
            <ul className="space-y-3">
              {goals.items.map((goal) => (
                <li key={goal.id}>
                  <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-[13px] leading-5">
                    <span
                      className="max-w-full truncate font-medium"
                      title={goal.name}
                    >
                      {goal.name}
                    </span>
                    <span className="whitespace-nowrap">
                      <GoalAmount
                        reserved={goal.reserved}
                        target={goal.target}
                        className="font-medium"
                      />
                    </span>
                  </p>
                  <Meter
                    className="mt-1"
                    value={goal.percent ?? 0}
                    tone={goal.percent === 100 ? "success" : "data"}
                    label={t("goalProgress", { name: goal.name })}
                  />
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
