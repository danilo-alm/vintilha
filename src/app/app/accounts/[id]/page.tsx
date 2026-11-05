import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { ListFilter, ArrowLeftRight } from "lucide-react";
import { privateAccount, privatePage } from "@/entrypoints/application";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { ArchiveButton } from "@/modules/accounts/components/archive-button";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { BalanceReferenceForm } from "@/modules/balances/components/balance-reference-form";
import { StatementComparison } from "@/modules/balances/components/statement-comparison";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/panel";
import { EmptyState } from "@/components/ui/empty-state";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { EntryList } from "@/modules/transactions/components/entry-list";
import {
  normalizeAccountView,
  accountViewFilter,
  accountHistoryQuery,
} from "@/modules/transactions/presentation/account-history";
import { Stat, StatGrid } from "@/components/ui/stat";
import { todayInBrazil } from "@/lib/brazil-date";

export default async function AccountPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ view?: string }>;
}) {
  const { id } = await params;
  const account = await privateAccount(id),
    t = await getTranslations("PersistentAccounts"),
    b = await getTranslations("Balances"),
    format = await getFormatter(),
    extras = await getTranslations("AccountsExtras"),
    { balances, ledger, accounts, reconciliations, cookie } =
      await privatePage(),
    summary = await balances.summary(cookie, id),
    today = todayInBrazil();
  const view = normalizeAccountView((await searchParams).view);
  const filter = accountViewFilter(view);
  const result = await ledger.query(cookie, { accountId: id, ...filter });
  const allAccounts = await accounts.list(cookie);
  const labels = await ledger.labels(cookie);
  const l = await getTranslations("LedgerFlow");
  const historyQuery = accountHistoryQuery(id, view);
  const allQuery = new URLSearchParams({ accountId: id, ...filter }).toString();
  const newEntry = !account.archived ? (
    <FormDialog title={l("new")} triggerLabel={l("new")} size="lg">
      <EntryForm
        accounts={allAccounts.filter((item) => !item.archived)}
        labels={labels}
        initialAccountId={id}
        returnQuery={historyQuery}
      />
    </FormDialog>
  ) : undefined;
  const institution = findInstitution(account.institutionId);
  const foreign = account.currency !== presentationCurrency;
  const openReconciliation = (await reconciliations.list(cookie, id)).find(
    (item) => item.status === "open",
  );
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  return (
    <>
      <PageHeader
        back={{
          href: `/app/accounts${account.archived ? "?archived=true" : ""}`,
          label: t("back"),
        }}
        title={account.nickname}
        meta={
          <>
            <span className="flex min-w-0 items-start gap-1.5">
              <InstitutionMark
                size="xs"
                accent={institution?.accent}
                secondaryAccent={institution?.secondaryAccent}
                logo={institution?.logo}
              />
              <span className="min-w-0 text-[13px] text-muted-foreground">
                {institution?.name ?? t("noInstitution")} · {t(account.type)} ·{" "}
                {account.currency}
                {account.maskedIdentifier &&
                  ` · ${extras("identifierShort", { value: account.maskedIdentifier })}`}
              </span>
            </span>
            {account.archived && (
              <Badge tone="neutral">{t("archivedOne")}</Badge>
            )}
          </>
        }
        actions={
          <>
            {newEntry}
            <FormDialog
              title={t("edit")}
              triggerLabel={t("edit")}
              triggerIcon="pencil"
              triggerVariant="outline"
              triggerSize="sm"
            >
              <AccountForm account={account} basePath="/app" apiPath="/api" />
            </FormDialog>
          </>
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3 xl:sticky xl:top-16">
          <Card className="p-4" aria-labelledby="balance-heading" role="group">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2
                  id="balance-heading"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {b("title")}
                </h2>
                <p
                  className={
                    summary.balance !== null
                      ? "mt-1 text-3xl leading-9 font-semibold tracking-tight [overflow-wrap:anywhere]"
                      : "mt-1 text-2xl leading-8 font-medium text-muted-foreground [overflow-wrap:anywhere]"
                  }
                >
                  <MoneyValue
                    className="whitespace-normal!"
                    value={summary.balance}
                    currency={account.currency}
                    tone="auto"
                  />
                </p>
                {foreign && summary.presentation && (
                  <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                    {extras("presentationLabel")}:{" "}
                    <MoneyValue
                      className="whitespace-normal!"
                      value={summary.presentation}
                    />
                  </p>
                )}
                {summary.balance && summary.reference && (
                  <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                    {b("referenceOn", { date: day(summary.reference.date) })}:{" "}
                    <MoneyValue
                      className="whitespace-normal!"
                      value={summary.reference.amount}
                      currency={account.currency}
                    />
                  </p>
                )}
                {!summary.balance && (
                  <Notice className="mt-2" title={b("setReference")}>
                    {b("unavailableNote")}
                  </Notice>
                )}
              </div>
              <FormDialog
                title={b(summary.reference ? "formRevise" : "formNew")}
                triggerLabel={b(summary.reference ? "formRevise" : "formNew")}
                triggerVariant="soft"
                triggerSize="sm"
                triggerIcon={summary.reference ? "pencil" : "plus"}
              >
                <BalanceReferenceForm
                  accountId={id}
                  reference={
                    summary.reference
                      ? {
                          version: summary.reference.version,
                          date: summary.reference.date,
                          amount: summary.reference.amount,
                          note: summary.reference.note,
                        }
                      : null
                  }
                  today={today}
                  currency={account.currency}
                />
              </FormDialog>
            </div>
            <StatGrid className="mt-4 grid-cols-2 border-t border-divider pt-3 md:grid-cols-3 xl:grid-cols-1">
              <Stat label={b("counted")}>{summary.movementsCounted}</Stat>
              <Stat label={b("pending")}>
                {summary.pendingCount} ·{" "}
                <MoneyValue
                  className="whitespace-normal!"
                  value={summary.pendingAmount}
                  currency={account.currency}
                />
              </Stat>
              {summary.latestMovement && (
                <Stat label={b("latest")}>{day(summary.latestMovement)}</Stat>
              )}
            </StatGrid>
            {foreign && summary.balance && !summary.presentation && (
              <Notice
                tone="warning"
                role="note"
                title={extras("noRateTitle")}
                className="mt-3"
              >
                {extras("noRateDetail")}{" "}
                <Link
                  href={`/app/accounts/rates?currency=${account.currency}`}
                  className="font-medium text-primary underline-offset-2 hover:underline"
                >
                  {extras("setRate")}
                </Link>
              </Notice>
            )}
            {summary.reference && summary.movementsBeforeReference > 0 && (
              <Notice tone="warning" title={b("reviewTitle")} className="mt-3">
                {b("reviewNote", { count: summary.movementsBeforeReference })}{" "}
                {b("beforeNote")}
              </Notice>
            )}
          </Card>
          <StatementComparison
            accountId={id}
            summary={summary}
            openReconciliationId={openReconciliation?.id}
          />
        </div>
        <div className="min-w-0">
          <Section
            className="mt-2 xl:mt-0"
            title={t("movementHistory")}
            actions={
              <Button asChild variant="outline" size="sm">
                <Link href={`/app/transactions?${allQuery}`}>
                  <ListFilter aria-hidden="true" />
                  {t("viewAllMovements")}
                </Link>
              </Button>
            }
          >
            <SegmentedNav
              className="mb-3"
              label={t("movementFilter")}
              scroll={false}
              items={(
                ["all", "income", "expense", "transfer", "pending"] as const
              ).map((item) => ({
                href: `/app/accounts/${id}?view=${item}`,
                label: t(`view_${item}`),
                current: view === item,
              }))}
            />
            {result.entries.length ? (
              <>
                <p className="mb-2 text-xs text-muted-foreground">
                  {t("movementCount", {
                    shown: Math.min(20, result.entries.length),
                    total: result.entries.length,
                  })}
                </p>
                <EntryList
                  result={{ ...result, entries: result.entries.slice(0, 20) }}
                  accounts={allAccounts}
                  labels={labels}
                  contextAccountId={id}
                  returnQuery={historyQuery}
                />
              </>
            ) : (
              <EmptyState
                icon={ArrowLeftRight}
                title={t(
                  view === "all" ? "movementsEmpty" : "filteredMovementsEmpty",
                )}
                description={t(
                  view === "all"
                    ? account.archived
                      ? "archivedMovementsEmptyNote"
                      : "movementsEmptyNote"
                    : "filteredMovementsEmptyNote",
                )}
                action={
                  view === "all" ? (
                    newEntry
                  ) : (
                    <Button asChild variant="soft">
                      <Link
                        href={`/app/accounts/${id}?view=all`}
                        scroll={false}
                      >
                        {t("view_all")}
                      </Link>
                    </Button>
                  )
                }
              />
            )}
          </Section>
        </div>
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-divider pt-3">
        <p className="max-w-3xl min-w-0 flex-1 basis-64 text-xs leading-4 text-muted-foreground">
          {t("archiveNote")}
        </p>
        <ArchiveButton account={account} basePath="/app" apiPath="/api" />
      </div>
    </>
  );
}
