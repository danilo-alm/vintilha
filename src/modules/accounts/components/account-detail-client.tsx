"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  PencilLine,
  Scale,
} from "lucide-react";
import { TransactionsIcon } from "@/components/icons";
import { useFormatter, useTranslations } from "next-intl";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { useMonthName } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { TrailChart } from "@/components/financial/trail-chart";
import { Card } from "@/components/ui/card";
import { Dropdown, MenuItem, MenuLink } from "@/components/ui/dropdown";
import { LoadFailure } from "@/components/ui/load-failure";
import { Modal } from "@/modules/transactions/components/modal";
import {
  trailMarks,
  useTrailAxis,
} from "@/modules/planning/components/trail-marks";
import { Anchor, AnchorFigure } from "@/components/financial/anchor";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { AccountDetailSkeleton } from "./account-detail-skeleton";
import { Panel } from "@/components/ui/panel";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { SwitchMotion } from "@/components/ui/switch-motion";
import { todayInBrazil } from "@/lib/brazil-date";
import { ArchiveButton } from "./archive-button";
import { AccountForm } from "./account-form";
import { useAccountDetail } from "./account-detail-query";
import { useTrailDetail } from "@/modules/balances/components/trail-detail";
import { BalanceReferenceForm } from "@/modules/balances/components/balance-reference-form";
import { StatementComparison } from "@/modules/balances/components/statement-comparison";
import { presentationCurrency } from "@/modules/currencies/domain/fx";
import { useAccountPlace } from "./account-place";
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
  // Each history view starts again at its latest month.
  const [open, setOpen] = useState({ view, months: 1 });
  const query = useAccountDetail(
    id,
    view,
    open.view === view ? open.months : 1,
  );
  const [dialog, setDialog] = useState<"edit" | "balance" | null>(null);
  const t = useTranslations("PersistentAccounts");
  const b = useTranslations("Balances");
  const extras = useTranslations("AccountsExtras");
  const home = useTranslations("Home");
  const ledgerT = useTranslations("LedgerFlow");
  const format = useFormatter();
  const monthName = useMonthName();
  const axis = useTrailAxis();
  const detail = useTrailDetail();
  const placeOf = useAccountPlace();
  const missing = query.data?.missing === true;
  if (query.error)
    return (
      <>
        <PageHeader
          back={{ href: "/app/accounts", label: t("back") }}
          title={t("title")}
        />
        <LoadFailure title={t("detailError")} onRetry={query.retry} />
      </>
    );
  if (missing)
    return (
      <>
        <PageHeader
          back={{ href: "/app/accounts", label: t("back") }}
          title={t("notFound")}
        />
        <Notice tone="warning" role="alert">
          {t("notFoundNote")}
        </Notice>
      </>
    );
  if (!query.data || query.data.missing) return <AccountDetailSkeleton />;

  const {
    account,
    summary,
    result,
    months,
    nextMonth,
    trail,
    income,
    accounts,
    labels,
    openReconciliationId,
    hasMovements,
    today,
  } = query.data.page;
  const filter = accountViewFilter(view);
  const historyQuery = accountHistoryQuery(id, view);
  const allQuery = new URLSearchParams({
    accountId: id,
    ...filter,
    period: "all",
  }).toString();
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
      floating={!variant}
    >
      <EntryForm
        accounts={activeAccounts}
        labels={labels}
        initialAccountId={id}
        returnQuery={historyQuery}
      />
    </FormDialog>
  );
  const referenceForm = (calculated?: { date: string; amount: string }) => (
    <BalanceReferenceForm
      calculated={calculated}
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
  );
  const balanceForm = referenceForm();
  const editForm = (
    <AccountForm account={account} basePath="/app" apiPath="/api" />
  );
  const openingBalance = (
    <FormDialog
      title={b("formNew")}
      triggerLabel={b("formNew")}
      triggerShort={hasMovements ? b("setReference") : undefined}
      triggerIcon={hasMovements ? "none" : "plus"}
    >
      {balanceForm}
    </FormDialog>
  );
  const settled = !!reference || !!positions;
  const monthTitle = (month: string) => {
    const name = monthName(month);
    return name.charAt(0).toUpperCase() + name.slice(1);
  };
  const longDay = (date: string) =>
    format.dateTime(new Date(`${date}T12:00:00Z`), {
      day: "numeric",
      month: "long",
      ...(date.startsWith(today.slice(0, 4)) ? {} : { year: "numeric" }),
      timeZone: "UTC",
    });
  const aside = !positions || !account.archived;
  const { institution, place } = placeOf(account, { whole: true });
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
                <span className="min-w-0 text-[15px] leading-5 text-muted-foreground">
                  {place}
                  {foreign && `, ${account.currency}`}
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
              <Button
                variant="soft"
                className="max-sm:hidden"
                aria-label={t("edit")}
                aria-haspopup="dialog"
                onClick={() => setDialog("edit")}
              >
                <PencilLine aria-hidden="true" />
                {t("editShort")}
              </Button>
              <div className="ms-auto sm:hidden">
                <Dropdown
                  label={t("moreActions")}
                  triggerClassName="flex size-11 items-center justify-center rounded-control hover:bg-subtle"
                  trigger={<Ellipsis aria-hidden="true" className="size-5" />}
                >
                  {(close) => (
                    <>
                      <MenuItem
                        icon={<PencilLine className="size-4" />}
                        onSelect={() => {
                          close();
                          setDialog("edit");
                        }}
                      >
                        {t("edit")}
                      </MenuItem>
                      {reference && !positions && (
                        <MenuItem
                          icon={<Scale className="size-4" />}
                          onSelect={() => {
                            close();
                            setDialog("balance");
                          }}
                        >
                          {b("formRevise")}
                        </MenuItem>
                      )}
                    </>
                  )}
                </Dropdown>
              </div>
              {settled ? newEntry() : openingBalance}
              {!settled && hasMovements && newEntry("outline")}
            </>
          )
        }
      />
      {dialog && (
        <Modal
          size="lg"
          title={dialog === "edit" ? t("edit") : b("formRevise")}
          onClose={() => setDialog(null)}
        >
          {dialog === "edit" ? editForm : balanceForm}
        </Modal>
      )}
      <div className="grid gap-3 sm:gap-4">
        <Anchor
          bodyClassName={
            trail.length > 1
              ? "grid gap-x-8 lg:grid-cols-[17rem_minmax(0,1fr)]"
              : undefined
          }
        >
          <AnchorFigure
            className="lg:self-end"
            label={settled ? t("balanceToday") : b("title")}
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
                tone="auto"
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
          />
          {trail.length > 1 && (
            <TrailChart
              zero
              height={226}
              phoneHeight={176}
              className="my-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:my-0"
              label={t("balanceTrail", { month: monthName(today) })}
              points={trailMarks(trail, {
                today: { label: t("todayMark") },
                income: income && {
                  date: income.date,
                  label:
                    income.name && income.name.length <= 18
                      ? income.name
                      : home("income"),
                },
                detail: (step) => detail(step, account.currency),
              })}
              axis={axis(trail[0]!.date, today)}
            />
          )}
          <div className="text-[15px] leading-5 text-muted-foreground lg:self-start">
            {reference && !positions && (
              <p className="mt-1">
                {t.rich("calculatedFrom", {
                  count: summary.movementsCounted,
                  date: longDay(reference.date),
                  amount: () => (
                    <MoneyValue
                      value={reference.amount}
                      currency={account.currency}
                    />
                  ),
                })}
              </p>
            )}
            {positions && (
              <Link
                href="/app/investments"
                className="mt-1 inline-flex min-h-11 items-center gap-1 text-foreground underline-offset-4 hover:underline pointer-fine:min-h-8"
              >
                {extras("positions")}: {positions.count}
                <ChevronRight aria-hidden="true" className="size-4" />
              </Link>
            )}
            {summary.aheadCount > 0 && (
              <p className="mt-1">
                {t.rich("aheadOut", {
                  count: summary.aheadCount,
                  amount: () => (
                    <MoneyValue
                      value={summary.aheadAmount}
                      currency={account.currency}
                    />
                  ),
                })}
              </p>
            )}
            {summary.pendingCount > 0 && (
              <p className="mt-1">
                {t.rich("pendingOut", {
                  count: summary.pendingCount,
                  amount: () => (
                    <MoneyValue
                      value={summary.pendingAmount}
                      currency={account.currency}
                    />
                  ),
                })}
              </p>
            )}
            {reference && !positions && !account.archived && (
              <Button
                variant="text"
                className="-ms-1 mt-1 max-sm:hidden"
                aria-haspopup="dialog"
                onClick={() => setDialog("balance")}
              >
                {b("formRevise")}
              </Button>
            )}
          </div>
        </Anchor>
        {positions?.partial && (
          <Notice tone="warning" role="note">
            {extras("positionsPartial")}
          </Notice>
        )}
        {foreign && summary.balance && !summary.presentation && (
          <Notice tone="warning" role="note" title={extras("noRateTitle")}>
            {extras("noRateDetail")}{" "}
            <Link
              href={`/app/accounts/rates?currency=${account.currency}`}
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              {extras("setRate")}
            </Link>
          </Notice>
        )}
        {reference && !positions && summary.movementsBeforeReference > 0 && (
          <Notice tone="warning" title={b("reviewTitle")}>
            <span className="me-2">
              {b("reviewNote", { count: summary.movementsBeforeReference })}
            </span>
            {summary.earlierOpening && (
              <FormDialog
                title={b("formTitle")}
                triggerLabel={b("countThem")}
                triggerVariant="outline"
                triggerSize="sm"
                triggerIcon="none"
              >
                {referenceForm(summary.earlierOpening)}
              </FormDialog>
            )}
          </Notice>
        )}
        <div
          className={cn(
            "grid items-start gap-3 sm:gap-4",
            aside &&
              "xl:grid-cols-[minmax(0,1fr)_20rem] xl:grid-rows-[auto_1fr]",
          )}
        >
          {!positions && (
            <div className="min-w-0 xl:col-start-2 xl:row-start-1">
              <StatementComparison
                accountId={id}
                summary={summary}
                openReconciliationId={openReconciliationId ?? undefined}
                canReconcile={
                  (hasMovements || !!openReconciliationId) && !account.archived
                }
              />
            </div>
          )}
          <Panel
            className="xl:col-start-1 xl:row-span-2 xl:row-start-1"
            title={
              months[0] ? monthTitle(months[0].month) : t("movementHistory")
            }
            actions={
              <>
                <SegmentedNav
                  className="max-md:hidden"
                  label={t("movementFilter")}
                  scroll={false}
                  items={views.map((item) => ({
                    href: `/app/accounts/${id}?view=${item}`,
                    label: t(`view_${item}`),
                    current: view === item,
                  }))}
                />
                <Dropdown
                  label={t("movementFilter")}
                  triggerClassName="ms-auto flex min-h-11 w-fit items-center gap-1.5 rounded-control border border-input px-3.5 text-sm font-medium md:hidden"
                  trigger={
                    <>
                      {t(`view_${view}`)}
                      <ChevronDown aria-hidden="true" className="size-4" />
                    </>
                  }
                >
                  {(close) =>
                    views.map((item) => (
                      <MenuLink
                        key={item}
                        href={`/app/accounts/${id}?view=${item}`}
                        icon={
                          view === item && (
                            <Check aria-hidden="true" className="size-4" />
                          )
                        }
                        onSelect={close}
                      >
                        {t(`view_${item}`)}
                      </MenuLink>
                    ))
                  }
                </Dropdown>
              </>
            }
          >
            <SwitchMotion value={view} order={views} />
            {months.map(({ month, entryIds }, index) => (
              <Fragment key={month}>
                {index > 0 && (
                  <h3 className="mt-5 mb-1 text-[17px] leading-[1.35rem] font-semibold">
                    {monthTitle(month)}
                  </h3>
                )}
                <EntryList
                  bare
                  result={{
                    ...result,
                    entries: result.entries.filter((entry) =>
                      entryIds.includes(entry.id),
                    ),
                  }}
                  accounts={accounts}
                  labels={labels}
                  contextAccountId={id}
                  returnQuery={historyQuery}
                />
              </Fragment>
            ))}
            {months.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {nextMonth && (
                  <Button
                    variant="soft"
                    onClick={() => setOpen({ view, months: months.length + 1 })}
                  >
                    {t("seeMonth", { month: monthName(nextMonth) })}
                  </Button>
                )}
                <Button asChild variant="text">
                  <Link href={`/app/transactions?${allQuery}`}>
                    {t("viewAllMovements")}
                  </Link>
                </Button>
              </div>
            )}
            {!months.length && (
              <EmptyState
                icon={TransactionsIcon}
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
                    !settled && !account.archived && newEntry("soft")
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
          </Panel>
          {!account.archived && (
            <Card className="flex min-h-16 items-center justify-between gap-3 px-4 py-2 sm:px-6 xl:col-start-2">
              <p className="min-w-0 text-sm leading-5 text-muted-foreground">
                {t("archiveNote")}
              </p>
              <ArchiveButton account={account} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
