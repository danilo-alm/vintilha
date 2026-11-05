import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  ChartNoAxesCombined,
  LineChart,
  Rocket,
  Scale,
} from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { MetricCard } from "@/components/financial/metric-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { MultiSelect } from "@/components/ui/multi-select";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { isApplicationFailure } from "@/modules/access/application/access";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { addMonths, daysInMonth } from "@/modules/cards/domain/card";
import { Delta } from "@/modules/overview/components/delta";
import {
  AgendaBlock,
  BudgetBlock,
  CategoriesBlock,
  GoalsBlock,
  InsightsBlock,
  InvoicesBlock,
  MerchantsBlock,
  ReviewBlock,
} from "@/modules/overview/components/overview-blocks";
import {
  MonthlyChart,
  NetWorthChart,
} from "@/modules/overview/components/overview-charts";
import { uncategorizedCategory } from "@/modules/transactions/application/validation";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Money } from "@/modules/transactions/domain/ledger";

const asList = (value: string | string[] | undefined) =>
  value === undefined ? [] : typeof value === "string" ? [value] : value;

export default async function PrivateHome({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { accounts, ledger, balances, overview, cookie } = await privatePage();
  const input = await searchParams;
  const a = await getTranslations("Areas");
  const t = await getTranslations("OverviewExtras");
  const flow = await getTranslations("LedgerFlow");
  const b = await getTranslations("Balances");
  const format = await getFormatter();
  const list = (await accounts.list(cookie)).filter((item) => !item.archived);
  const labels = await ledger.labels(cookie);
  const accountIds = [
    ...new Set([...asList(input.accountIds), ...asList(input.accountId)]),
  ];
  const filter = accountIds.length ? { accountIds } : {};
  const requested = typeof input.month === "string" ? input.month : undefined;
  let data, history;
  try {
    data = await overview.month(cookie, {
      ...(requested ? { month: requested } : {}),
      ...filter,
    });
    // Trend needs more than the month on screen: the last six, up to the same day.
    history = await ledger.query(cookie, {
      from: `${addMonths(data.month, -5)}-01`,
      to: data.period.to,
      ...filter,
    });
  } catch (error) {
    if (
      !isApplicationFailure(error) ||
      !["invalid", "notFound"].includes(error.code)
    )
      throw error;
  }
  const header = (
    <PageHeader
      title={a("overview")}
      actions={
        list.length > 0 && (
          <FormDialog
            title={a("newEntry")}
            triggerLabel={a("newEntry")}
            size="lg"
          >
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
        <EmptyState
          icon={Rocket}
          title={a("emptyTitle")}
          description={a("emptyNote")}
          action={
            <FormDialog
              title={a("newAccount")}
              triggerLabel={a("firstAccount")}
            >
              <AccountForm basePath="/app" apiPath="/api" />
            </FormDialog>
          }
        />
      </>
    );
  if (!data || !history)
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

  // Totals always use the value converted for presentation, never an account's own currency.
  const summaries = (await balances.summaries(cookie)).filter(
    (item) =>
      list.some((account) => account.id === item.accountId) &&
      (!accountIds.length || accountIds.includes(item.accountId)),
  );
  const calculated = summaries.filter((item) => item.presentation !== null);
  const total = calculated
    .reduce((sum, item) => sum.plus(item.presentation!), new Money(0))
    .toFixed(2);
  const missing = summaries.length - calculated.length;
  const beforeReference = summaries.reduce(
    (sum, item) => sum + item.movementsBeforeReference,
    0,
  );

  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const monthName = (value: string) =>
    format.dateTime(new Date(`${value}-15T12:00:00Z`), {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  const currentMonth = data.today.slice(0, 7);
  const points = history.charts.monthly.map((point) => {
    const from = `${point.month}-01`;
    const last = `${point.month}-${String(daysInMonth(point.month)).padStart(2, "0")}`;
    const to = last < data.period.to ? last : data.period.to;
    const href = (kind: string) =>
      records({ from, to, kind, status: "posted" });
    return {
      month: point.month,
      income: point.income,
      expense: point.expense,
      incomeHref: point.incomeIds.length ? href("income") : null,
      expenseHref: point.expenseIds.length ? href("expense") : null,
    };
  });
  const largest = data.categories.reduce(
    (max, item) => (new Money(item.amount).gt(max) ? item.amount : max),
    "0",
  );
  const netWorth = data.netWorth.at(-1);
  return (
    <>
      {header}
      <div className="-mt-2 mb-3 flex flex-wrap items-center gap-2">
        <MonthSwitcher
          month={data.month}
          basePath="/app"
          searchParams={input}
          max={currentMonth}
        />
        {data.month !== currentMonth && (
          <Button asChild variant="ghost" size="sm">
            <Link
              href={`/app?${scoped({ month: currentMonth })}`}
              scroll={false}
            >
              {t("currentMonth")}
            </Link>
          </Button>
        )}
        {list.length > 1 && (
          <form
            method="get"
            aria-label={t("accountsFilter")}
            className="flex min-w-0 flex-1 basis-60 items-center gap-2 sm:max-w-sm"
          >
            <input type="hidden" name="month" value={data.month} />
            <MultiSelect
              key={accountIds.join()}
              className="flex-1"
              label={t("accountsFilter")}
              name="accountIds"
              defaultValue={accountIds}
              options={list.map((account) => ({
                value: account.id,
                label: account.nickname,
              }))}
              placeholder={t("allAccounts")}
              allLabel={t("allAccounts")}
              unit={t("accountsUnit")}
            />
            <Button type="submit" variant="outline">
              {flow("apply")}
            </Button>
          </form>
        )}
      </div>
      <p className="mb-2 text-xs leading-4 text-muted-foreground">
        {data.inProgress
          ? t("referenceProgress", {
              to: day(data.period.to),
              from: day(data.reference.from),
              until: day(data.reference.to),
            })
          : t("referenceClosed", {
              month: monthName(data.reference.from.slice(0, 7)),
            })}{" "}
        <Link
          href={records(data.reference)}
          className="inline-flex items-center gap-0.5 font-medium text-primary hover:underline"
        >
          {t("referenceOpen")}
          <ArrowRight aria-hidden="true" className="size-3" />
        </Link>
      </p>
      <section
        aria-label={flow("summary")}
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <MetricCard
          primary={calculated.length > 0}
          tone="neutral"
          className="col-span-2 lg:col-span-1"
          label={accountIds.length ? t("selectedBalance") : b("totalTitle")}
          value={<MoneyValue value={calculated.length > 0 ? total : null} />}
          detail={missing > 0 ? b("totalMissing", { missing }) : undefined}
          icon={Scale}
          href="/app/accounts"
          linkLabel={a("accounts")}
        />
        {(
          [
            ["income", ArrowDownLeft, "success", "good"],
            ["expense", ArrowUpRight, "rose", "bad"],
            ["result", ChartNoAxesCombined, "primary", "good"],
          ] as const
        ).map(([key, icon, tone, rising]) => (
          <MetricCard
            key={key}
            className={key === "result" ? "col-span-2 lg:col-span-1" : ""}
            label={flow(key)}
            value={
              <MoneyValue
                value={data.totals?.[key] ?? null}
                tone={key === "result" ? "auto" : undefined}
              />
            }
            detail={<Delta change={data.comparison[key]} rising={rising} />}
            icon={icon}
            tone={tone}
            href={evidence(key)}
            linkLabel={flow("evidenceShort")}
            linkAriaLabel={flow("evidenceOf", { label: flow(key) })}
          />
        ))}
      </section>
      {data.unconverted > 0 && (
        <Notice tone="warning" className="mt-3">
          {t("unconverted", { count: data.unconverted })}
        </Notice>
      )}
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <InvoicesBlock invoices={data.invoices} today={data.today} />
        <AgendaBlock agenda={data.agenda} />
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <ReviewBlock review={data.review} beforeReference={beforeReference} />
        <BudgetBlock budget={data.budget} month={data.month} />
        <GoalsBlock goals={data.goals} />
        <InsightsBlock />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Panel
          title={t("monthlyTitle")}
          icon={BarChart3}
          tone="teal"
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
                {flow("expense")}
              </li>
            </ul>
          }
        >
          <MonthlyChart points={points} />
        </Panel>
        <Panel
          title={t("netWorth")}
          icon={LineChart}
          tone="primary"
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
          <p className="mb-1 text-lg leading-6 font-semibold tracking-tight">
            <MoneyValue value={netWorth?.total ?? null} tone="auto" />
          </p>
          <NetWorthChart
            points={data.netWorth.map((point) => ({
              date: point.date,
              total: point.total,
              limited: point.limited,
            }))}
          />
        </Panel>
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <CategoriesBlock
          categories={data.categories}
          allHref={records(expenses)}
          hrefOf={(categoryId) =>
            records({
              ...expenses,
              categoryId: categoryId ?? uncategorizedCategory,
            })
          }
          ratioOf={(amount) =>
            new Money(largest).gt(0)
              ? new Money(amount).div(largest).times(100).toNumber()
              : 0
          }
        />
        <MerchantsBlock
          merchants={data.merchants}
          allHref={records(expenses)}
          hrefOf={(name) => records({ ...expenses, q: name })}
        />
      </div>
    </>
  );
}
