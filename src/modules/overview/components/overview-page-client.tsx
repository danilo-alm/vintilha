"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { TrailChart } from "@/components/financial/trail-chart";
import { CardsIcon, CategoriesIcon, IncomeIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { FormDialog } from "@/components/ui/form-dialog";
import { IconTile } from "@/components/ui/icon-tile";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { MultiSelect } from "@/components/ui/multi-select";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { useOverviewPage } from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import { usePhone } from "@/lib/use-phone";
import { useTrailDetail } from "@/modules/balances/components/trail-detail";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { cn } from "@/lib/utils";
import { daysInMonth } from "@/modules/cards/domain/card";
import { FreeHero } from "@/modules/planning/components/free-hero";
import {
  trailMarks,
  useTrailAxis,
} from "@/modules/planning/components/trail-marks";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { starterCount } from "@/modules/transactions/domain/starter-labels";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import {
  BudgetBlock,
  GoalsAndWorth,
  GoalsBlock,
  HistoryBlock,
  MonthBlock,
  NextBlock,
  ReviewStrip,
  SpentBlock,
  WorthBlock,
} from "./home-blocks";

const asList = (value: string | string[] | undefined) =>
  value === undefined ? [] : typeof value === "string" ? [value] : value;

/** Before the first account: one step, and what the page will do with it. */
function FirstSteps() {
  const a = useTranslations("Areas");
  const t = useTranslations("Home");
  const next = [
    ["income", IncomeIcon, "/app/planning/agenda"],
    ["cards", CardsIcon, "/app/cards/new"],
    ["categories", CategoriesIcon, "/app/organization"],
  ] as const;
  return (
    <div className="grid gap-3 sm:gap-4">
      <Anchor bodyClassName="grid gap-5 sm:p-10">
        <h2 className="max-w-[35rem] text-[1.625rem] leading-[1.2] font-semibold tracking-[-0.01em] sm:text-[2.125rem]">
          {t("emptyTitle")}
        </h2>
        <p className="max-w-[35rem] text-base leading-6 text-muted-foreground">
          {t("emptyNote")}
        </p>
        {/* Drawn once for each width, so that the dots keep their size. */}
        {(
          [
            [
              "sm:hidden",
              "0 0 351 120",
              "M8 100H103Q118 100 118 90V62Q118 50 132 50H230Q246 50 246 40V34Q246 24 262 24H330",
              [8, 100],
              [336, 24],
            ],
            [
              "max-sm:hidden",
              "0 0 760 170",
              "M8 140H228Q258 140 258 130V85Q258 71 289 71H502Q532 71 532 58V40Q532 30 562 30H736",
              [10, 140],
              [744, 30],
            ],
          ] as const
        ).map(([when, box, path, start, end]) => (
          <svg
            key={when}
            aria-hidden="true"
            viewBox={box}
            className={cn("h-auto w-full", when)}
          >
            <path
              d={path}
              fill="none"
              className="stroke-trail"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray="0.1 8"
            />
            <circle cx={start[0]} cy={start[1]} r="7" className="fill-today" />
            <circle
              cx={end[0]}
              cy={end[1]}
              r="9"
              className="fill-card stroke-today"
              strokeWidth="4"
            />
          </svg>
        ))}
        <div className="flex flex-wrap gap-2.5 max-sm:[&>*]:w-full max-sm:[&_button]:w-full">
          <FormDialog
            title={a("newAccount")}
            triggerLabel={a("firstAccount")}
            triggerIcon="none"
          >
            <AccountForm basePath="/app" apiPath="/api" />
          </FormDialog>
          <Button asChild variant="soft">
            <Link href="/app/imports/new">{t("importStatement")}</Link>
          </Button>
        </div>
      </Anchor>
      <Panel title={t("afterTitle")}>
        <ul className="-my-1">
          {next.map(([key, icon, href]) => (
            <li key={key} className="border-b border-divider last:border-0">
              <Link
                href={href}
                className="-mx-2 flex min-h-11 items-center gap-3 rounded-lg px-2 py-2.5 transition-colors hover:bg-subtle/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <IconTile icon={icon} className="size-9" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] leading-5 font-medium">
                    {t(`after_${key}`)}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-[1.125rem] text-muted-foreground">
                    {t(`after_${key}Note`, { count: starterCount })}
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

export function OverviewPageClient({
  input,
  skeleton,
}: {
  input: Record<string, string | string[] | undefined>;
  skeleton: ReactNode;
}) {
  const a = useTranslations("Areas");
  const t = useTranslations("OverviewExtras");
  const home = useTranslations("Home");
  const planning = useTranslations("Planning");
  const flow = useTranslations("LedgerFlow");
  const format = useFormatter();
  const locale = useLocale();
  const day = useDayMonth();
  const axis = useTrailAxis();
  const detail = useTrailDetail();
  const router = useRouter();
  const phone = usePhone();
  const accountIds = [
    ...new Set([...asList(input.accountIds), ...asList(input.accountId)]),
  ];
  const requested = typeof input.month === "string" ? input.month : undefined;
  const filters = new URLSearchParams();
  if (requested) filters.set("month", requested);
  for (const id of accountIds) filters.append("accountIds", id);
  const query = useOverviewPage(filters.toString());
  if (query.error)
    return (
      <>
        <PageHeader title={a("overview")} />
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
  if (!query.data) return skeleton;
  const {
    accounts: list,
    labels,
    data,
    monthly,
    balance,
    home: view,
  } = query.data;
  if (list.length === 0)
    return (
      <>
        <PageHeader title={a("overview")} />
        <FirstSteps />
      </>
    );
  const newEntry = (
    <FormDialog title={a("newEntry")} triggerLabel={a("newEntry")} floating>
      <EntryForm
        accounts={list}
        labels={labels}
        returnQuery=""
        initialAccountId={accountIds.length === 1 ? accountIds[0] : undefined}
      />
    </FormDialog>
  );
  if (!data || !balance || !view)
    return (
      <>
        <PageHeader title={a("overview")} actions={newEntry} />
        <Notice tone="danger" role="alert">
          {flow("invalidFilters")}{" "}
          <Link href="/app" className="font-medium underline">
            {flow("reset")}
          </Link>
        </Notice>
      </>
    );

  // Links open the records behind a number, in the same recorte of accounts.
  const scoped = (params: Record<string, string>) => {
    const query = new URLSearchParams(params);
    if (accountIds.length === 1) query.set("accountId", accountIds[0]!);
    else for (const id of accountIds) query.append("accountIds", id);
    return query;
  };
  const records = (params: Record<string, string>) =>
    `/app/transactions?${scoped(params)}`;
  const evidence = (metric: string) =>
    `/app/transactions/evidence?${scoped({ ...data.period, metric })}`;

  const monthOnly = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "long",
      timeZone: "UTC",
    });
  const monthName = monthOnly(data.month);
  const title =
    monthName.charAt(0).toLocaleUpperCase(locale) + monthName.slice(1);
  const dayNumber = (date: string) => Number(date.slice(8));
  const reference = monthOnly(data.reference.from.slice(0, 7));
  const known = balance.knownCount > 0 || accountIds.length > 0;
  const nextBlock = <NextBlock items={view.next} today={data.today} />;
  const budgetBlock = (
    <BudgetBlock
      budget={data.budget}
      limits={view.limits}
      byCategory={data.categoryBudgets}
      month={data.month}
    />
  );
  const monthBlock = (
    <MonthBlock
      month={view.month}
      title={data.inProgress ? home("monthTitle", { month: title }) : title}
      versus={
        data.inProgress
          ? home("periodDays", {
              from: dayNumber(data.reference.from),
              to: dayNumber(data.reference.to),
              month: reference,
            })
          : home("periodMonth", { month: reference })
      }
      comparison={data.comparison.income}
      referenceHref={records(data.reference)}
      evidenceOf={evidence}
      cardsHref={`/app/cards?month=${data.month}`}
    />
  );
  const spentBlock = (
    <SpentBlock
      categories={view.categories}
      payees={view.payees}
      categoryHref={(categoryId) =>
        records({
          ...data.period,
          kind: "expense",
          status: "posted",
          categoryId: categoryId ?? uncategorizedCategory,
        })
      }
    />
  );
  const historyBlock = (
    <HistoryBlock
      points={monthly.map((point) => {
        const from = `${point.month}-01`;
        const last = `${point.month}-${String(daysInMonth(point.month)).padStart(2, "0")}`;
        return {
          month: point.month,
          href: records({
            from,
            to: last < data.period.to ? last : data.period.to,
          }),
          income: point.income,
          expense: point.expense,
        };
      })}
    />
  );
  return (
    <>
      <PageHeader
        title={a("overview")}
        after={
          <MonthSwitcher
            heading
            month={data.month}
            basePath="/app"
            searchParams={input}
            max={data.today.slice(0, 7)}
          />
        }
        actions={
          <>
            {list.length > 1 && (
              <MultiSelect
                key={accountIds.join()}
                chip
                align="end"
                label={t("accountsFilter")}
                defaultValue={accountIds}
                onCommit={(ids) => {
                  const next = new URLSearchParams();
                  if (requested) next.set("month", requested);
                  for (const id of ids) next.append("accountIds", id);
                  router.push(`/app?${next}`, { scroll: false });
                }}
                options={list.map((account) => ({
                  value: account.id,
                  label: account.nickname,
                }))}
                placeholder={t("allAccounts")}
                allLabel={t("allAccounts")}
                unit={t("accountsUnit")}
              />
            )}
            {newEntry}
          </>
        }
      />
      <div className="grid gap-3 sm:gap-4">
        <SwitchMotion value={data.month} />
        {view.free ? (
          <FreeHero
            free={view.free}
            trail={view.trail}
            from={data.period.from}
            income={view.income}
          />
        ) : (
          <Anchor bodyClassName="grid gap-x-7 gap-y-3.5 lg:grid-cols-[19rem_minmax(0,1fr)] lg:items-center">
            {view.closing ? (
              <>
                <AnchorFigure
                  label={home("closingLabel", { date: day(view.closing.date) })}
                  value={<MoneyValue value={view.closing.value} tone="auto" />}
                />
                <TrailChart
                  zero
                  height={214}
                  phoneHeight={176}
                  label={home("closingTrail")}
                  points={trailMarks(view.trail, {
                    income: view.income && {
                      date: view.income.date,
                      label:
                        view.income.name.length <= 18
                          ? view.income.name
                          : home("income"),
                    },
                    detail: (step) => detail(step),
                  })}
                  axis={axis(data.period.from, data.period.to)}
                />
              </>
            ) : (
              <AnchorFigure
                className="lg:col-span-2"
                label={planning("freeLabel")}
                value={<MoneyValue value={null} />}
              >
                <p className="mt-1 text-[15px] leading-6 text-muted-foreground">
                  {planning("freeMissing")}
                </p>
                <Button asChild variant="soft" className="mt-3">
                  <Link href="/app/accounts">{home("freeMissingAction")}</Link>
                </Button>
              </AnchorFigure>
            )}
          </Anchor>
        )}
        {accountIds.length > 0 && (
          <p className="px-1 text-[15px] leading-6 text-muted-foreground">
            {home.rich("selectedAccounts", {
              amount: () => (
                <MoneyValue
                  value={balance.total}
                  tone="auto"
                  className="font-semibold text-foreground"
                />
              ),
            })}
          </p>
        )}
        <ReviewStrip review={view.review} />
        {data.unconverted > 0 && (
          <Notice tone="warning">
            {t("unconverted", { count: data.unconverted })}
          </Notice>
        )}
        {phone ? (
          // Every part is its own card, in the order it is needed, and says only the essential.
          <>
            <HomeCard tight>{nextBlock}</HomeCard>
            <HomeCard>{spentBlock}</HomeCard>
            <HomeCard tight>{budgetBlock}</HomeCard>
            <GoalsAndWorth
              goals={view.goals}
              position={data.position}
              series={data.netWorth}
              known={known}
            />
            <HomeCard tight>{monthBlock}</HomeCard>
            <HomeCard tight>{historyBlock}</HomeCard>
          </>
        ) : (
          <>
            {/* Two cards of two parts each where there is room. */}
            <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
              <HomePair>
                {nextBlock}
                {budgetBlock}
              </HomePair>
              <HomePair>
                {monthBlock}
                {spentBlock}
              </HomePair>
            </div>
            <div className="grid gap-3 sm:gap-4 lg:grid-cols-3">
              <HomeCard>
                <GoalsBlock goals={data.goals} />
              </HomeCard>
              <HomeCard>
                <WorthBlock
                  position={data.position}
                  series={data.netWorth}
                  known={known}
                />
              </HomeCard>
              <HomeCard>{historyBlock}</HomeCard>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function HomeCard({
  tight = false,
  children,
}: {
  tight?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border border-outline bg-card px-4 sm:px-6 sm:py-5.5",
        tight ? "py-3.5" : "py-4.5",
      )}
    >
      {children}
    </div>
  );
}

/** Two parts of one subject in one card, with a rule between them. */
function HomePair({ children }: { children: [ReactNode, ReactNode] }) {
  return (
    <div className="flex min-w-0 flex-col gap-7 rounded-xl border border-outline bg-card px-6 py-5.5">
      <div className="min-w-0">{children[0]}</div>
      <div className="min-w-0 border-t border-divider pt-7">{children[1]}</div>
    </div>
  );
}
