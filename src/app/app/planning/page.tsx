import Link from "next/link";
import { getTranslations } from "next-intl/server";
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  PiggyBank,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { MetricCard } from "@/components/financial/metric-card";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { dateFormatters } from "@/modules/planning/components/format";
import { isApplicationFailure } from "@/modules/access/application/access";

export default async function PlanningHome() {
  const { planning, cookie } = await privatePage();
  const t = await getTranslations("Planning");
  const { day } = await dateFormatters();
  const [budgets, agenda, goals] = await Promise.all([
    planning.budgets(cookie),
    planning.agenda(cookie, {}),
    planning.goals(cookie),
  ]);
  let projection;
  try {
    projection = await planning.projection(cookie, {});
  } catch (error) {
    if (!isApplicationFailure(error)) throw error;
  }
  const alerts = budgets.items.filter((i) => i.result.state !== "ok").length;
  const consolidated = projection?.projection.consolidated;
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
              ? t("projectedUntil", { date: day(projection.projection.until) })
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
          description={t("goalsSummary", { count: goals.items.length })}
        />
        <MetricCard
          label={t("tab_budgets")}
          value={budgets.items.length}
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
          flush={agenda.items.length > 0}
          icon={CalendarDays}
          tone="sky"
          title={t("tab_agenda")}
          actions={open("/app/planning/agenda")}
        >
          {agenda.items.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {t("agendaEmpty")}
            </p>
          ) : (
            <ul className="divide-y divide-divider">
              {agenda.items.slice(0, 5).map((item) => (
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
          flush={budgets.items.length > 0}
          icon={Wallet}
          tone="primary"
          title={t("tab_budgets")}
          actions={open("/app/planning/budgets")}
        >
          {budgets.items.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">
              {t("noBudgets")}
            </p>
          ) : (
            <ul className="divide-y divide-divider">
              {budgets.items.slice(0, 5).map(({ budget, result }) => (
                <li
                  key={budget.id}
                  className="flex items-center justify-between gap-3 px-4 py-2 text-[13px]"
                >
                  <span className="min-w-0 truncate font-medium">
                    {budget.name}
                  </span>
                  <span
                    className={
                      result.state === "over" ? "text-danger" : undefined
                    }
                  >
                    <MoneyValue value={result.available} tone="auto" />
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
