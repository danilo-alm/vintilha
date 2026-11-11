"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  PiggyBank,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { MetricCard } from "@/components/financial/metric-card";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { usePlanningSummaryQuery } from "@/lib/private-query";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { PlanningHomeSkeleton } from "./planning-home-skeleton";
import { PlanningTabs } from "./planning-tabs";

export function PlanningHomeClient() {
  const t = useTranslations("Planning");
  const format = useFormatter();
  const query = usePlanningSummaryQuery();
  if (query.isError)
    return (
      <>
        <PageHeader title={t("title")} description={t("intro")} />
        <PlanningTabs current="" />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => void query.refetch()}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return <PlanningHomeSkeleton />;

  const { budgets, agenda, goals, projection } = query.data;
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const alerts = budgets.alerts;
  const consolidated = projection;
  const open = (href: string) => (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
    >
      {t("open")}
      <ArrowRight aria-hidden="true" className="size-3" />
    </Link>
  );
  return (
    <>
      <PageHeader title={t("title")} description={t("intro")} />
      <PlanningTabs current="" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          primary={consolidated?.projected != null}
          tone="warning"
          className="col-span-2 lg:col-span-1"
          label={t("projectedLabel")}
          value={<MoneyValue value={consolidated?.projected ?? null} />}
          description={
            consolidated?.projected != null && projection
              ? t("projectedUntil", { date: day(projection.until) })
              : t("projectionLimited")
          }
          icon={TrendingUp}
          href="/app/planning/projection"
          linkLabel={t("open")}
          linkAriaLabel={`${t("open")}: ${t("tab_projection")}`}
        />
        <MetricCard
          label={t("reservedTotal")}
          value={<MoneyValue value={goals.totalReserved} tone="auto" />}
          icon={PiggyBank}
          tone="teal"
          description={t("goalsSummary", { count: goals.count })}
        />
        <MetricCard
          label={t("tab_budgets")}
          value={budgets.count}
          icon={Wallet}
          tone="primary"
          description={t("activeBudgets")}
        />
        <MetricCard
          className="col-span-2 lg:col-span-1"
          label={t("alertsLabel")}
          value={alerts}
          icon={BellRing}
          tone={alerts > 0 ? "warning" : "neutral"}
          description={t("alertsNote")}
        />
      </div>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <Panel
          flush={agenda.length > 0}
          icon={CalendarDays}
          tone="sky"
          title={t("tab_agenda")}
          actions={open("/app/planning/agenda")}
        >
          {agenda.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {t("agendaEmpty")}
            </p>
          ) : (
            <ul className="divide-y divide-divider">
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
                    </span>
                  </span>
                  {item.amount && (
                    <span
                      className={
                        item.kind === "income" ? "text-success" : undefined
                      }
                    >
                      <MoneyValue value={item.amount} />
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          flush={budgets.count > 0}
          icon={Wallet}
          tone="primary"
          title={t("tab_budgets")}
          actions={open("/app/planning/budgets")}
        >
          {budgets.count === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {t("noBudgets")}
            </p>
          ) : (
            <ul className="divide-y divide-divider">
              {budgets.items.map(({ id, name, available, state }) => (
                <li
                  key={id}
                  className="flex items-center justify-between gap-3 px-4 py-2 text-[13px]"
                >
                  <span className="min-w-0 truncate font-medium">{name}</span>
                  <span
                    className={state === "over" ? "text-danger" : undefined}
                  >
                    <MoneyValue value={available} tone="auto" />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
