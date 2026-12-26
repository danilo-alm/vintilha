"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ChartColumn,
  Clock,
  SlidersHorizontal,
  Tag,
  Upload,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { cardCategoryHref } from "@/modules/cards/presentation/category-href";
import {
  useCardPurchasesIn,
  useLedgerResult,
  useLedgerSupport,
} from "@/lib/entity-selectors";
import { canonicalQuery } from "@/lib/canonical-query";
import { EntryList } from "@/modules/transactions/components/entry-list";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { LedgerSummary } from "@/modules/transactions/components/summary";
import { uncategorizedCategory } from "@/modules/transactions/contracts/validation";
import { LedgerCharts } from "@/modules/transactions/components/ledger-charts";
import { kinds, statuses } from "@/modules/transactions/domain/ledger";
import { institutions } from "@/modules/institutions/catalog";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScrollFade } from "@/components/ui/scroll-fade";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { MultiSelect } from "@/components/ui/multi-select";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { findInstitution } from "@/modules/institutions/catalog";
import { ExportMovements } from "@/modules/transactions/components/export-movements";
import {
  BatchAppliedNotice,
  BatchSelection,
  BatchToggle,
} from "@/modules/transactions/components/batch-edit";
import { RateForm } from "@/modules/transactions/components/rate-form";
import { SavedViews } from "@/modules/transactions/components/saved-views";
import { filtersQuery } from "@/modules/transactions/presentation/filters-query";
import { Field } from "@/components/ui/field";
import { SearchInput } from "@/components/ui/search-input";
import { DateField } from "@/components/ui/date-field";
import { MoneyInput } from "@/components/ui/money-input";
import { TransactionsPageSkeleton } from "./transactions-page-skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import {
  AccountsIcon,
  MerchantsIcon,
  TransactionsIcon,
} from "@/components/icons";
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
  const payeesT = useTranslations("Payees");
  const accountT = useTranslations("PersistentAccounts");
  const query = new URLSearchParams(canonicalQuery(searchParams.toString()));
  const [filtersOpen, setFiltersOpen] = useState<boolean>();
  const [charts, setCharts] = useState(false);
  const support = useLedgerSupport();
  const ledger = useLedgerResult(query.toString());
  const cardPurchases = useCardPurchasesIn(query.get("categoryId"));
  const list = support.data?.accounts;
  const labels = support.data?.labels;
  const views = support.data?.views;
  const result =
    ledger.data && !ledger.data.invalid ? ledger.data.result : undefined;
  const invalidQuery = ledger.data?.invalid === true;
  const queryFailed = support.error || ledger.error;
  if (queryFailed) {
    const retry = () => {
      support.retry();
      ledger.retry();
    };
    return (
      <div className="space-y-3">
        <PageHeader
          id="transactions-heading"
          title={t("title")}
          description={t("intro")}
        />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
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
  // Invalid filters open by themselves, because they are what has to be fixed.
  const filtering = filtersOpen ?? invalidQuery;
  if (!list || !labels || !views || (!result && !invalidQuery))
    return <TransactionsPageSkeleton />;
  const value = (key: string) => query.get(key) ?? "";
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
              : labels.filter(
                  (label) =>
                    label.type === (key === "categoryId" ? "category" : "tag"),
                );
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
    .filter((key) => value(key))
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
  const href = (params: URLSearchParams) => {
    const suffix = params.toString();
    return `/app/transactions${suffix ? `?${suffix}` : ""}`;
  };
  const quick = (change: Record<string, string | null>) => {
    const params = new URLSearchParams(query);
    for (const [key, value] of Object.entries(change)) {
      if (value === null) params.delete(key);
      else params.set(key, value);
    }
    return href(params);
  };
  // Removes one account of the analysis and keeps the others and every other filter.
  const withoutAccount = (id: string) => {
    const params = new URLSearchParams(query);
    params.delete("accountIds");
    for (const other of accountIds)
      if (other !== id) params.append("accountIds", other);
    return href(params);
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
  const inView: readonly string[] = ["q", "categoryId", "tagId"];
  const advanced =
    activeFilters.filter(({ key }) => !inView.includes(key)).length +
    accountIds.length;
  // Always in view and applied at once: they are what most often narrows the list.
  const labelFilter = (key: "categoryId" | "tagId") => (
    <Select
      key={`${key}-${value(key)}`}
      id={`filter-${key}`}
      name={key}
      aria-label={t(key)}
      className="min-w-0 sm:w-56"
      defaultValue={value(key)}
      onValueChange={(next) => router.push(quick({ [key]: next || null }))}
      options={[
        { value: "", label: x(key === "tagId" ? "allTags" : "allCategories") },
        ...(key === "categoryId"
          ? [{ value: uncategorizedCategory, label: t("uncategorized") }]
          : []),
        ...selectOptions(key).map(({ id, name }) => ({
          value: id,
          label: name,
        })),
      ]}
    />
  );
  const hasTags = labels.some((label) => label.type === "tag");
  const chipClass =
    "inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-control bg-primary-soft px-2.5 py-1 text-xs text-primary hover:opacity-80 pointer-fine:min-h-6";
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
      href: href(params),
      active: canonical(params) === currentView,
    };
  });
  const unconverted = result?.unconverted ?? [];
  const hasAccount = list.length > 0;
  // Without filters the result is everything there is: search, totals and export have no subject yet.
  const nothingYet =
    result?.entries.length === 0 &&
    activeFilters.length + accountIds.length === 0;
  const importLink = (
    <Button asChild variant="outline" className="max-sm:hidden">
      <Link href="/app/imports">
        <Upload aria-hidden="true" />
        {x("importLink")}
      </Link>
    </Button>
  );
  const newEntry = (
    <FormDialog
      title={t("new")}
      triggerLabel={t("new")}
      triggerShort={nothingYet ? undefined : x("newShort")}
    >
      <EntryForm
        accounts={list}
        labels={labels}
        returnQuery={query.toString()}
        initialAccountId={value("accountId")}
      />
    </FormDialog>
  );
  return (
    <>
      <PageHeader
        id="transactions-heading"
        title={t("title")}
        description={t("intro")}
        actions={
          nothingYet ? undefined : (
            <>
              {importLink}
              {newEntry}
            </>
          )
        }
      />
      {nothingYet && (
        <EmptyState
          icon={hasAccount ? TransactionsIcon : AccountsIcon}
          title={t(hasAccount ? "firstTitle" : "firstAccountTitle")}
          description={t(hasAccount ? "firstNote" : "firstAccountNote")}
          action={
            hasAccount ? (
              <>
                {newEntry}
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
      )}
      {!nothingYet && (
        <>
          <form
            method="get"
            className="rounded-xl border border-outline bg-card"
            onSubmit={(event) => {
              event.preventDefault();
              const params = new URLSearchParams();
              new FormData(event.currentTarget).forEach((value, key) => {
                if (typeof value === "string" && value !== "")
                  params.append(key, value);
              });
              router.push(href(params));
            }}
          >
            <div className="flex items-center gap-2 p-2.5">
              <div className="min-w-0 flex-1">
                <label htmlFor="filter-q" className="sr-only">
                  {t("search")}
                </label>
                <SearchInput
                  key={value("q")}
                  id="filter-q"
                  name="q"
                  maxLength={160}
                  defaultValue={value("q")}
                  placeholder={t("q")}
                  enterKeyHint="search"
                />
              </div>
              <Button
                type="submit"
                variant="outline"
                // On a phone the keyboard sends the search; this stays for keyboards and readers.
                className="max-sm:not-focus-visible:sr-only"
              >
                {t("searchAction")}
              </Button>
              <Button
                variant={filtering ? "soft" : "outline"}
                className="relative max-sm:w-11 max-sm:px-0"
                aria-expanded={filtering}
                aria-controls="ledger-filters"
                onClick={() => setFiltersOpen(!filtering)}
              >
                <SlidersHorizontal aria-hidden="true" />
                <span className="max-sm:sr-only">{t("filters")}</span>
                {advanced > 0 && (
                  <Badge
                    tone="primary"
                    className="max-sm:absolute max-sm:-end-1.5 max-sm:-top-1.5"
                  >
                    {advanced}
                  </Badge>
                )}
              </Button>
            </div>
            <div
              className={cn(
                "grid gap-2 px-2.5 pb-2.5 sm:flex",
                hasTags && "grid-cols-2",
              )}
            >
              {labelFilter("categoryId")}
              {hasTags && labelFilter("tagId")}
            </div>
            <div
              id="ledger-filters"
              hidden={!filtering}
              className="border-t border-divider px-3"
            >
              <div className="space-y-3 pt-1 pb-3">
                <fieldset className="min-w-0">
                  <legend className="mb-1 text-xs font-semibold text-muted-foreground">
                    {t("filterGroupAccounts")}
                  </legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id="filter-accounts" label={x("accounts")}>
                      {/* A single account arriving from its page joins the same control. */}
                      <MultiSelect
                        key={[...accountIds, value("accountId")].join()}
                        id="filter-accounts"
                        label={x("accounts")}
                        name="accountIds"
                        placeholder={t("all")}
                        unit={x("accountsUnit")}
                        allLabel={x("allAccounts")}
                        defaultValue={[
                          ...new Set([
                            ...accountIds,
                            ...(value("accountId") ? [value("accountId")] : []),
                          ]),
                        ]}
                        options={list.map((account) => {
                          const institution = findInstitution(
                            account.institutionId,
                          );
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
                    </Field>
                    {selectField("institutionId")}
                  </div>
                </fieldset>
                <fieldset className="min-w-0">
                  <legend className="mb-1 text-xs font-semibold text-muted-foreground">
                    {t("filterGroupClassification")}
                  </legend>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {(["kind", "status", "origin"] as const).map(selectField)}
                  </div>
                </fieldset>
                <fieldset className="min-w-0">
                  <legend className="mb-1 text-xs font-semibold text-muted-foreground">
                    {t("filterGroupRange")}
                  </legend>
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
                </fieldset>
                <div className="flex justify-end">
                  <Button type="submit" variant="outline">
                    {t("apply")}
                  </Button>
                </div>
              </div>
            </div>
          </form>
          {activeFilters.length + accountIds.length > 0 && (
            <nav
              aria-label={t("activeFilters")}
              className="mt-2 flex flex-wrap items-center gap-1.5"
            >
              <ul className="flex flex-wrap gap-1.5">
                {activeFilters.map(({ key, value: current }) => {
                  const display = filterDisplay(key, current);
                  return (
                    <li key={key} className="min-w-0 max-w-full">
                      <Link
                        href={quick({ [key]: null })}
                        aria-label={t("removeFilter", {
                          label: filterName(key),
                          value: display,
                        })}
                        className={chipClass}
                      >
                        <span className="min-w-0 break-all">
                          <span className="font-semibold">
                            {filterName(key)}:
                          </span>{" "}
                          {display}
                        </span>
                        <X aria-hidden="true" className="size-3 shrink-0" />
                      </Link>
                    </li>
                  );
                })}
                {accountIds.map((id) => (
                  <li key={id} className="min-w-0 max-w-full">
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
                      <X aria-hidden="true" className="size-3 shrink-0" />
                    </Link>
                  </li>
                ))}
              </ul>
              <Link
                href="/app/transactions"
                className="inline-flex min-h-11 items-center px-1 text-xs font-medium text-muted-foreground hover:text-foreground pointer-fine:min-h-6"
              >
                {t("reset")}
              </Link>
            </nav>
          )}
          {cardPurchases.length > 0 && (
            <nav
              aria-label={x("cardPurchases")}
              className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]"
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
            <Notice tone="danger" role="alert" className="mt-3">
              {t("invalidFilters")}{" "}
              <Link href="/app/transactions" className="font-medium underline">
                {t("reset")}
              </Link>
            </Notice>
          ) : (
            <>
              <div className="mt-3">
                <LedgerSummary result={result} />
              </div>
              {unconverted.length > 0 && (
                <Notice
                  tone="warning"
                  role="note"
                  className="mt-2 sm:items-center"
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
              <BatchSelection
                key={currentView}
                entries={result.entries.map(({ id, currency }) => ({
                  id,
                  currency,
                }))}
                labels={labels}
              >
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold" aria-live="polite">
                    {t("resultCount", { count: result.entries.length })}
                  </h2>
                  {/* On a phone the tools take their own line, with their names; the narrowest drop the icons. */}
                  <div className="flex flex-wrap items-center gap-1.5 max-sm:-mx-2 max-sm:w-[calc(100%+1rem)] max-sm:justify-between max-sm:gap-0 max-sm:[&_[data-slot=button]]:px-2 max-[22.4rem]:[&_svg]:hidden">
                    <Button
                      variant={charts ? "soft" : "ghost"}
                      size="sm"
                      aria-expanded={charts}
                      aria-controls="ledger-charts"
                      onClick={() => setCharts(!charts)}
                    >
                      <ChartColumn aria-hidden="true" />
                      {t("chartsToggle")}
                    </Button>
                    <BatchToggle />
                    <ExportMovements
                      key={JSON.stringify(result.filters)}
                      filters={result.filters}
                    />
                  </div>
                </div>
                {charts && (
                  <Card id="ledger-charts" className="mt-2 p-4">
                    <LedgerCharts
                      data={result.charts}
                      filters={result.filters}
                    />
                  </Card>
                )}
                <nav
                  aria-label={t("quickViews")}
                  data-control="filter"
                  className="scroll-fade mt-1 mb-2 flex items-center gap-1.5 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0"
                >
                  <Button asChild variant="ghost" size="sm">
                    <Link href={quick({ status: "pending" })}>
                      <Clock aria-hidden="true" />
                      {t("pendingView")}
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <Link
                      href={quick({
                        categoryId: uncategorizedCategory,
                        kind: null,
                      })}
                    >
                      <Tag aria-hidden="true" />
                      {t("uncategorizedView")}
                    </Link>
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <Link href={payeesHref}>
                      <MerchantsIcon aria-hidden="true" />
                      {payeesT("link")}
                    </Link>
                  </Button>
                  <SavedViews
                    views={viewLinks}
                    filters={result.filters}
                    canSave={
                      activeFilters.length + accountIds.length > 0 &&
                      !viewLinks.some((view) => view.active)
                    }
                  />
                </nav>
                <ScrollFade
                  selector="[data-control=filter]"
                  watch={currentView}
                />
                <BatchAppliedNotice />
                <EntryList
                  selectable
                  gradualKey={currentView}
                  result={result}
                  accounts={list}
                  labels={labels}
                />
              </BatchSelection>
            </>
          )}
        </>
      )}
    </>
  );
}
