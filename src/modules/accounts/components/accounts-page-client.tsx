"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  ArrowUpDown,
  Landmark,
  PlugZap,
  Scale,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { MetricCard } from "@/components/financial/metric-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { AccountCard } from "@/modules/accounts/components/account-card";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { AccountOrder } from "@/modules/accounts/components/account-order";
import { AccountsPageSkeleton } from "@/modules/accounts/components/accounts-page-skeleton";
import { useAccountsQuery, useBalancesQuery } from "@/lib/private-query";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Money } from "@/modules/transactions/domain/ledger";

export function AccountsPageClient() {
  const searchParams = useSearchParams();
  const accountsQuery = useAccountsQuery();
  const balancesQuery = useBalancesQuery();
  const t = useTranslations("PersistentAccounts");
  const b = useTranslations("Balances");
  const extras = useTranslations("AccountsExtras");
  const archived = searchParams.get("archived") === "true";
  const accounts = accountsQuery.data;
  const summaries = balancesQuery.data;

  if (accountsQuery.isError || balancesQuery.isError) {
    const retry = () => {
      void Promise.all([accountsQuery.refetch(), balancesQuery.refetch()]);
    };
    return (
      <div className="space-y-3">
        <PageHeader title={t("title")} description={t("scope")} />
        <Notice tone="danger" role="alert">
          {t("retryNote")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={retry}
          >
            {t("retry")}
          </button>
        </Notice>
      </div>
    );
  }
  if (!accounts || !summaries) return <AccountsPageSkeleton />;

  const filtered = accounts.filter((account) => account.archived === archived);
  const list = [...filtered].sort(
    filtered.some((account) => account.sortOrder > 0)
      ? (a, b) => Number(a.sortOrder === 0) - Number(b.sortOrder === 0)
      : (a, b) => Number(b.favorite) - Number(a.favorite),
  );
  const ordering =
    searchParams.get("order") === "true" && !archived && list.length > 1;
  const summaryOf = (id: string) =>
    summaries.find((item) => item.accountId === id);
  const shown = list.map((account) => summaryOf(account.id));
  const known = shown.filter((item) => item?.presentation);
  const total = known
    .reduce((sum, item) => sum.plus(item!.presentation!), new Money(0))
    .toFixed(2);
  const missing = shown.filter((item) => !item?.balance).length;
  const withoutRate = shown.filter(
    (item) => item?.balance && !item.presentation,
  );
  const missingCurrencies = [
    ...new Set(withoutRate.map((item) => item!.currency)),
  ];
  const hasConverted = known.some(
    (item) => item!.currency !== presentationCurrency,
  );
  const newAccount = (
    <FormDialog title={t("new")} triggerLabel={t("new")}>
      <AccountForm basePath="/app" apiPath="/api" />
    </FormDialog>
  );

  if (ordering)
    return (
      <>
        <PageHeader
          title={extras("orderTitle")}
          back={{ href: "/app/accounts", label: t("back") }}
        />
        <AccountOrder accounts={list} />
      </>
    );

  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("scope")}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <Link href="/app/connections">
                <PlugZap aria-hidden="true" />
                {extras("connectBank")}
              </Link>
            </Button>
            {!archived && list.length > 1 && (
              <Button asChild variant="outline" size="sm">
                <Link href="/app/accounts?order=true">
                  <ArrowUpDown aria-hidden="true" />
                  {extras("order")}
                </Link>
              </Button>
            )}
            {(list.length > 0 || archived) && newAccount}
          </>
        }
      />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <SegmentedNav
          label={t("statusFilter")}
          items={[
            { href: "/app/accounts", label: t("active"), current: !archived },
            {
              href: "/app/accounts?archived=true",
              label: t("archived"),
              current: archived,
            },
          ]}
        />
        <div className="flex flex-wrap items-center gap-x-4 text-[13px] font-medium">
          <Link
            href="/app/reconciliation"
            className="inline-flex min-h-11 items-center text-muted-foreground hover:text-primary hover:underline pointer-fine:min-h-7"
          >
            {extras("reconciliationLink")}
          </Link>
          <Link
            href="/app/accounts/rates"
            className="inline-flex min-h-11 items-center text-muted-foreground hover:text-primary hover:underline pointer-fine:min-h-7"
          >
            {extras("exchangeLink")}
          </Link>
        </div>
      </div>
      {list.length === 0 ? (
        archived ? (
          <EmptyState
            icon={Archive}
            tone="neutral"
            title={t("emptyArchived")}
            description={t("emptyArchivedNote")}
          />
        ) : (
          <EmptyState
            icon={Landmark}
            title={t("empty")}
            description={t("emptyNote")}
            action={newAccount}
          />
        )
      ) : (
        <>
          {!archived && (
            <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3">
              <MetricCard
                primary={known.length > 0}
                className="col-span-2 md:col-span-1"
                label={b("totalTitle")}
                value={<MoneyValue value={known.length > 0 ? total : null} />}
                description={hasConverted ? extras("convertedNote") : undefined}
                icon={Scale}
              />
              <MetricCard
                label={t("countLabel")}
                value={list.length}
                icon={Wallet}
                tone="primary"
              />
              <MetricCard
                label={b("withoutReference")}
                value={missing}
                icon={TriangleAlert}
                tone={missing > 0 ? "warning" : "neutral"}
              />
            </div>
          )}
          {!archived && withoutRate.length > 0 && (
            <Notice
              tone="warning"
              role="note"
              title={extras("noRateTitle")}
              className="mb-3"
            >
              {extras("noRateNote", { count: withoutRate.length })}{" "}
              <Link
                href={`/app/accounts/rates${missingCurrencies.length === 1 ? `?currency=${missingCurrencies[0]}` : ""}`}
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                {extras("setRate")}
              </Link>
            </Notice>
          )}
          <ul className="grid gap-3 md:grid-cols-2">
            {list.map((account) => (
              <AccountCard
                key={account.id}
                account={account}
                summary={summaryOf(account.id)}
              />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
