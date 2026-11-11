"use client";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { usePlanningPageQuery } from "@/lib/private-query";
import {
  Archive,
  CalendarClock,
  Landmark,
  PiggyBank,
  ShieldCheck,
  Target,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { IconTile } from "@/components/ui/icon-tile";
import { Meter } from "@/components/ui/meter";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Stat, StatGrid } from "@/components/ui/stat";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import { GoalEditor } from "@/modules/planning/components/goal-editor";
import { MoneyValue } from "@/modules/transactions/components/money-value";

export function GoalsPageClient({ skeleton }: { skeleton: ReactNode }) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const query = usePlanningPageQuery("goals", "");
  if (query.isError)
    return (
      <>
        <PageHeader title={t("tab_goals")} />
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
  const { view, accounts: accountList, categories } = query.data;
  const active = accountList
    .filter((account) => !account.archived)
    .map(({ id, nickname }) => ({ id, nickname }));
  const today = view.today;
  const nameOf = (id: string) =>
    accountList.find((a) => a.id === id)?.nickname ?? "";
  const kindIcon = {
    goal: Target,
    provision: CalendarClock,
    emergency: ShieldCheck,
  } as const;
  const kindTone = {
    goal: "primary",
    provision: "amber",
    emergency: "teal",
  } as const;
  const allocationTone = {
    ok: "success",
    over: "danger",
    unknown: "warning",
  } as const;
  return (
    <>
      <PageHeader
        title={t("tab_goals")}
        description={t("goalsIntro")}
        actions={
          <FormDialog
            title={t("newGoal")}
            triggerLabel={t("newGoal")}
            triggerIcon="plus"
            size="lg"
          >
            <GoalEditor
              accounts={active}
              categories={categories}
              today={today}
            />
          </FormDialog>
        }
      />
      <PlanningTabs current="goals" />
      {view.items.length === 0 ? (
        <EmptyState
          icon={PiggyBank}
          tone="teal"
          heading="p"
          title={t("noGoals")}
          description={t("noGoalsNote")}
        />
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {view.items.map(({ goal, progress }) => (
            <li key={goal.id} className="min-w-0">
              <Card className="h-full p-3.5">
                <div className="flex items-start gap-2.5">
                  <IconTile
                    icon={kindIcon[goal.kind]}
                    tone={kindTone[goal.kind]}
                  />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-sm leading-5 font-semibold break-words">
                      {goal.name}
                    </h2>
                    <p className="text-xs leading-4 text-muted-foreground">
                      {t(`kind_${goal.kind}`)} ·{" "}
                      {t(`priority_${goal.priority}`)}
                      {" · "}
                      {goal.deadline ? day(goal.deadline) : t("noDeadline")}
                    </p>
                  </div>
                  <Badge
                    tone={goal.status === "completed" ? "success" : "primary"}
                  >
                    {t(`goalStatus_${goal.status}`)}
                  </Badge>
                </div>
                <Meter
                  className="mt-2.5"
                  value={progress.percent ?? 0}
                  tone={progress.percent === 100 ? "success" : "primary"}
                  label={t("goalProgress", { name: goal.name })}
                />
                <StatGrid className="mt-3 grid-cols-3">
                  <Stat label={t("target")}>
                    <MoneyValue value={progress.target} />
                  </Stat>
                  <Stat label={t("reservedOf")}>
                    <MoneyValue value={progress.reserved} tone="auto" />
                  </Stat>
                  <Stat label={t("remaining")}>
                    <MoneyValue value={progress.remaining} tone="auto" />
                  </Stat>
                </StatGrid>
                {goal.kind === "emergency" && progress.target === null && (
                  <Notice className="mt-2.5">{t("emergencyNoBase")}</Notice>
                )}
                {progress.monthlyNeeded && (
                  <p className="mt-2.5 text-xs leading-4 text-muted-foreground">
                    {t("monthlyNeeded")}:{" "}
                    <strong className="font-semibold text-foreground">
                      <MoneyValue value={progress.monthlyNeeded} />
                    </strong>
                    {progress.delayed && (
                      <>
                        {" · "}
                        {t("ifDelayed", {
                          months: progress.delayed.months,
                        })}{" "}
                        <MoneyValue value={progress.delayed.monthlyNeeded} />
                      </>
                    )}
                    {progress.anticipated && (
                      <>
                        {" · "}
                        {t("ifAnticipated", {
                          months: progress.anticipated.months,
                        })}{" "}
                        <MoneyValue
                          value={progress.anticipated.monthlyNeeded}
                        />
                      </>
                    )}
                  </p>
                )}
                {progress.overdue && (
                  <Notice tone="danger" className="mt-2.5">
                    {t("overdue")}
                  </Notice>
                )}
                <GoalEditor
                  goal={goal}
                  accounts={active}
                  categories={categories}
                  today={today}
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
      {view.items.length > 0 && (
        <p className="mt-2 text-xs leading-4 text-muted-foreground">
          {t("reserveStaysInBalance")}
        </p>
      )}
      <div className="mt-3 space-y-3">
        {view.allocations.length > 0 && (
          <Panel
            flush
            icon={Landmark}
            tone="sky"
            title={t("allocations")}
            description={t("allocationsNote")}
          >
            <ul className="divide-y divide-divider">
              {view.allocations.map((a) => (
                <li
                  key={a.accountId}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2 text-[13px]"
                >
                  <span className="min-w-0 font-medium">
                    {nameOf(a.accountId)}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      {t("reservedOf")}: <MoneyValue value={a.reserved} />
                    </span>
                    <span>
                      {t("balanceLabel")}: <MoneyValue value={a.balance} />
                    </span>
                    <Badge
                      tone={allocationTone[a.status]}
                      role={a.status === "over" ? "alert" : undefined}
                    >
                      {t(`allocation_${a.status}`)}
                    </Badge>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {view.archived.length > 0 && (
          <Disclosure
            variant="card"
            icon={Archive}
            summary={t("archivedGoals")}
            meta={<Badge>{view.archived.length}</Badge>}
          >
            <ul className="divide-y divide-divider text-[13px]">
              {view.archived.map((g) => (
                <li key={g.id} className="py-2">
                  <span className="font-medium">{g.name}</span>
                  <GoalEditor
                    goal={g}
                    accounts={active}
                    categories={categories}
                    today={today}
                  />
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
      </div>
    </>
  );
}
