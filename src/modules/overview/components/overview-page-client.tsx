"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { AccountsIcon } from "@/components/icons";
import { useOverviewPage } from "@/lib/entity-selectors";
import { Card } from "@/components/ui/card";
import { FormDialog } from "@/components/ui/form-dialog";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { MultiSelect } from "@/components/ui/multi-select";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { daysInMonth } from "@/modules/cards/domain/card";
import { FreeFigure } from "@/modules/planning/components/free-figure";
import { PositionFigure } from "@/modules/investments/components/position-figure";
import { Anchor } from "@/components/financial/anchor";
import { SwitchMotion } from "@/components/ui/switch-motion";
import {
  AgendaBlock,
  BudgetBlock,
  CategoriesBlock,
  GoalsBlock,
  InvoicesBlock,
  MerchantsBlock,
  MonthBlock,
  ReviewBlock,
} from "@/modules/overview/components/overview-blocks";
import {
  MonthlyChart,
  NetWorthChart,
} from "@/modules/overview/components/overview-charts";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { cn } from "@/lib/utils";
import { shareOfLargest } from "@/modules/transactions/domain/shares";

const asList = (value: string | string[] | undefined) =>
  value === undefined ? [] : typeof value === "string" ? [value] : value;

export function OverviewPageClient({
  input,
  skeleton,
}: {
  input: Record<string, string | string[] | undefined>;
  skeleton: ReactNode;
}) {
  const a = useTranslations("Areas");
  const t = useTranslations("OverviewExtras");
  const flow = useTranslations("LedgerFlow");
  const format = useFormatter();
  const router = useRouter();
  const [detail, setDetail] = useState<
    "monthly" | "netWorth" | "categories" | "merchants"
  >("monthly");
  // Wide screens show the four details together; narrow ones, the chosen one.
  const shownIn = (name: typeof detail) =>
    name === detail ? undefined : "max-lg:hidden";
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
  const { accounts: list, labels, data, monthly, balance } = query.data;
  const header = (
    <PageHeader
      title={a("overview")}
      actions={
        list.length > 0 && (
          <FormDialog title={a("newEntry")} triggerLabel={a("newEntry")}>
            <EntryForm
              accounts={list}
              labels={labels}
              returnQuery=""
              initialAccountId={
                accountIds.length === 1 ? accountIds[0] : undefined
              }
            />
          </FormDialog>
        )
      }
    />
  );
  if (list.length === 0)
    return (
      <>
        {header}
        <Card className="max-w-2xl p-5 sm:p-8">
          <h2 className="text-xl leading-7 font-semibold">{a("emptyTitle")}</h2>
          <p className="mt-1 max-w-[60ch] text-sm leading-6 text-muted-foreground">
            {a("emptyNote")}
          </p>
          <ol className="mt-5 space-y-3">
            {(["one", "two", "three"] as const).map((step, index) => (
              <li key={step} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-subtle text-[13px] font-semibold tabular-nums"
                >
                  {index + 1}
                </span>
                <span className="text-sm leading-6">
                  {t(`firstStep_${step}`)}
                </span>
              </li>
            ))}
          </ol>
          <div className="mt-6">
            <FormDialog
              title={a("newAccount")}
              triggerLabel={a("firstAccount")}
            >
              <AccountForm basePath="/app" apiPath="/api" />
            </FormDialog>
          </div>
        </Card>
      </>
    );
  if (!data || !balance)
    return (
      <>
        {header}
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
  const expenses = { ...data.period, kind: "expense", status: "posted" };

  const monthOnly = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "long",
      timeZone: "UTC",
    });
  const currentMonth = data.today.slice(0, 7);
  const points = monthly.map((point) => {
    const from = `${point.month}-01`;
    const last = `${point.month}-${String(daysInMonth(point.month)).padStart(2, "0")}`;
    const to = last < data.period.to ? last : data.period.to;
    const href = (kind: string) =>
      records({ from, to, kind, status: "posted" });
    return {
      month: point.month,
      href: records({ from, to }),
      income: point.income,
      expense: point.expense,
      incomeHref: point.hasIncome ? href("income") : null,
      expenseHref: point.hasExpense ? href("expense") : null,
    };
  });
  const ratioOf = shareOfLargest(data.categories);
  return (
    <>
      {header}
      <Anchor
        moment={data.month}
        period={
          <MonthSwitcher
            month={data.month}
            basePath="/app"
            searchParams={input}
            max={currentMonth}
          />
        }
        filter={
          list.length > 1 && (
            <MultiSelect
              key={accountIds.join()}
              align="end"
              label={t("accountsFilter")}
              defaultValue={accountIds}
              compact={{
                icon: <AccountsIcon aria-hidden="true" />,
                short: t("accountsShort"),
              }}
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
          )
        }
        bodyClassName={cn(
          "grid gap-5",
          data.position &&
            data.free &&
            "lg:grid-cols-2 lg:gap-0 lg:divide-x lg:divide-divider",
        )}
      >
        {(data.position || data.free) && (
          <>
            {data.position && (
              <div className={data.free ? "lg:pe-6" : undefined}>
                <PositionFigure
                  position={data.position}
                  known={balance.knownCount > 0 || accountIds.length > 0}
                  differs={
                    !accountIds.length &&
                    balance.total !== null &&
                    balance.total !== data.position.cash
                  }
                  selected={accountIds.length ? balance.total : null}
                />
              </div>
            )}
            {data.free && (
              <FreeFigure
                free={data.free}
                className={
                  data.position
                    ? "border-t border-divider pt-4 lg:border-t-0 lg:ps-6 lg:pt-0"
                    : undefined
                }
              />
            )}
          </>
        )}
      </Anchor>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <MonthBlock
          data={{ ...data, hasCards: data.invoices.hasCards }}
          title={t("monthTitle", { month: monthOnly(data.month) })}
          monthOf={(date) => monthOnly(date.slice(0, 7))}
          evidenceOf={evidence}
          referenceHref={records(data.reference)}
        />
        <InvoicesBlock invoices={data.invoices} today={data.today} />
      </div>
      {data.unconverted > 0 && (
        <Notice tone="warning" className="mt-3">
          {t("unconverted", { count: data.unconverted })}
        </Notice>
      )}
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <AgendaBlock agenda={data.agenda} />
        <ReviewBlock
          review={data.review}
          beforeReference={balance.beforeReference}
        />
        <BudgetBlock
          budget={data.budget}
          byCategory={data.categoryBudgets}
          month={data.month}
        />
        <GoalsBlock goals={data.goals} />
      </div>
      <SegmentedControl
        name="overview-detail"
        aria-label={t("details")}
        className="mt-3 w-full flex-nowrap lg:hidden [&>label]:grow max-sm:[&>label]:px-1"
        value={detail}
        onValueChange={setDetail}
        options={[
          { value: "monthly", label: t("detailMonthly") },
          { value: "netWorth", label: t("netWorth") },
          { value: "categories", label: t("detailCategories") },
          { value: "merchants", label: t("detailMerchants") },
        ]}
      />
      <div className="mt-2 grid gap-3 lg:mt-3 lg:grid-cols-2">
        <SwitchMotion
          value={detail}
          order={["monthly", "netWorth", "categories", "merchants"]}
        />
        <Panel
          className={shownIn("monthly")}
          title={t("monthlyTitle")}
          actions={
            <ul className="flex gap-3 text-xs text-muted-foreground">
              <li className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-sm bg-[var(--chart-income)]"
                />
                {flow("income")}
              </li>
              <li className="flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-sm bg-[var(--chart-expense)]"
                />
                {flow("expenseTotal")}
              </li>
            </ul>
          }
        >
          <MonthlyChart points={points} />
        </Panel>
        <Panel
          className={shownIn("netWorth")}
          title={t("netWorthTitle")}
          actions={
            <Link
              href="/app/investments/net-worth"
              aria-label={t("netWorthOpen")}
              className="inline-flex min-h-11 items-center gap-1 text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
            >
              {t("open")}
              <ArrowRight aria-hidden="true" className="size-3" />
            </Link>
          }
        >
          <NetWorthChart
            points={data.netWorth.map((point) => ({
              date: point.date,
              total: point.total,
              limited: point.limited,
            }))}
          />
        </Panel>
        <CategoriesBlock
          className={shownIn("categories")}
          categories={data.categories}
          allHref={records(expenses)}
          hrefOf={(categoryId) =>
            records({
              ...expenses,
              categoryId: categoryId ?? uncategorizedCategory,
            })
          }
          ratioOf={ratioOf}
        />
        <MerchantsBlock
          className={shownIn("merchants")}
          merchants={data.merchants}
          allHref={records(expenses)}
          hrefOf={(name) => records({ ...expenses, q: name })}
        />
      </div>
    </>
  );
}
