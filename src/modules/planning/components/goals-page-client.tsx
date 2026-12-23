"use client";

import { GoalAmount } from "./goal-amount";
import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { usePlanningPage } from "@/lib/entity-selectors";
import { Archive, ShieldCheck } from "lucide-react";
import { AgendaIcon, GoalIcon } from "@/components/icons";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { ShareBar } from "@/components/financial/share-bar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Masked, Meter } from "@/components/ui/meter";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Stat, StatGrid } from "@/components/ui/stat";
import { PlanningTabs } from "@/modules/planning/components/planning-tabs";
import {
  GoalContribution,
  GoalEditor,
} from "@/modules/planning/components/goal-editor";
import { cn } from "@/lib/utils";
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
  const query = usePlanningPage("goals", "");
  if (query.error)
    return (
      <>
        <PageHeader title={t("nav_goals")} />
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
  const { view, accounts: accountList, categories } = query.data;
  const accounts = accountList
    .filter((account) => !account.archived)
    .map(({ id, nickname }) => ({ id, nickname }));
  const today = view.today;
  const nameOf = (id: string) =>
    accountList.find((a) => a.id === id)?.nickname ?? "";
  const freeIn = (id: string | null) =>
    view.allocations.find((a) => a.accountId === id)?.free ?? null;
  const hasAmount = (value: string | null) => !!value && /[1-9]/.test(value);
  const kindIcon = {
    goal: GoalIcon,
    provision: AgendaIcon,
    emergency: ShieldCheck,
  } as const;
  return (
    <>
      <PlanningTabs current="goals" />
      <PageHeader
        title={t("nav_goals")}
        description={t("goalsIntro")}
        actions={
          <FormDialog
            title={t("newGoal")}
            triggerLabel={t("newGoal")}
            triggerIcon="plus"
            size="lg"
          >
            <GoalEditor accounts={accounts} categories={categories} />
          </FormDialog>
        }
      />
      {view.items.length === 0 ? (
        <EmptyState
          icon={GoalIcon}
          heading="p"
          title={t("noGoals")}
          description={t("noGoalsNote")}
        />
      ) : (
        <>
          <Anchor>
            <AnchorFigure
              label={t("reservedTotal")}
              value={<MoneyValue value={view.totalReserved} tone="auto" />}
              help={`${t("reserveStaysInBalance")} ${t("allocationsNote")}`}
            >
              {view.allocations.length > 0 && (
                <ul
                  aria-label={t("allocations")}
                  className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2 xl:grid-cols-3"
                >
                  {view.allocations.map((a) => (
                    <li key={a.accountId} className="min-w-0 text-[13px]">
                      <p className="flex flex-wrap items-baseline justify-between gap-x-3 leading-5">
                        <span
                          className="max-w-full truncate font-medium"
                          title={nameOf(a.accountId)}
                        >
                          {nameOf(a.accountId)}
                        </span>
                        <span className="whitespace-nowrap text-muted-foreground">
                          <MoneyValue
                            value={a.reserved}
                            className="font-medium text-foreground"
                          />
                          {a.balance !== null && (
                            <>
                              {" "}
                              {x("of")} <MoneyValue value={a.balance} />
                            </>
                          )}
                        </span>
                      </p>
                      <ShareBar
                        className="mt-1.5"
                        size="sm"
                        parts={[
                          {
                            key: "reserved",
                            share: a.balance === null ? 0 : a.share,
                            fill: a.status === "over" ? "danger" : "2",
                          },
                        ]}
                      />
                      {a.status !== "ok" && (
                        <p
                          role={a.status === "over" ? "alert" : undefined}
                          className={cn(
                            "mt-1 text-xs leading-4",
                            a.status === "over"
                              ? "text-danger"
                              : "text-warning",
                          )}
                        >
                          {t(`allocation_${a.status}`)}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </AnchorFigure>
          </Anchor>
          <ul className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {view.items.map(({ goal, progress }) => {
              const Icon = kindIcon[goal.kind];
              const active = goal.status === "active";
              return (
                <li key={goal.id} className="min-w-0">
                  <Card className="flex h-full flex-col p-4">
                    <div className="flex items-center gap-2">
                      <Icon
                        aria-hidden="true"
                        className="size-[18px] shrink-0 text-muted-foreground"
                      />
                      <h2
                        className="min-w-0 flex-1 truncate text-sm leading-5 font-semibold"
                        title={goal.name}
                      >
                        {goal.name}
                      </h2>
                      {active ? (
                        progress.percent !== null && (
                          <span className="text-[13px] text-muted-foreground tabular-nums">
                            <Masked>{progress.percent}%</Masked>
                          </span>
                        )
                      ) : (
                        <Badge tone="success">
                          {t(`goalStatus_${goal.status}`)}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-5">
                      <GoalAmount
                        reserved={progress.reserved}
                        target={progress.target}
                        className="text-xl leading-7 font-semibold tracking-[-0.01em]"
                      />
                    </p>
                    <Meter
                      className="mt-2 h-2.5"
                      value={progress.percent ?? 0}
                      tone={progress.percent === 100 ? "success" : "data"}
                      label={t("goalProgress", { name: goal.name })}
                    />
                    {goal.kind === "emergency" && progress.target === null && (
                      <Notice className="mt-2.5">{t("emergencyNoBase")}</Notice>
                    )}
                    {progress.overdue && (
                      <Notice tone="danger" className="mt-2.5">
                        {t("overdue")}
                      </Notice>
                    )}
                    <div className="mt-auto flex min-h-11 flex-wrap items-center justify-between gap-2 pt-3">
                      <p className="min-w-0 text-[13px] leading-5">
                        {active && hasAmount(progress.monthlyNeeded) && (
                          <span className="block font-medium">
                            {t.rich("monthlyStep", {
                              amount: () => (
                                <MoneyValue value={progress.monthlyNeeded} />
                              ),
                            })}
                          </span>
                        )}
                        {progress.emergency ? (
                          <span className="block text-muted-foreground">
                            <Masked>
                              {t("coversShort", {
                                months: Number(
                                  progress.emergency.monthsCovered,
                                ),
                              })}
                            </Masked>
                          </span>
                        ) : null}
                        {goal.deadline && (
                          <span className="block text-muted-foreground">
                            {t("deadlineOn", { date: day(goal.deadline) })}
                          </span>
                        )}
                      </p>
                      {active && <GoalContribution goal={goal} today={today} />}
                    </div>
                    <Disclosure className="mt-1" summary={t("details")}>
                      <StatGrid className="mt-2 grid-cols-2">
                        <Stat label={t("remaining")}>
                          <MoneyValue value={progress.remaining} tone="auto" />
                        </Stat>
                        <Stat label={t("priority")}>
                          {t(`priority_${goal.priority}`)}
                        </Stat>
                        {progress.delayed && (
                          <Stat
                            label={t("ifDelayed", {
                              months: progress.delayed.months,
                            })}
                          >
                            <MoneyValue
                              value={progress.delayed.monthlyNeeded}
                            />
                          </Stat>
                        )}
                        {progress.anticipated && (
                          <Stat
                            label={t("ifAnticipated", {
                              months: progress.anticipated.months,
                            })}
                          >
                            <MoneyValue
                              value={progress.anticipated.monthlyNeeded}
                            />
                          </Stat>
                        )}
                        {active &&
                          hasAmount(progress.remaining) &&
                          hasAmount(freeIn(goal.accountId)) && (
                            <Stat
                              className="col-span-2"
                              label={t("freeInAccount", {
                                account: nameOf(goal.accountId!),
                              })}
                              hint={t("freeInAccountStep")}
                            >
                              <MoneyValue value={freeIn(goal.accountId)} />
                            </Stat>
                          )}
                      </StatGrid>
                      {progress.emergency && (
                        <p className="mt-3 text-xs leading-4 text-muted-foreground">
                          <strong className="font-semibold text-foreground">
                            <Masked>
                              {t("monthsCovered", {
                                months: Number(
                                  progress.emergency.monthsCovered,
                                ),
                              })}
                            </Masked>
                          </strong>{" "}
                          {t(`emergencyBase_${progress.emergency.source}`, {
                            months: goal.emergencyMonths ?? 0,
                          })}{" "}
                          <MoneyValue value={progress.emergency.monthlyBase} />
                        </p>
                      )}
                      <GoalEditor
                        goal={goal}
                        accounts={accounts}
                        categories={categories}
                      />
                    </Disclosure>
                  </Card>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="mt-3 space-y-3">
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
                    accounts={accounts}
                    categories={categories}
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
