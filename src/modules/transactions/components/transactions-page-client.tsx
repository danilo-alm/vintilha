"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChartColumn,
  CheckSquare,
  ChevronDown,
  Download,
  Ellipsis,
  Search,
  SlidersHorizontal,
  Upload,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { cardCategoryHref } from "@/modules/cards/presentation/category-href";
import {
  useCardPurchasesIn,
  useCardPurchasesOf,
  useLedgerResult,
  useLedgerSupport,
} from "@/lib/entity-selectors";
import { todayInBrazil } from "@/lib/brazil-date";
import { canonicalQuery } from "@/lib/canonical-query";
import { useNoMovementsYet } from "@/lib/empty-space";
import { useMonthName, usePeriod } from "@/lib/use-day-month";
import { EntryList } from "@/modules/transactions/components/entry-list";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { AccountForm } from "@/modules/accounts/components/account-form";
import {
  LedgerCategories,
  LedgerOutside,
  LedgerSummary,
} from "@/modules/transactions/components/summary";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import { categoryOptions } from "@/modules/transactions/components/category-options";
import { categoriesInOrder } from "@/modules/transactions/domain/categories";
import { LedgerCharts } from "@/modules/transactions/components/ledger-charts";
import { kinds, statuses } from "@/modules/transactions/domain/ledger";
import { findInstitution, institutions } from "@/modules/institutions/catalog";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { AreaHead } from "@/components/ui/area-nav";
import { AreaPreviews } from "@/components/ui/area-swipe";
import { Dropdown, MenuItem } from "@/components/ui/dropdown";
import { filterChip } from "@/components/ui/field-styles";
import { MonthSwitcher } from "@/components/ui/month-switcher";
import { ScrollFade } from "@/components/ui/scroll-fade";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { MultiSelect } from "@/components/ui/multi-select";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { ExportMovements } from "@/modules/transactions/components/export-movements";
import {
  BatchAppliedNotice,
  BatchHead,
  BatchSelection,
  BatchToggle,
} from "@/modules/transactions/components/batch-edit";
import { RateForm } from "@/modules/transactions/components/rate-form";
import { SavedViews } from "@/modules/transactions/components/saved-views";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import {
  inEveryDate,
  inMonth,
  ledgerFilters,
  ledgerHref,
  wholeMonth,
} from "@/modules/transactions/presentation/ledger-period";
import { ledgerPending } from "@/modules/transactions/read-models/ledger-rows";
import { Field } from "@/components/ui/field";
import { SearchInput } from "@/components/ui/search-input";
import { DateField } from "@/components/ui/date-field";
import { MoneyInput } from "@/components/ui/money-input";
import { TransactionsPageSkeleton } from "./transactions-page-skeleton";
import { PayeesPageSkeleton } from "./payees-page-skeleton";
import { LoadFailure } from "@/components/ui/load-failure";
import { useLedgerTabs } from "./ledger-tabs";
import { EmptyState } from "@/components/ui/empty-state";
import { AccountsIcon, TransactionsIcon } from "@/components/icons";
import { payeesHref } from "@/modules/transactions/presentation/payee-href";
import { accountIcon } from "@/modules/accounts/components/account-type-icon";

const canonical = (query: URLSearchParams) => {
  const sorted = new URLSearchParams(query);
  sorted.sort();
  return sorted.toString();
};
export function TransactionsPageClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const t = useTranslations("LedgerFlow");
  const x = useTranslations("LedgerExtras");
  const l = useTranslations("Ledger");
  const accountT = useTranslations("PersistentAccounts");
  const monthName = useMonthName();
  const period = usePeriod();
  const tabs = useLedgerTabs();
  const nothingYet = useNoMovementsYet();
  const today = todayInBrazil();
  const query = new URLSearchParams(
    canonicalQuery(
      ledgerFilters(
        new URLSearchParams(searchParams.toString()),
        today,
      ).toString(),
    ),
  );
  const [filtersOpen, setFiltersOpen] = useState<boolean>();
  const [searchOpen, setSearchOpen] = useState<boolean>();
  const [exporting, setExporting] = useState(false);
  const [selectingIn, setSelectingIn] = useState<string | null>(null);
  const [charts, setCharts] = useState(false);
  const support = useLedgerSupport();
  const ledger = useLedgerResult(query.toString());
  const cardPurchases = useCardPurchasesIn(query.get("categoryId"));
  const onCards = useCardPurchasesOf(
    wholeMonth(query.get("from"), query.get("to")),
  );
  const list = support.data?.accounts;
  const labels = support.data?.labels;
  const views = support.data?.views;
  const result =
    ledger.data && !ledger.data.invalid ? ledger.data.result : undefined;
  const invalidQuery = ledger.data?.invalid === true;
  const queryFailed = support.error || ledger.error;
  if (queryFailed)
    return (
      <>
        <AreaHead
          id="transactions-heading"
          title={t("title")}
          description={t("intro")}
          items={tabs}
        />
        <LoadFailure
          title={l("loadFailed")}
          onRetry={() => {
            support.retry();
            ledger.retry();
          }}
        />
      </>
    );
  // Invalid filters open by themselves, because they are what has to be fixed.
  const filtering = filtersOpen ?? invalidQuery;
  if (!list || !labels || !views || (!result && !invalidQuery))
    return <TransactionsPageSkeleton />;
  const value = (key: string) => query.get(key) ?? "";
  const month = wholeMonth(value("from"), value("to"));
  const accountIds = query.getAll("accountIds");
  // The amount filter reads each record in its own currency: a symbol only when there is one.
  const inScope = [...accountIds, value("accountId")].filter(Boolean);
  const currencies = new Set(
    list
      .filter(({ id }) => inScope.length === 0 || inScope.includes(id))
      .map(({ currency }) => currency),
  );
  const filterCurrency = currencies.size === 1 ? [...currencies][0] : undefined;
  const accountName = (id: string) =>
    list.find((account) => account.id === id)?.nickname ?? id;
  const selectOptions = (
    key:
      | "accountId"
      | "institutionId"
      | "kind"
      | "status"
      | "categoryId"
      | "tagId"
      | "origin",
  ): { id: string; name: string }[] =>
    key === "accountId"
      ? list.map((account) => ({ id: account.id, name: account.nickname }))
      : key === "institutionId"
        ? institutions
        : key === "kind"
          ? kinds.map((id) => ({ id, name: t(`kindOne_${id}`) }))
          : key === "status"
            ? statuses.map((id) => ({ id, name: t(id) }))
            : key === "origin"
              ? [
                  { id: "manual", name: t("manual") },
                  { id: "import", name: x("originImport") },
                  { id: "reconciliation", name: x("originReconciliation") },
                ]
              : key === "tagId"
                ? labels.filter(({ type }) => type === "tag")
                : categoriesInOrder(
                    labels.filter(({ type }) => type === "category"),
                  ).map(({ id, path }) => ({ id, name: path }));
  const filterKeys = [
    "q",
    "accountId",
    "institutionId",
    "kind",
    "status",
    "categoryId",
    "tagId",
    "origin",
    "from",
    "to",
    "min",
    "max",
  ] as const;
  const activeFilters = filterKeys
    // A whole month is the month of the page, not one more filter.
    .filter((key) => value(key) && !(month && (key === "from" || key === "to")))
    .map((key) => ({ key, value: value(key) }));
  const filterName = (key: (typeof filterKeys)[number]) =>
    key === "q"
      ? t("searchFilter")
      : key === "min"
        ? t("minimumShort")
        : key === "max"
          ? t("maximumShort")
          : t(key);
  const filterDisplay = (key: (typeof filterKeys)[number], current: string) => {
    if (key === "categoryId" && current === uncategorizedCategory)
      return t("uncategorized");
    if (["q", "from", "to", "min", "max"].includes(key)) return current;
    return (
      selectOptions(key as Parameters<typeof selectOptions>[0]).find(
        (option) => option.id === current,
      )?.name ?? current
    );
  };
  const quick = (change: Record<string, string | null>) => {
    const params = new URLSearchParams(query);
    for (const [key, value] of Object.entries(change)) {
      if (value === null) params.delete(key);
      else params.set(key, value);
    }
    return ledgerHref(params);
  };
  // Removes one account of the analysis and keeps the others and every other filter.
  const withoutAccount = (id: string) => {
    const params = new URLSearchParams(query);
    params.delete("accountIds");
    for (const other of accountIds)
      if (other !== id) params.append("accountIds", other);
    return ledgerHref(params);
  };
  const selectField = (key: Parameters<typeof selectOptions>[0]) => (
    <div key={key} className="min-w-0">
      <Field id={`filter-${key}`} label={t(key)}>
        <Select
          key={value(key)}
          name={key}
          defaultValue={value(key)}
          options={[
            {
              value: "",
              label: t(
                key === "kind" || key === "status" ? "all" : "allFeminine",
              ),
            },
            ...selectOptions(key).map((option) => ({
              value: option.id,
              label: option.name,
            })),
          ]}
        />
      </Field>
    </div>
  );
  /** A filter with its own pill, applied at once. */
  const pill = (key: "categoryId" | "kind" | "tagId") => {
    const chosen = value(key);
    return (
      <Select
        key={`${key}-${chosen}`}
        id={`filter-${key}`}
        aria-label={
          chosen ? `${t(key)}: ${filterDisplay(key, chosen)}` : t(key)
        }
        defaultValue={chosen}
        onValueChange={(next) => router.push(quick({ [key]: next || null }))}
        className={filterChip(chosen !== "")}
        trigger={
          <>
            <span className="max-w-48 truncate">
              {chosen ? filterDisplay(key, chosen) : t(key)}
            </span>
            <ChevronDown aria-hidden="true" />
          </>
        }
        options={[
          { value: "", label: t(key === "kind" ? "all" : "allFeminine") },
          ...(key === "categoryId"
            ? [{ value: uncategorizedCategory, label: t("uncategorized") }]
            : []),
          ...(key === "categoryId"
            ? categoryOptions(labels.filter(({ type }) => type === "category"))
            : selectOptions(key).map(({ id, name }) => ({
                value: id,
                label: name,
              }))),
        ]}
      />
    );
  };
  const hasTags = labels.some((label) => label.type === "tag");
  const withPill: readonly string[] = ["q", "categoryId", "tagId", "kind"];
  const inPanel = activeFilters.filter(
    ({ key }) =>
      !withPill.includes(key) &&
      key !== "accountId" &&
      !(key === "status" && value(key) === "pending"),
  ).length;
  const chipClass =
    "inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-primary-soft px-3.5 py-1 text-sm text-primary hover:opacity-80 pointer-fine:min-h-8";
  const currentView = result ? canonical(filtersQuery(result.filters)) : "";
  const viewLinks = views.map((view) => {
    const params = filtersQuery({
      ...view.filters,
      ...(view.min ? { min: view.min } : {}),
      ...(view.max ? { max: view.max } : {}),
    });
    return {
      id: view.id,
      name: view.name,
      href: ledgerHref(params),
      active: canonical(params) === currentView,
    };
  });
  const unconverted = result?.unconverted ?? [];
  const hasAccount = list.length > 0;
  const filtered = activeFilters.length + accountIds.length > 0;
  const selecting = result !== undefined && selectingIn === currentView;
  const counts = result && ledgerPending(result.entries);
  const covered = month
    ? l("inPeriod", { period: monthName(month) })
    : value("from") && value("to")
      ? period.range(value("from"), value("to"))
      : value("from")
        ? t("periodFrom", { date: period.day(value("from")) })
        : value("to")
          ? t("periodTo", { date: period.day(value("to")) })
          : l("inAll");
  const monthHref = (cycle: string) => ledgerHref(inMonth(query, cycle));
  const periodControl = month ? (
    <MonthSwitcher heading month={month} href={monthHref} />
  ) : (
    <p className="flex min-h-11 flex-wrap items-center gap-x-3 text-sm">
      <span className="font-semibold first-letter:uppercase">
        {value("from") || value("to") ? covered : t("periodAll")}
      </span>
      <Link
        href={monthHref(today.slice(0, 7))}
        className="font-semibold text-primary hover:underline"
      >
        {l("seeMonth", { month: monthName(today.slice(0, 7)) })}
      </Link>
    </p>
  );
  const importLink = (
    <Button asChild variant="soft" className="max-sm:hidden">
      <Link href="/app/imports">
        {nothingYet && <Upload aria-hidden="true" />}
        {x("importLink")}
      </Link>
    </Button>
  );
  const newEntry = (floating: boolean) => (
    <FormDialog title={t("new")} triggerLabel={t("new")} floating={floating}>
      <EntryForm
        accounts={list}
        labels={labels}
        returnQuery={query.toString()}
        initialAccountId={value("accountId")}
      />
    </FormDialog>
  );
  if (nothingYet && !filtered)
    return (
      <>
        <AreaHead
          id="transactions-heading"
          title={t("title")}
          description={t("intro")}
          items={tabs}
        />
        <EmptyState
          icon={hasAccount ? TransactionsIcon : AccountsIcon}
          title={t(hasAccount ? "firstTitle" : "firstAccountTitle")}
          description={t(hasAccount ? "firstNote" : "firstAccountNote")}
          action={
            hasAccount ? (
              <>
                {newEntry(false)}
                {importLink}
              </>
            ) : (
              <FormDialog
                title={accountT("new")}
                triggerLabel={accountT("new")}
              >
                <AccountForm basePath="/app" apiPath="/api" />
              </FormDialog>
            )
          }
        />
      </>
    );
  const searching = searchOpen ?? value("q") !== "";
  const nothing = result?.entries.length === 0;
  const everywhere = new URLSearchParams();
  if (value("q")) everywhere.set("q", value("q"));
  /** While selecting, a phone shows only the list. */
  const aside = "max-sm:group-data-selecting/batch:hidden";
  const filterForm = (
    <form
      id="ledger-filters"
      hidden={!filtering}
      className="basis-full max-sm:order-4 max-sm:group-data-selecting/batch:hidden"
      onSubmit={(event) => {
        event.preventDefault();
        const params = new URLSearchParams(query);
        new FormData(event.currentTarget).forEach((next, key) => {
          if (typeof next === "string" && next !== "") params.set(key, next);
          else params.delete(key);
        });
        router.push(ledgerHref(params));
      }}
    >
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          {(["institutionId", "status", "origin"] as const).map(selectField)}
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3 lg:grid-cols-4">
          {(["from", "to", "min", "max"] as const).map((key) => (
            <Field key={key} id={`filter-${key}`} label={t(key)}>
              {key === "from" || key === "to" ? (
                <DateField
                  key={value(key)}
                  name={key}
                  defaultValue={value(key)}
                />
              ) : (
                <MoneyInput
                  currency={filterCurrency}
                  key={value(key)}
                  allowNegative
                  name={key}
                  defaultValue={value(key)}
                />
              )}
            </Field>
          ))}
        </div>
        <div className="action-row flex flex-wrap items-center justify-end gap-2">
          {(value("from") || value("to")) && (
            <Button asChild variant="soft">
              <Link href={ledgerHref(inEveryDate(query))}>
                {l("everyDate")}
              </Link>
            </Button>
          )}
          <Button type="submit">{t("apply")}</Button>
        </div>
      </Card>
    </form>
  );
  const activeNav = filtered && (
    <nav
      aria-label={t("activeFilters")}
      className={cn(
        "flex basis-full flex-wrap items-center gap-1.5 max-sm:order-4",
        aside,
      )}
    >
      <ul className="contents">
        {activeFilters.map(({ key, value: current }) => {
          const display = filterDisplay(key, current);
          return (
            <li
              key={key}
              // Where the pill is on screen, it already says so.
              className={cn(
                "max-w-full min-w-0",
                withPill.includes(key) && key !== "q" && "sm:hidden",
              )}
            >
              <Link
                href={quick({ [key]: null })}
                aria-label={t("removeFilter", {
                  label: filterName(key),
                  value: display,
                })}
                className={chipClass}
              >
                <span className="min-w-0 break-all">
                  <span className="font-semibold">{filterName(key)}:</span>{" "}
                  {display}
                </span>
                <X aria-hidden="true" className="size-3.5 shrink-0" />
              </Link>
            </li>
          );
        })}
        {accountIds.map((id) => (
          <li key={id} className="max-w-full min-w-0">
            <Link
              href={withoutAccount(id)}
              aria-label={t("removeFilter", {
                label: x("account"),
                value: accountName(id),
              })}
              className={chipClass}
            >
              <span className="min-w-0 break-all">
                <span className="font-semibold">{x("account")}:</span>{" "}
                {accountName(id)}
              </span>
              <X aria-hidden="true" className="size-3.5 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      <Link
        href="/app/transactions"
        className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-primary hover:underline pointer-fine:min-h-8"
      >
        {t("reset")}
      </Link>
    </nav>
  );
  const filters = (
    <div className="max-sm:contents sm:flex sm:flex-wrap sm:items-center sm:gap-2 xl:col-span-2">
      <form
        role="search"
        className={cn(
          "min-w-0 max-sm:order-1 sm:w-82.5",
          !searching && "max-sm:hidden",
          aside,
        )}
        onSubmit={(event) => {
          event.preventDefault();
          const next = new FormData(event.currentTarget).get("q");
          router.push(quick({ q: String(next ?? "").trim() || null }));
        }}
      >
        <label htmlFor="filter-q" className="sr-only">
          {t("search")}
        </label>
        <SearchInput
          key={value("q")}
          id="filter-q"
          name="q"
          maxLength={160}
          defaultValue={value("q")}
          placeholder={l("searchHint")}
          enterKeyHint="search"
        />
        <button type="submit" className="sr-only">
          {t("searchAction")}
        </button>
      </form>
      <div
        className={cn(
          "flex flex-wrap items-center gap-2 max-sm:order-3 sm:contents",
          !filtering && "max-sm:hidden",
          aside,
        )}
      >
        {/* A single account arriving from its page joins the same control. */}
        <MultiSelect
          chip
          key={[...accountIds, value("accountId")].join()}
          id="filter-accounts"
          label={x("accounts")}
          placeholder={x("account")}
          unit={x("accountsUnit")}
          allLabel={x("allAccounts")}
          defaultValue={[
            ...new Set([
              ...accountIds,
              ...(value("accountId") ? [value("accountId")] : []),
            ]),
          ]}
          onCommit={(ids) => {
            const params = new URLSearchParams(query);
            params.delete("accountId");
            params.delete("accountIds");
            for (const id of ids) params.append("accountIds", id);
            router.push(ledgerHref(params));
          }}
          options={list.map((account) => {
            const institution = findInstitution(account.institutionId);
            return {
              value: account.id,
              label: account.nickname,
              icon: (
                <InstitutionMark
                  size="xs"
                  accent={institution?.accent}
                  secondaryAccent={institution?.secondaryAccent}
                  logo={institution?.logo}
                  icon={accountIcon(account)}
                />
              ),
            };
          })}
        />
        {pill("categoryId")}
        {pill("kind")}
        {hasTags && pill("tagId")}
      </div>
      <div className={cn("min-w-0 max-sm:order-2 sm:contents", aside)}>
        <div
          role="group"
          aria-label={t("quickViews")}
          data-control="filter"
          className="scroll-fade flex items-center gap-2 overflow-x-auto overscroll-x-contain [scrollbar-width:none] max-sm:-mx-4 max-sm:px-4 max-sm:py-0.5 sm:contents [&::-webkit-scrollbar]:hidden [&>*]:shrink-0"
        >
          <button
            type="button"
            aria-expanded={filtering}
            aria-controls="ledger-filters"
            onClick={() => setFiltersOpen(!filtering)}
            className={cn(filterChip(inPanel > 0), "sm:order-1")}
          >
            <span className="max-sm:hidden">{t("filters")}</span>
            <span className="sm:hidden">{l("filters")}</span>
            <SlidersHorizontal aria-hidden="true" />
            {inPanel > 0 && <Badge tone="primary">{inPanel}</Badge>}
          </button>
          {(
            [
              ["pendingView", "status", "pending", counts?.pending],
              [
                "uncategorizedView",
                "categoryId",
                uncategorizedCategory,
                counts?.uncategorized,
              ],
            ] as const
          ).map(([name, key, wanted, count]) => {
            const on = value(key) === wanted;
            return (
              <Link
                key={key}
                href={quick({
                  [key]: on ? null : wanted,
                  ...(key === "categoryId" ? { kind: null } : {}),
                })}
                scroll={false}
                aria-current={on ? "true" : undefined}
                className={filterChip(on)}
              >
                {t(name)}
                {count !== undefined && (
                  <span className="tabular-nums">{count}</span>
                )}
              </Link>
            );
          })}
          <SavedViews
            views={viewLinks}
            filters={result?.filters ?? {}}
            canSave={
              result !== undefined &&
              filtered &&
              !viewLinks.some((view) => view.active)
            }
          />
        </div>
        <ScrollFade selector="[data-control=filter]" watch={currentView} />
      </div>
      {filterForm}
      {activeNav}
    </div>
  );
  return (
    <AreaPreviews
      value={{
        "/app/transactions": <TransactionsPageSkeleton />,
        [payeesHref]: <PayeesPageSkeleton />,
      }}
    >
      <AreaHead
        id="transactions-heading"
        title={t("title")}
        description={t("intro")}
        items={tabs}
        period={periodControl}
        className={cn("max-sm:mb-2", selecting && "max-sm:hidden")}
        actions={
          <div className="ms-auto flex items-center gap-2">
            {importLink}
            <Button
              variant="soft"
              className="max-sm:hidden"
              disabled={!result}
              onClick={() => setExporting(true)}
            >
              <Download aria-hidden="true" />
              {t("exportCsv")}
            </Button>
            <div className="-me-2.5 sm:hidden">
              <Dropdown
                label={l("more")}
                triggerClassName="flex size-11 items-center justify-center rounded-control hover:bg-subtle"
                trigger={<Ellipsis aria-hidden="true" className="size-5" />}
              >
                {(close) => (
                  <>
                    <MenuItem
                      icon={<CheckSquare className="size-4" />}
                      disabled={!result?.entries.length}
                      onSelect={() => {
                        close();
                        setSelectingIn(currentView);
                      }}
                    >
                      {x("batchStart")}
                    </MenuItem>
                    <MenuItem
                      icon={<ChartColumn className="size-4" />}
                      disabled={!result?.entries.length}
                      onSelect={() => {
                        close();
                        setCharts(!charts);
                      }}
                    >
                      {t("chartsToggle")}
                    </MenuItem>
                    <MenuItem
                      icon={<Upload className="size-4" />}
                      onSelect={() => router.push("/app/imports")}
                    >
                      {x("importLink")}
                    </MenuItem>
                    <MenuItem
                      icon={<Download className="size-4" />}
                      disabled={!result}
                      onSelect={() => {
                        close();
                        setExporting(true);
                      }}
                    >
                      {t("exportCsv")}
                    </MenuItem>
                  </>
                )}
              </Dropdown>
            </div>
            {newEntry(true)}
          </div>
        }
      />
      {exporting && result && (
        <ExportMovements
          filters={result.filters}
          onClose={() => setExporting(false)}
        />
      )}
      <BatchSelection
        key={currentView}
        entries={(result?.entries ?? []).map(({ id, currency }) => ({
          id,
          currency,
        }))}
        labels={labels}
        selecting={selecting}
        onSelecting={(on) => setSelectingIn(on ? currentView : null)}
      >
        <BatchHead />
        <div className="flex flex-col gap-3 sm:gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_18.75rem] xl:items-start">
          <div
            className={cn(
              "-ms-2.5 -mb-1 flex items-center justify-between sm:hidden",
              aside,
            )}
          >
            {periodControl}
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("search")}
              aria-expanded={searching}
              className="-me-2.5"
              onClick={() => setSearchOpen(!searching)}
            >
              <Search aria-hidden="true" />
            </Button>
          </div>
          {filters}
          {cardPurchases.length > 0 && (
            <nav
              aria-label={x("cardPurchases")}
              className={cn(
                "flex flex-wrap items-center gap-x-3 gap-y-1 text-sm max-sm:order-4 xl:col-span-2",
                aside,
              )}
            >
              <span className="text-muted-foreground">
                {x("cardPurchases")}
              </span>
              {cardPurchases.map((card) => (
                <Link
                  key={card.id}
                  href={cardCategoryHref(card.id, value("categoryId"))}
                  className="inline-flex min-h-11 max-w-full items-center gap-1 font-medium text-primary hover:underline pointer-fine:min-h-6"
                >
                  <span className="min-w-0 truncate">{card.nickname}</span>
                  <span className="shrink-0">({card.count})</span>
                </Link>
              ))}
            </nav>
          )}
          {!result ? (
            <Notice
              tone="danger"
              role="alert"
              className="max-sm:order-5 xl:col-span-2"
            >
              {t("invalidFilters")}{" "}
              <Link href="/app/transactions" className="font-medium underline">
                {t("reset")}
              </Link>
            </Notice>
          ) : nothing ? (
            <Card className="order-5 px-4 py-8 text-center sm:px-6 xl:col-span-2">
              <h2 className="mx-auto max-w-xl text-xl leading-[1.625rem] font-semibold [overflow-wrap:anywhere]">
                {value("q")
                  ? l("nothingFound", { text: value("q"), period: covered })
                  : filtered
                    ? l("nothingFiltered", { period: covered })
                    : l("nothingIn", { period: covered })}
              </h2>
              <div className="action-row mt-4 flex flex-wrap justify-center gap-2">
                <Button asChild>
                  <Link href={ledgerHref(everywhere)}>
                    {l(value("q") ? "searchAll" : "everyDate")}
                  </Link>
                </Button>
                {filtered && (
                  <Button asChild variant="soft">
                    <Link href="/app/transactions">{l("clearAll")}</Link>
                  </Button>
                )}
              </div>
              <div className="mt-3 empty:hidden">
                <BatchAppliedNotice />
              </div>
            </Card>
          ) : (
            <>
              <div className="order-5 min-w-0 space-y-3 sm:space-y-4 xl:order-none">
                {unconverted.length > 0 && (
                  <Notice
                    tone="warning"
                    role="note"
                    className="sm:items-center"
                  >
                    <span className="me-2">
                      {x("unconvertedNote", {
                        count: unconverted.length,
                        currencies: [
                          ...new Set(unconverted.map((leg) => leg.currency)),
                        ].join(", "),
                      })}
                    </span>
                    <FormDialog
                      title={x("rateTitle")}
                      triggerLabel={x("rateAction")}
                      triggerVariant="outline"
                      triggerSize="sm"
                      triggerIcon="none"
                    >
                      <RateForm
                        currencies={[
                          ...new Set(
                            unconverted.flatMap((leg) =>
                              leg.currency ? [leg.currency] : [],
                            ),
                          ),
                        ]}
                        date={
                          unconverted.map((leg) => leg.date).sort()[0] ??
                          result.filters.from ??
                          ""
                        }
                      />
                    </FormDialog>
                  </Notice>
                )}
                <BatchAppliedNotice />
                {charts && (
                  <Card id="ledger-charts" className={cn("p-4", aside)}>
                    <LedgerCharts
                      data={result.charts}
                      filters={result.filters}
                    />
                  </Card>
                )}
                <Card className="px-4 pt-1 pb-1 sm:px-6 sm:pt-2.5">
                  <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 border-b border-foreground max-sm:sr-only">
                    <h2
                      className="text-sm text-muted-foreground first-letter:uppercase"
                      aria-live="polite"
                    >
                      {l("count", {
                        count: result.entries.length,
                        period: covered,
                      })}
                    </h2>
                    <div className="flex items-center gap-4">
                      <Button
                        variant="text"
                        size="sm"
                        aria-expanded={charts}
                        aria-controls="ledger-charts"
                        onClick={() => setCharts(!charts)}
                      >
                        {t("chartsToggle")}
                      </Button>
                      <BatchToggle className="max-sm:hidden" />
                    </div>
                  </div>
                  <EntryList
                    bare
                    selectable
                    gradualKey={currentView}
                    result={result}
                    accounts={list}
                    labels={labels}
                  />
                </Card>
              </div>
              <div className="contents xl:flex xl:flex-col xl:gap-4">
                <LedgerSummary
                  result={result}
                  onCards={filtered ? null : onCards}
                  className={cn("order-1 xl:order-none", aside)}
                />
                <LedgerOutside
                  result={result}
                  className={cn("order-6 xl:order-none", aside)}
                />
                <LedgerCategories
                  result={result}
                  labels={labels}
                  hrefOf={(categoryId) => quick({ categoryId })}
                  className={cn("order-7 xl:order-none", aside)}
                />
              </div>
            </>
          )}
        </div>
      </BatchSelection>
    </AreaPreviews>
  );
}
