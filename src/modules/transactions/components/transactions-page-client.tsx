"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  ChartColumn,
  Clock,
  SlidersHorizontal,
  Tag,
  Upload,
  X,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  PrivateQueryError,
  useAccountsQuery,
  useLedgerLabelsQuery,
  useLedgerQuery,
  useLedgerViewsQuery,
} from "@/lib/private-query";
import { canonicalQuery } from "@/lib/private-query-keys";
import { EntryList } from "@/modules/transactions/components/entry-list";
import { EntryForm } from "@/modules/transactions/components/entry-form";
import { AccountForm } from "@/modules/accounts/components/account-form";
import { LedgerSummary } from "@/modules/transactions/components/summary";
import { uncategorizedCategory } from "@/modules/transactions/application/validation";
import { LedgerCharts } from "@/modules/transactions/components/ledger-charts";
import { kinds, statuses } from "@/modules/transactions/domain/ledger";
import { institutions } from "@/modules/institutions/catalog";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Disclosure } from "@/components/ui/disclosure";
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
  const accountT = useTranslations("PersistentAccounts");
  const query = new URLSearchParams(canonicalQuery(searchParams.toString()));
  const accountsQuery = useAccountsQuery();
  const labelsQuery = useLedgerLabelsQuery();
  const viewsQuery = useLedgerViewsQuery();
  const resultQuery = useLedgerQuery(query.toString());
  const list = accountsQuery.data;
  const labels = labelsQuery.data;
  const views = viewsQuery.data;
  const result = resultQuery.data;
  const invalidQuery =
    resultQuery.error instanceof PrivateQueryError &&
    [400, 404].includes(resultQuery.error.status);
  const queryFailed =
    accountsQuery.isError ||
    labelsQuery.isError ||
    viewsQuery.isError ||
    (resultQuery.isError && !invalidQuery);
  if (queryFailed) {
    const retry = () => {
      void Promise.all([
        accountsQuery.refetch(),
        labelsQuery.refetch(),
        viewsQuery.refetch(),
        resultQuery.refetch(),
      ]);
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
  if (!list || !labels || !views || (!result && !invalidQuery))
    return <TransactionsPageSkeleton />;
  const value = (key: string) => query.get(key) ?? "";
  const accountIds = query.getAll("accountIds");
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
          ? kinds.map((id) => ({ id, name: t(id) }))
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
            { value: "", label: t("all") },
            ...(key === "categoryId"
              ? [{ value: uncategorizedCategory, label: t("uncategorized") }]
              : []),
            ...selectOptions(key).map((option) => ({
              value: option.id,
              label: option.name,
            })),
          ]}
        />
      </Field>
    </div>
  );
  const advanced =
    activeFilters.filter(({ key }) => key !== "q").length + accountIds.length;
  const newQuery = query;
  const chipClass =
    "inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-md bg-primary-soft px-2 py-1 text-xs text-primary hover:opacity-80 pointer-fine:min-h-6";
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
  return (
    <>
      <PageHeader
        id="transactions-heading"
        title={t("title")}
        description={t("intro")}
        actions={
          list.length ? (
            <>
              <Button asChild variant="outline" className="page-action-compact">
                <Link href="/app/imports">
                  <Upload aria-hidden="true" />
                  {x("importLink")}
                </Link>
              </Button>
              <FormDialog title={t("new")} triggerLabel={t("new")} size="lg">
                <EntryForm
                  accounts={list}
                  labels={labels}
                  returnQuery={newQuery.toString()}
                  initialAccountId={value("accountId")}
                />
              </FormDialog>
            </>
          ) : (
            <FormDialog
              title={accountT("new")}
              triggerLabel={accountT("new")}
              description={t("needAccount")}
            >
              <AccountForm basePath="/app" apiPath="/api" />
            </FormDialog>
          )
        }
      />
      <form
        method="get"
        className="rounded-xl border border-divider bg-card shadow-[0_1px_2px_rgb(15_23_42/0.04)]"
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
        <div className="flex items-end gap-2 p-3">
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
            />
          </div>
          <Button type="submit" className="max-sm:w-11 max-sm:px-0">
            <ArrowRight aria-hidden="true" className="sm:hidden" />
            <span className="max-sm:sr-only">{t("searchAction")}</span>
          </Button>
        </div>
        <Disclosure
          open={!result}
          className="border-t border-divider px-3 [&>summary]:text-foreground"
          icon={SlidersHorizontal}
          summary={t("filters")}
          meta={advanced > 0 ? <Badge tone="primary">{advanced}</Badge> : null}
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
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {(
                  ["kind", "status", "categoryId", "tagId", "origin"] as const
                ).map(selectField)}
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
        </Disclosure>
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
                      <span className="font-semibold">{filterName(key)}:</span>{" "}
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
          <Disclosure
            variant="card"
            className="mt-2"
            icon={ChartColumn}
            summary={t("chartsToggle")}
          >
            <LedgerCharts data={result.charts} filters={result.filters} />
          </Disclosure>
          {unconverted.length > 0 && (
            <Notice tone="warning" role="note" className="mt-2 sm:items-center">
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
              <div className="flex flex-wrap items-center gap-1.5">
                <BatchToggle />
                <ExportMovements
                  key={JSON.stringify(result.filters)}
                  filters={result.filters}
                />
              </div>
            </div>
            <nav
              aria-label={t("quickViews")}
              className="mt-1.5 mb-2 flex flex-wrap items-center gap-1.5"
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
              <SavedViews
                views={viewLinks}
                filters={result.filters}
                canSave={
                  activeFilters.length + accountIds.length > 0 &&
                  !viewLinks.some((view) => view.active)
                }
              />
            </nav>
            <BatchAppliedNotice />
            <EntryList
              selectable
              result={result}
              accounts={list}
              labels={labels}
            />
          </BatchSelection>
        </>
      )}
    </>
  );
}
