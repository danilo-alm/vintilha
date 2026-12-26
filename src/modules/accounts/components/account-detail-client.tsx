"use client";

import Link from "next/link";
import { TransactionsIcon } from "@/components/icons";
import { useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { useRecordDay } from "@/lib/use-day-month";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { AccountDetailSkeleton } from "./account-detail-skeleton";
import { Section } from "@/components/ui/panel";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { todayInBrazil } from "@/lib/brazil-date";
import { ArchiveButton } from "./archive-button";
import { AccountForm } from "./account-form";
import { useAccountDetail } from "./account-detail-query";
import { BalanceReferenceForm } from "@/modules/balances/components/balance-reference-form";
import { StatementComparison } from "@/modules/balances/components/statement-comparison";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import { findInstitution } from "@/modules/institutions/catalog";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { EntryList } from "@/modules/transactions/components/entry-list";
import {
  accountHistoryQuery,
  accountViewFilter,
  type AccountView as HistoryView,
} from "@/modules/transactions/presentation/account-history";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";

const views = ["all", "income", "expense", "transfer", "pending"] as const;

export function AccountDetailClient({
  id,
  view,
}: {
  id: string;
  view: HistoryView;
}) {
  const query = useAccountDetail(id, view);
  const t = useTranslations("PersistentAccounts");
  const b = useTranslations("Balances");
  const extras = useTranslations("AccountsExtras");
  const ledgerT = useTranslations("LedgerFlow");
  const recordDay = useRecordDay();
  const missing = query.data?.missing === true;
  if (query.error || missing) {
    return (
      <div className="space-y-3">
        <PageHeader
          back={{ href: "/app/accounts", label: t("back") }}
          title={t(missing ? "notFound" : "title")}
        />
        <Notice tone={missing ? "warning" : "danger"} role="alert">
          {missing ? t("notFoundNote") : t("retryNote")}{" "}
          {!missing && (
            <>
              <br />
              <button
                type="button"
                className="font-medium underline underline-offset-2"
                onClick={query.retry}
              >
                {t("retry")}
              </button>
            </>
          )}
        </Notice>
      </div>
    );
  }
  if (!query.data || query.data.missing) return <AccountDetailSkeleton />;

  const {
    account,
    summary,
    result,
    entryCount,
    accounts,
    labels,
    openReconciliationId,
    hasMovements,
    today,
  } = query.data.page;
  const filter = accountViewFilter(view);
  const historyQuery = accountHistoryQuery(id, view);
  const allQuery = new URLSearchParams({ accountId: id, ...filter }).toString();
  const activeAccounts = accounts.filter((item) => !item.archived);
  const { reference, positions } = summary;
  // Each state of the account has one primary action, in the header, and no action appears twice.
  // Without a balance that is informing it; the first movement is then offered by the empty history.
  const newEntry = (variant?: "soft" | "outline") => (
    <FormDialog
      title={ledgerT("new")}
      triggerLabel={ledgerT("new")}
      triggerShort={variant === "outline" ? ledgerT("entryShort") : undefined}
      triggerVariant={variant}
    >
      <EntryForm
        accounts={activeAccounts}
        labels={labels}
        initialAccountId={id}
        returnQuery={historyQuery}
      />
    </FormDialog>
  );
  const openingBalance = (
    <FormDialog
      title={b(reference ? "formRevise" : "formNew")}
      triggerLabel={b(reference ? "formRevise" : "formNew")}
      triggerShort={!reference && hasMovements ? b("setReference") : undefined}
      triggerVariant={reference ? "soft" : "default"}
      triggerSize={reference ? "sm" : "default"}
      triggerIcon={reference ? "pencil" : hasMovements ? "none" : "plus"}
    >
      <BalanceReferenceForm
        accountId={id}
        reference={
          reference
            ? {
                version: reference.version,
                date: reference.date,
                amount: reference.amount,
                note: reference.note,
              }
            : null
        }
        today={today || todayInBrazil()}
        currency={account.currency}
      />
    </FormDialog>
  );
  const institution = findInstitution(account.institutionId);
  const foreign = account.currency !== presentationCurrency;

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
            {
              <span className="flex max-w-full min-w-0 items-center gap-1.5">
                <InstitutionMark
                  size="xs"
                  accent={institution?.accent}
                  secondaryAccent={institution?.secondaryAccent}
                  logo={institution?.logo}
                  icon={accountIcon(account)}
                />
                <span className="min-w-0 truncate text-[13px] text-muted-foreground">
                  {institution && `${institution.name} · `}
                  {t(account.type)}
                  {foreign && ` · ${account.currency}`}
                  {account.maskedIdentifier &&
                    ` · ${extras("identifierShort", { value: account.maskedIdentifier })}`}
                </span>
              </span>
            }
            {account.archived && (
              <Badge tone="neutral">{t("archivedOne")}</Badge>
            )}
          </>
        }
        actions={
          account.archived ? (
            <ArchiveButton account={account} />
          ) : (
            <>
              {reference || positions ? newEntry() : openingBalance}
              {!reference && !positions && hasMovements && newEntry("outline")}
              <FormDialog
                title={t("edit")}
                triggerLabel={t("edit")}
                triggerIcon="pencil"
                triggerVariant="outline"
              >
                <AccountForm account={account} basePath="/app" apiPath="/api" />
              </FormDialog>
            </>
          )
        }
      />
      <div className="grid items-start gap-4 xl:grid-cols-[22rem_minmax(0,1fr)]">
        <div className="min-w-0 space-y-3 xl:sticky xl:top-16">
          <Anchor>
            <AnchorFigure
              label={b("title")}
              help={
                positions
                  ? extras("positionsNote")
                  : reference
                    ? undefined
                    : b("unavailableNote")
              }
              value={
                <MoneyValue
                  value={summary.balance}
                  currency={account.currency}
                />
              }
              aside={
                foreign &&
                summary.presentation && (
                  <>
                    ≈ <MoneyValue value={summary.presentation} />
                  </>
                )
              }
            >
              <Breakdown
                className="mt-2"
                items={[
                  ...(positions
                    ? [
                        {
                          key: "positions",
                          label: extras("positions"),
                          value: positions.count,
                          href: "/app/investments",
                        },
                      ]
                    : []),
                  ...(summary.reference && !positions
                    ? [
                        {
                          key: "reference",
                          label: b("referenceShort", {
                            date: recordDay(summary.reference.date),
                          }),
                          value: (
                            <MoneyValue
                              value={summary.reference.amount}
                              currency={account.currency}
                            />
                          ),
                        },
                      ]
                    : []),
                  {
                    key: "counted",
                    label: b("countedShort"),
                    value: summary.movementsCounted,
                  },
                  ...(summary.pendingCount > 0
                    ? [
                        {
                          key: "pending",
                          label: b("pendingShort", {
                            count: summary.pendingCount,
                          }),
                          value: (
                            <MoneyValue
                              value={summary.pendingAmount}
                              currency={account.currency}
                            />
                          ),
                        },
                      ]
                    : []),
                ]}
              />
            </AnchorFigure>
            {positions?.partial && (
              <Notice tone="warning" role="note" className="mt-3">
                {extras("positionsPartial")}
              </Notice>
            )}
            {reference && !positions && !account.archived && (
              <div className="mt-2">{openingBalance}</div>
            )}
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
            {reference &&
              !positions &&
              summary.movementsBeforeReference > 0 && (
                <Notice
                  tone="warning"
                  title={b("reviewTitle")}
                  className="mt-3"
                >
                  {b("reviewNote", { count: summary.movementsBeforeReference })}{" "}
                  {b("beforeNote")}
                </Notice>
              )}
          </Anchor>
          {!positions && (
            <StatementComparison
              accountId={id}
              summary={summary}
              openReconciliationId={openReconciliationId ?? undefined}
              canReconcile={
                (hasMovements || !!openReconciliationId) && !account.archived
              }
            />
          )}
        </div>
        <div className="min-w-0">
          <Section
            className="mt-2 xl:mt-0"
            title={t("movementHistory")}
            actions={
              <SegmentedNav
                label={t("movementFilter")}
                scroll={false}
                items={views.map((item) => ({
                  href: `/app/accounts/${id}?view=${item}`,
                  label: t(`view_${item}`),
                  current: view === item,
                }))}
              />
            }
          >
            <div>
              <SwitchMotion value={view} order={views} />
              {result.entries.length ? (
                <>
                  <EntryList
                    result={result}
                    accounts={accounts}
                    labels={labels}
                    contextAccountId={id}
                    returnQuery={historyQuery}
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3">
                    <p className="text-xs text-muted-foreground">
                      {t("movementCount", {
                        shown: Math.min(20, entryCount),
                        total: entryCount,
                      })}
                    </p>
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/app/transactions?${allQuery}`}>
                        <TransactionsIcon aria-hidden="true" />
                        {t("viewAllMovements")}
                      </Link>
                    </Button>
                  </div>
                </>
              ) : (
                <EmptyState
                  icon={TransactionsIcon}
                  title={t(
                    view === "all"
                      ? "movementsEmpty"
                      : "filteredMovementsEmpty",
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
                      !reference &&
                      !positions &&
                      !account.archived &&
                      newEntry("soft")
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
            </div>
          </Section>
        </div>
      </div>
      {!account.archived && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-divider pt-3">
          <p className="max-w-3xl min-w-0 flex-1 basis-64 text-xs leading-4 text-muted-foreground">
            {t("archiveNote")}
          </p>
          <ArchiveButton account={account} />
        </div>
      )}
    </>
  );
}
