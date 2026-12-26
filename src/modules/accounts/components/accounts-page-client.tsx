"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  ArrowUpDown,
  ChevronRight,
  MoreHorizontal,
} from "lucide-react";
import {
  AccountsIcon,
  ConnectionsIcon,
  ReconciliationIcon,
} from "@/components/icons";
import { useTranslations } from "next-intl";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { InstitutionMark } from "@/components/financial/institution-identity";
import {
  ShareBar,
  ShareMark,
  stepFill,
} from "@/components/financial/share-bar";
import { Button } from "@/components/ui/button";
import { Dropdown, MenuLink, MenuSeparator } from "@/components/ui/dropdown";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { LoadFailure } from "@/components/ui/load-failure";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { AccountRow } from "@/modules/accounts/components/account-row";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { AccountOrder } from "@/modules/accounts/components/account-order";
import { AccountsPageSkeleton } from "@/modules/accounts/components/accounts-page-skeleton";
import {
  useAccounts,
  useBalances,
  useGoalAllocations,
} from "@/lib/entity-selectors";
import { cn } from "@/lib/utils";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { accountsPage } from "@/modules/accounts/read-models/accounts-page";
import { useServiceOffered } from "@/lib/service-availability";

export function AccountsPageClient() {
  const searchParams = useSearchParams();
  const accountsQuery = useAccounts();
  const balancesQuery = useBalances();
  const t = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const canConnect = useServiceOffered("open-finance");
  const kept = useGoalAllocations();
  const archived = searchParams.get("archived") === "true";
  const accounts = accountsQuery.data;
  const summaries = balancesQuery.data;

  if (accountsQuery.error || balancesQuery.error)
    return (
      <>
        <PageHeader title={t("title")} />
        <LoadFailure
          title={t("loadError")}
          onRetry={() => {
            accountsQuery.retry();
            balancesQuery.retry();
          }}
        />
      </>
    );
  if (!accounts || !summaries) return <AccountsPageSkeleton />;

  const {
    list,
    groups,
    unmatched,
    summaryOf,
    total,
    missing,
    withoutRate,
    missingCurrencies,
    hasConverted,
  } = accountsPage(accounts, summaries, { archived, kept });
  // Every color of the bar is named beside it, with its value.
  const drawn = groups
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
              <Button asChild variant="soft" className="max-sm:hidden">
                <Link href="/app/accounts/rates">{extras("exchangeLink")}</Link>
              </Button>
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
              {list.length > 0 && newAccount}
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
        <div className="grid gap-3 sm:gap-4">
          {!archived && (
            <Anchor>
              <AnchorFigure
                label={extras("countToday", { count: list.length })}
                value={<MoneyValue value={total} tone="auto" />}
                aside={missing > 0 && t("missingBalance", { count: missing })}
                help={hasConverted ? extras("convertedNote") : undefined}
              >
                {groups.length > 1 && drawn.length > 0 && (
                  <>
                    <ShareBar className="mt-4" size="xl" parts={drawn} />
                    <dl className="mt-4 flex flex-col gap-x-7 gap-y-2 sm:flex-row sm:flex-wrap">
                      {groups.map(({ key, amount }) => {
                        const part = drawn.find((item) => item.key === key);
                        return (
                          <div
                            key={key}
                            className="flex items-center gap-2 text-[15px] leading-5 sm:text-sm"
                          >
                            <dt className="flex flex-1 items-center gap-2 sm:text-muted-foreground">
                              {part && <ShareMark fill={part.fill} />}
                              {extras(`group_${key}`)}
                            </dt>
                            <dd className="font-semibold">
                              <MoneyValue value={amount} tone="auto" />
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </>
                )}
              </AnchorFigure>
            </Anchor>
          )}
          {!archived &&
            unmatched.map((item) => {
              const bank = findInstitution(item.account.institutionId);
              return (
                <Link
                  key={item.account.id}
                  href={`/app/accounts/${item.account.id}`}
                  className="flex items-center gap-3 rounded-xl bg-warning-soft px-4 py-3 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-5"
                >
                  <InstitutionMark
                    size="sm"
                    accent={bank?.accent}
                    secondaryAccent={bank?.secondaryAccent}
                    logo={bank?.logo}
                    icon={accountIcon(item.account)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] leading-5 font-semibold [overflow-wrap:anywhere]">
                      {extras("unmatched", { name: item.account.nickname })}
                    </span>
                    <span className="block text-sm leading-5">
                      {extras.rich(`unmatched_${item.result}`, {
                        bank: () => (
                          <MoneyValue
                            value={item.bank}
                            currency={item.currency}
                          />
                        ),
                        difference: () => (
                          <MoneyValue
                            value={item.difference}
                            currency={item.currency}
                          />
                        ),
                      })}
                    </span>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-[18px] shrink-0 text-warning"
                  />
                </Link>
              );
            })}
          {!archived && withoutRate > 0 && (
            <Notice tone="warning" role="note" title={extras("noRateTitle")}>
              {extras("noRateNote", { count: withoutRate })}{" "}
              <Link
                href={`/app/accounts/rates${missingCurrencies.length === 1 ? `?currency=${missingCurrencies[0]}` : ""}`}
                className="font-medium text-primary underline-offset-2 hover:underline"
              >
                {extras("setRate")}
              </Link>
            </Notice>
          )}
          <div
            className={cn(
              "grid gap-3 sm:gap-4",
              groups.length > 1 && "lg:grid-cols-2",
              groups.length > 2 && "xl:grid-cols-3",
            )}
          >
            {groups.map(({ key, accounts: own, amount, kept: inGoals }) => (
              <Panel
                key={key}
                title={extras(`group_${key}`)}
                note={
                  archived
                    ? undefined
                    : key === "saved" && inGoals
                      ? extras.rich("keptNote", {
                          amount: () => <MoneyValue value={inGoals} />,
                        })
                      : key === "saved"
                        ? undefined
                        : extras(`group_${key}Note`)
                }
                value={
                  amount !== null && <MoneyValue value={amount} tone="auto" />
                }
              >
                <ul className="-mt-1 -mb-2">
                  {own.map((account) => (
                    <AccountRow
                      key={account.id}
                      account={account}
                      summary={summaryOf(account.id)}
                    />
                  ))}
                </ul>
              </Panel>
            ))}
          </div>
          {!archived && (
            <Button asChild variant="text" className="w-fit sm:hidden">
              <Link href="/app/accounts/rates">
                {extras("ratesLink")}
                <ChevronRight aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
      )}
    </>
  );
}
