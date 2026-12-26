"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { GoalTrail } from "@/components/financial/goal-trail";
import { Timeline } from "@/components/financial/timeline";
import { TrailChart, type TrailMark } from "@/components/financial/trail-chart";
import { Card } from "@/components/ui/card";
import { Masked } from "@/components/ui/meter";
import { usePlanningSummary } from "@/lib/entity-selectors";
import { formatMoney } from "@/lib/format-money";
import { useDayMonth } from "@/lib/use-day-month";
import { BlockTitle } from "@/modules/overview/components/home-blocks";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { AheadStep } from "../read-models/agenda";
import { useAgendaText } from "./agenda-item";
import { BudgetBar, BudgetLeftText } from "./budget-bar";
import { PlanningFailure } from "./planning-head";

/** The first and the middle of each month, which is what a person looks for in two months. */
function useAheadAxis() {
  const day = useDayMonth();
  return (from: string, until: string) => {
    const start = Date.parse(`${from}T12:00:00Z`);
    const length = Date.parse(`${until}T12:00:00Z`) - start;
    const months = [0, 1, 2].map((shift) => {
      const date = new Date(Date.parse(`${from.slice(0, 7)}-01T12:00:00Z`));
      date.setUTCMonth(date.getUTCMonth() + shift);
      return date.toISOString().slice(0, 7);
    });
    const text = (date: string) =>
      day(date).replace(" de ", " ").replace(".", "");
    return [
      { x: 0, text: text(from) },
      ...months
        .flatMap((month) => [`${month}-01`, `${month}-15`])
        .map((date) => ({
          x: (Date.parse(`${date}T12:00:00Z`) - start) / length,
          date,
        }))
        .filter(({ x }) => x > 0.08 && x < 0.97)
        .map(({ x, date }) => ({ x, text: text(date), wide: x < 0.2 })),
    ];
  };
}

function AheadChart({
  steps,
  until,
}: {
  steps: readonly AheadStep[];
  until: string;
}) {
  const t = useTranslations("Plans");
  const home = useTranslations("Home");
  const locale = useLocale();
  const axis = useAheadAxis();
  const day = useDayMonth();
  const money = (value: string) => formatMoney(value, locale, "BRL");
  const points = steps.map((step): TrailMark => {
    const point = { x: step.at, value: step.value };
    if (step.kind === "today")
      return {
        ...point,
        mark: "today",
        label: home("today"),
        note: money(step.value),
        wide: "note",
      };
    if (step.kind === "income")
      return {
        ...point,
        mark: "plan",
        label:
          step.income && step.income.length <= 18
            ? step.income
            : home("income"),
        note: money(step.value),
        wide: "note",
      };
    if (step.kind === "low")
      return {
        ...point,
        mark: "plan",
        label: money(step.value),
        below: true,
        wide: "all",
      };
    return step.kind === "expected" ? { ...point, mark: "plan" } : point;
  });
  return (
    <TrailChart
      height={250}
      phoneHeight={190}
      className="mt-3.5"
      label={t("aheadLabel", { date: day(until) })}
      points={points}
      axis={axis(steps[0]!.date, until)}
    />
  );
}

/** A block of the home: what the area says first and the way to it. */
function Block({
  title,
  href,
  empty,
  children,
}: {
  title: string;
  href: string;
  /** Shown instead of the content when there is nothing yet. */
  empty: string | false;
  children: ReactNode;
}) {
  const t = useTranslations("Planning");
  return (
    <Card className="min-w-0 px-4 py-4.5 sm:px-5.5 sm:py-5">
      <section>
        <BlockTitle
          title={title}
          href={href}
          action={t("open")}
          label={`${t("open")}: ${title}`}
        />
        {empty ? (
          <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
            {empty}
          </p>
        ) : (
          children
        )}
      </section>
    </Card>
  );
}

export function PlanningHomeClient({ skeleton }: { skeleton: ReactNode }) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const query = usePlanningSummary();
  const text = useAgendaText(query.data?.today ?? "");
  if (query.error) return <PlanningFailure onRetry={() => query.retry()} />;
  if (!query.data) return skeleton;

  const { limits, agenda, goals, free, trail, icons } = query.data;
  const iconOf = (id: string | null) =>
    icons.find((category) => category.id === id)?.icon ?? "tag";
  return (
    <>
      <Anchor>
        {free && trail ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[17px] leading-[1.35rem] font-semibold">
                  {p("aheadTitle")}
                </h2>
                <p className="mt-0.5 text-[13px] leading-[1.125rem] text-muted-foreground">
                  {p("aheadNote")}
                </p>
              </div>
              <Link
                href="/app/planning/projection"
                className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline max-sm:hidden pointer-fine:min-h-7"
              >
                {t("nav_projection")}
                <ChevronRight aria-hidden="true" className="size-3.5" />
              </Link>
            </div>
            <AheadChart steps={trail.steps} until={trail.until} />
            <Link
              href="/app"
              className="mt-3.5 flex flex-col gap-x-3 gap-y-0.5 border-t border-divider pt-3.5 text-[15px] leading-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex-row sm:flex-wrap sm:items-center"
            >
              <span className="text-muted-foreground">
                {t("freeUntil", {
                  date: format.dateTime(new Date(`${free.until}T12:00:00Z`), {
                    day: "numeric",
                    month: "long",
                    timeZone: "UTC",
                  }),
                })}
              </span>
              <MoneyValue
                value={free.amount}
                tone="auto"
                className="text-[30px] leading-9 font-semibold tracking-[-0.02em] sm:text-[26px]"
              />
              {free.perDay === null ? (
                <span className="text-danger">{t("freeNegative")}</span>
              ) : (
                <span>
                  {p.rich("perDay", {
                    amount: () => <MoneyValue value={free.perDay} />,
                  })}
                </span>
              )}
            </Link>
          </>
        ) : (
          <AnchorFigure
            label={t("freeLabel")}
            value={<MoneyValue value={null} tone="auto" />}
            help={t("freeNote")}
          >
            <p className="mt-1 text-[15px] leading-6 text-muted-foreground">
              {t("freeMissing")}{" "}
              <Link
                href="/app/accounts"
                className="font-semibold text-primary hover:underline"
              >
                {t("openAccounts")}
              </Link>
            </p>
          </AnchorFigure>
        )}
      </Anchor>
      <div className="mt-3 grid gap-3 sm:mt-4 sm:gap-4 lg:grid-cols-3">
        <Block
          title={t("nav_agenda")}
          href="/app/planning/agenda"
          empty={agenda.length === 0 && t("agendaEmptyNote")}
        >
          <Timeline
            className="mt-1"
            items={agenda.map((item) => text.line(item, false))}
          />
        </Block>
        <Block
          title={p("limitsTitle")}
          href="/app/planning/budgets"
          empty={limits.length === 0 && t("noBudgetsNote")}
        >
          <ul className="mt-2.5 space-y-3.5">
            {limits.map((item) => (
              <li key={item.id}>
                <p className="flex items-center gap-2 text-[15px] leading-5">
                  <LabelIcon
                    icon={iconOf(item.categoryId)}
                    className="size-[17px] text-muted-foreground"
                  />
                  <span className="min-w-0 flex-1 truncate" title={item.name}>
                    {item.name}
                  </span>
                  <BudgetLeftText result={item} />
                </p>
                <BudgetBar {...item} className="mt-1.5" size="sm" />
              </li>
            ))}
          </ul>
        </Block>
        <Block
          title={t("nav_goals")}
          href="/app/planning/goals"
          empty={goals.length === 0 && t("noGoalsNote")}
        >
          <ul className="mt-2.5 space-y-3">
            {goals.map((goal) => (
              <li key={goal.id}>
                <p className="flex items-baseline justify-between gap-2.5 text-[15px] leading-5">
                  <span className="min-w-0 truncate" title={goal.name}>
                    {goal.name}
                  </span>
                  {goal.percent !== null && (
                    <span className="text-sm text-muted-foreground tabular-nums">
                      <Masked>{goal.percent}%</Masked>
                    </span>
                  )}
                </p>
                <div className="mt-1">
                  <GoalTrail
                    percent={goal.percent ?? 0}
                    label={t("goalProgress", { name: goal.name })}
                  />
                </div>
              </li>
            ))}
          </ul>
        </Block>
      </div>
    </>
  );
}
