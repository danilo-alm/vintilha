"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Archive, ChevronDown } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { GoalTrail } from "@/components/financial/goal-trail";
import { ShareBar } from "@/components/financial/share-bar";
import { AgendaIcon, GoalIcon, SavingsIcon } from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Masked } from "@/components/ui/meter";
import { Notice } from "@/components/ui/notice";
import { Stat, StatGrid } from "@/components/ui/stat";
import { usePlanningPage } from "@/lib/entity-selectors";
import { cn } from "@/lib/utils";
import { accountOptions } from "@/modules/cards/components/pay-accounts";
import { BlockTitle } from "@/modules/overview/components/home-blocks";
import { LabelIcon } from "@/modules/transactions/components/label-icon";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { goalsPage } from "../read-models/pages";
import { GoalAmount } from "./goal-amount";
import { GoalContribution, GoalEditor } from "./goal-editor";
import { PlanningFailure, PlanningTools } from "./planning-head";

type View = ReturnType<typeof goalsPage>;
const kindIcon = {
  goal: GoalIcon,
  provision: AgendaIcon,
  emergency: SavingsIcon,
} as const;
const hasAmount = (value: string | null) => !!value && /[1-9]/.test(value);

function GoalRow({
  item,
  data,
}: {
  item: View["view"]["items"][number];
  data: View;
}) {
  const t = useTranslations("Planning");
  const p = useTranslations("Plans");
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const details = useId();
  const { goal, progress } = item;
  const { view, accounts, categories } = data;
  const Icon = kindIcon[goal.kind];
  const category = categories.find(({ id }) => id === goal.categoryId);
  const active = goal.status === "active";
  const account = accounts.find(({ id }) => id === goal.accountId);
  const free =
    view.allocations.find((one) => one.accountId === goal.accountId)?.free ??
    null;
  return (
    <li className="border-b border-divider py-4.5 last:border-b-0 last:pb-0">
      <div className="flex items-center gap-3">
        {category ? (
          <LabelIcon icon={category.icon} className="size-[21px]" />
        ) : (
          <Icon aria-hidden="true" className="size-[21px] shrink-0" />
        )}
        <div className="relative min-w-0 flex-1">
          <h3 className="text-base leading-5 font-semibold [overflow-wrap:anywhere]">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={details}
              onClick={() => setOpen(!open)}
              className="rounded-md text-start after:absolute after:-inset-2 after:rounded-lg hover:after:bg-subtle/50 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
            >
              {goal.name}
              <ChevronDown
                aria-hidden="true"
                className={cn(
                  "ms-1 inline size-4 text-muted-foreground transition-transform",
                  open && "rotate-180",
                )}
              />
            </button>
          </h3>
          <p className="text-sm leading-5 text-muted-foreground">
            {goal.deadline
              ? p("untilDate", {
                  date: format.dateTime(
                    new Date(`${goal.deadline}T12:00:00Z`),
                    {
                      dateStyle: "medium",
                      timeZone: "UTC",
                    },
                  ),
                })
              : p("noDate")}
          </p>
        </div>
        {active ? (
          <GoalContribution
            goal={goal}
            progress={progress}
            account={account ? { ...account, free } : null}
            today={view.today}
          />
        ) : (
          <Badge tone="success">{t(`goalStatus_${goal.status}`)}</Badge>
        )}
      </div>
      <div className="mt-2.5">
        <GoalTrail
          percent={progress.percent ?? 0}
          label={t("goalProgress", { name: goal.name })}
        />
      </div>
      {/* Side by side at any width: short of room, both sides fold between a value and its words. */}
      <div className="mt-2 flex items-start justify-between gap-x-2 text-sm leading-5 sm:gap-x-4">
        <p className="flex flex-wrap items-baseline gap-x-1 *:whitespace-nowrap">
          <GoalAmount
            reserved={progress.reserved}
            target={progress.target}
            className="text-[15px] font-semibold"
          />
        </p>
        {progress.emergency ? (
          <p className="text-end text-balance text-muted-foreground">
            <Masked>
              {p("covers", {
                months: Number(progress.emergency.monthsCovered),
              })}
            </Masked>
          </p>
        ) : (
          active &&
          hasAmount(progress.monthlyNeeded) && (
            <p className="flex flex-wrap items-baseline justify-end gap-x-1 whitespace-nowrap text-muted-foreground">
              {p.rich("perMonth", {
                amount: () => <MoneyValue value={progress.monthlyNeeded} />,
              })}
            </p>
          )
        )}
      </div>
      {goal.kind === "emergency" && progress.target === null && (
        <Notice className="mt-2.5">{t("emergencyNoBase")}</Notice>
      )}
      {progress.overdue && (
        <Notice tone="danger" className="mt-2.5">
          {t("overdue")}
        </Notice>
      )}
      <div
        id={details}
        hidden={!open}
        className="mt-3 border-t border-divider pt-3"
      >
        <StatGrid className=" grid-cols-2 sm:grid-cols-4">
          <Stat label={t("remaining")}>
            <MoneyValue value={progress.remaining} tone="auto" />
          </Stat>
          <Stat label={t("priority")}>{t(`priority_${goal.priority}`)}</Stat>
          {progress.delayed && (
            <Stat label={t("ifDelayed", { months: progress.delayed.months })}>
              <MoneyValue value={progress.delayed.monthlyNeeded} />
            </Stat>
          )}
          {progress.anticipated && (
            <Stat
              label={t("ifAnticipated", {
                months: progress.anticipated.months,
              })}
            >
              <MoneyValue value={progress.anticipated.monthlyNeeded} />
            </Stat>
          )}
        </StatGrid>
        {progress.emergency && (
          <p className="mt-3 text-[13px] leading-5 text-muted-foreground">
            {t(`emergencyBase_${progress.emergency.source}`, {
              months: goal.emergencyMonths ?? 0,
            })}{" "}
            <MoneyValue value={progress.emergency.monthlyBase} />
          </p>
        )}
        <GoalEditor
          goal={goal}
          accounts={accounts.filter((one) => !one.archived)}
          categories={categories}
        />
      </div>
    </li>
  );
}

export function GoalsPageClient({ skeleton }: { skeleton: ReactNode }) {
  const t = useTranslations("Planning");
  const x = useTranslations("PlanningExtras");
  const p = useTranslations("Plans");
  const query = usePlanningPage("goals", "");
  if (query.error) return <PlanningFailure onRetry={() => query.retry()} />;
  if (!query.data) return skeleton;
  const { view, accounts: accountList, categories } = query.data;
  const accounts = accountList.filter((account) => !account.archived);
  const create = (
    <FormDialog
      title={t("newGoal")}
      triggerLabel={t("newGoal")}
      triggerIcon="plus"
    >
      <GoalEditor accounts={accounts} categories={categories} />
    </FormDialog>
  );
  return (
    <>
      <PlanningTools
        tools={create}
        compact={<div className="flex justify-end">{create}</div>}
      />
      {view.items.length === 0 ? (
        <EmptyState
          icon={GoalIcon}
          title={t("noGoals")}
          description={t("noGoalsNote")}
        />
      ) : (
        <>
          <Anchor bodyClassName="flex flex-col gap-x-15 gap-y-3.5 sm:flex-row sm:items-end">
            <AnchorFigure
              className="sm:min-w-72"
              label={p("savedForGoals")}
              value={<MoneyValue value={view.totalReserved} tone="auto" />}
              help={`${t("reserveStaysInBalance")} ${t("allocationsNote")}`}
            />
            {view.perMonth && (
              <div className="min-w-0 sm:pb-0.5">
                <p className="text-[15px] leading-6 text-muted-foreground">
                  {p("toReachDates")}
                </p>
                <p className="flex flex-wrap items-baseline gap-x-2 text-[15px] leading-7">
                  {p.rich("amountPerMonth", {
                    amount: () => (
                      <MoneyValue
                        value={view.perMonth}
                        className="text-2xl leading-7 font-semibold tracking-[-0.01em]"
                      />
                    ),
                  })}
                </p>
              </div>
            )}
          </Anchor>
          <div
            className={cn(
              "mt-3 grid items-start gap-3 sm:mt-4 sm:gap-4",
              view.allocations.length > 0 &&
                "xl:grid-cols-[minmax(0,1fr)_21.25rem]",
            )}
          >
            <Card className="min-w-0 px-4 py-4.5 sm:px-6 sm:py-5.5">
              <section>
                <BlockTitle title={p("goalsOrder")} />
                <ul>
                  {view.items.map((item) => (
                    <GoalRow
                      key={item.goal.id}
                      item={item}
                      data={query.data!}
                    />
                  ))}
                </ul>
              </section>
            </Card>
            {view.allocations.length > 0 && (
              <Card className="min-w-0 px-4 py-4.5 sm:px-5.5 sm:py-5">
                <section>
                  <BlockTitle title={p("whereMoney")} note={p("whereNote")} />
                  <ul className="mt-0.5">
                    {view.allocations.map((one) => {
                      const account = accountList.find(
                        ({ id }) => id === one.accountId,
                      );
                      return (
                        <li
                          key={one.accountId}
                          className="border-b border-divider last:border-b-0"
                        >
                          <Link
                            href={`/app/accounts/${one.accountId}`}
                            className="-mx-2 block rounded-lg px-2 py-3 transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                          >
                            <span className="flex items-center gap-2.5">
                              {account && accountOptions([account])[0]!.icon}
                              <span className="min-w-0 flex-1 text-[15px] leading-5 font-medium [overflow-wrap:anywhere]">
                                {account?.nickname}
                              </span>
                            </span>
                            <ShareBar
                              className="mt-2"
                              size="sm"
                              parts={[
                                {
                                  key: "reserved",
                                  share: one.balance === null ? 0 : one.share,
                                  fill:
                                    one.status === "over" ? "danger" : "today",
                                },
                              ]}
                            />
                            <span className="mt-2 block text-[13px] leading-[1.125rem] text-muted-foreground">
                              <MoneyValue value={one.reserved} />
                              {one.balance !== null && (
                                <>
                                  {" "}
                                  {x("of")} <MoneyValue value={one.balance} />
                                </>
                              )}
                            </span>
                            {hasAmount(one.free) && (
                              <span className="block text-[13px] leading-[1.125rem] font-medium text-foreground">
                                {p.rich("withoutGoal", {
                                  amount: () => <MoneyValue value={one.free} />,
                                })}
                              </span>
                            )}
                            {one.status !== "ok" && (
                              <span
                                className={cn(
                                  "mt-1 block text-[13px] leading-[1.125rem]",
                                  one.status === "over"
                                    ? "text-danger"
                                    : "text-warning",
                                )}
                              >
                                {t(`allocation_${one.status}`)}
                              </span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              </Card>
            )}
          </div>
        </>
      )}
      {view.archived.length > 0 && (
        <Disclosure
          variant="card"
          className="mt-3 sm:mt-4"
          icon={Archive}
          summary={t("archivedGoals")}
          meta={<Badge>{view.archived.length}</Badge>}
        >
          <ul className="divide-y divide-divider text-[15px]">
            {view.archived.map((goal) => (
              <li key={goal.id} className="py-2">
                <span className="font-medium">{goal.name}</span>
                <GoalEditor
                  goal={goal}
                  accounts={accounts}
                  categories={categories}
                />
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </>
  );
}
