"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Archive, ArrowUpDown, Coins, MoreHorizontal } from "lucide-react";
import {
  AccountsIcon,
  ConnectionsIcon,
  ReconciliationIcon,
} from "@/components/icons";
import { useTranslations } from "next-intl";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { ShareBar, stepFill } from "@/components/financial/share-bar";
import { Button } from "@/components/ui/button";
import { Dropdown, MenuLink, MenuSeparator } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { AccountCard } from "@/modules/accounts/components/account-card";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { AccountOrder } from "@/modules/accounts/components/account-order";
import { AccountsPageSkeleton } from "@/modules/accounts/components/accounts-page-skeleton";
import { useAccounts, useBalances } from "@/lib/entity-selectors";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { accountsPage } from "@/modules/accounts/read-models/accounts-page";
import { useServiceOffered } from "@/lib/service-availability";

export function AccountsPageClient() {
  const searchParams = useSearchParams();
  const accountsQuery = useAccounts();
  const balancesQuery = useBalances();
  const t = useTranslations("PersistentAccounts");
  const b = useTranslations("Balances");
  const extras = useTranslations("AccountsExtras");
  const canConnect = useServiceOffered("open-finance");
  const archived = searchParams.get("archived") === "true";
  const accounts = accountsQuery.data;
  const summaries = balancesQuery.data;

  if (accountsQuery.error || balancesQuery.error) {
    const retry = () => {
      accountsQuery.retry();
      balancesQuery.retry();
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

  const {
    list,
    composition,
    summaryOf,
    total,
    parts,
    missing,
    withoutRate,
    missingCurrencies,
    hasConverted,
  } = accountsPage(accounts, summaries, { archived });
  // One account is the whole total: its share says nothing.
  const partOf = (id: string) => {
    const index = composition.findIndex((item) => item.id === id);
    return !archived && composition.length > 1 && index >= 0
      ? { share: composition[index]!.share, fill: stepFill(index) }
      : undefined;
  };
  // Every color of the bar is named beside it; the share of each account is on its own card.
  const drawn = parts
    .filter(({ share }) => share > 0)
    .map(({ key, share }, index) => ({ key, share, fill: stepFill(index) }));
  const ordering =
    searchParams.get("order") === "true" && !archived && list.length > 1;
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
      {archived ? (
        <PageHeader
          title={extras("archivedTitle")}
          back={{ href: "/app/accounts", label: t("back") }}
        />
      ) : (
        <PageHeader
          title={t("title")}
          description={t("scope")}
          actions={
            <>
              {canConnect && (
                <Button
                  asChild
                  variant="outline"
                  data-keep-label
                  className="max-sm:hidden"
                >
                  <Link href="/app/connections">
                    <ConnectionsIcon aria-hidden="true" />
                    {extras("connectBank")}
                  </Link>
                </Button>
              )}
              {list.length > 0 && newAccount}
              <Dropdown
                label={extras("moreActions")}
                trigger={
                  <MoreHorizontal aria-hidden="true" className="size-4" />
                }
              >
                {() => (
                  <>
                    {canConnect && (
                      <MenuLink
                        href="/app/connections"
                        icon={<ConnectionsIcon className="size-4" />}
                      >
                        {extras("connectBank")}
                      </MenuLink>
                    )}
                    <MenuLink
                      href="/app/reconciliation"
                      icon={<ReconciliationIcon className="size-4" />}
                    >
                      {extras("reconciliationLink")}
                    </MenuLink>
                    <MenuLink
                      href="/app/accounts/rates"
                      icon={<Coins className="size-4" />}
                    >
                      {extras("exchangeLink")}
                    </MenuLink>
                    <MenuSeparator />
                    {list.length > 1 && (
                      <MenuLink
                        href="/app/accounts?order=true"
                        icon={<ArrowUpDown className="size-4" />}
                      >
                        {extras("order")}
                      </MenuLink>
                    )}
                    <MenuLink
                      href="/app/accounts?archived=true"
                      icon={<Archive className="size-4" />}
                    >
                      {extras("archivedTitle")}
                    </MenuLink>
                  </>
                )}
              </Dropdown>
            </>
          }
        />
      )}
      {list.length === 0 ? (
        archived ? (
          <EmptyState
            icon={Archive}
            title={t("emptyArchived")}
            description={t("emptyArchivedNote")}
          />
        ) : (
          <EmptyState
            icon={AccountsIcon}
            title={t("empty")}
            description={t("emptyNote")}
            action={newAccount}
          />
        )
      ) : (
        <>
          {!archived && (
            <Anchor className="mb-3">
              <AnchorFigure
                label={b("totalTitle")}
                value={<MoneyValue value={total} tone="auto" />}
                aside={missing > 0 && t("missingBalance", { count: missing })}
                help={hasConverted ? extras("convertedNote") : undefined}
              >
                {parts.length > 0 && (
                  <div className="grid items-center gap-x-8 gap-y-2 lg:grid-cols-2">
                    <ShareBar
                      className="mt-3 lg:mt-0"
                      size="lg"
                      parts={drawn}
                    />
                    <Breakdown
                      items={parts.map(({ key, amount }) => ({
                        key,
                        label: b(`part_${key}`),
                        value: <MoneyValue value={amount} tone="auto" />,
                        fill: drawn.find((part) => part.key === key)?.fill,
                        href:
                          key === "cash"
                            ? undefined
                            : key === "investment"
                              ? "/app/investments"
                              : "/app/investments/net-worth",
                      }))}
                    />
                  </div>
                )}
              </AnchorFigure>
            </Anchor>
          )}
          {!archived && withoutRate > 0 && (
            <Notice
              tone="warning"
              role="note"
              title={extras("noRateTitle")}
              className="mb-3"
            >
              {extras("noRateNote", { count: withoutRate })}{" "}
              <Link
                href={`/app/accounts/rates${missingCurrencies.length === 1 ? `?currency=${missingCurrencies[0]}` : ""}`}
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                {extras("setRate")}
              </Link>
            </Notice>
          )}
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((account) => (
              <AccountCard
                key={account.id}
                account={account}
                summary={summaryOf(account.id)}
                part={partOf(account.id)}
              />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
