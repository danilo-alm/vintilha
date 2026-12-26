"use client";

import { useState, type ComponentProps } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronDown, Download, SearchX } from "lucide-react";
import { ShareBar } from "@/components/financial/share-bar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { filterChip } from "@/components/ui/field-styles";
import { HelpPopover } from "@/components/ui/help-popover";
import { MultiSelect } from "@/components/ui/multi-select";
import { PageHeader } from "@/components/ui/page-header";
import { Select } from "@/components/ui/select";
import { todayInBrazil } from "@/lib/brazil-date";
import { useMonthName, usePeriod } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import type { Metric } from "../domain/ledger";
import { filtersFromQuery } from "../presentation/filters-query";
import { inEveryDate, inMonth } from "../presentation/ledger-period";
import { EntryList } from "./entry-list";
import { ExportMovements } from "./export-movements";
import { MoneyValue } from "./money-value";

type List = ComponentProps<typeof EntryList>;

/** The records behind a total: one month at a time, with every month beside it. */
export function EvidenceView({
  metric,
  query: address,
  back,
  total,
  accountCount,
  months,
  selected,
  result,
  accounts,
  labels,
}: Pick<List, "result" | "accounts" | "labels"> & {
  metric: Metric;
  /** The filters, without the indicator and the open month. */
  query: string;
  back: string;
  total: string;
  accountCount: number;
  months: { month: string; amount: string; share: number }[];
  selected: string | null;
}) {
  const t = useTranslations("LedgerFlow");
  const l = useTranslations("Ledger");
  const x = useTranslations("LedgerExtras");
  const router = useRouter();
  const monthName = useMonthName();
  const period = usePeriod();
  const [exporting, setExporting] = useState(false);
  const query = new URLSearchParams(address);
  const today = todayInBrazil();
  const name = t(metric === "expense" ? "expenseTotal" : metric);
  const href = (params: URLSearchParams, month?: string) => {
    const next = new URLSearchParams(params);
    next.set("metric", metric);
    if (month) next.set("month", month);
    return `/app/transactions/evidence?${next}`;
  };
  const from = query.get("from");
  const to = query.get("to");
  const year = `${today.slice(0, 4)}-01-01`;
  const everyDate = !from && !to;
  const chosenPeriod = everyDate
    ? "all"
    : from === year && !to
      ? "year"
      : "own";
  const periods = [
    { value: "all", label: t("periodAll") },
    { value: "year", label: l("thisYear") },
    ...(chosenPeriod === "own"
      ? [
          {
            value: "own",
            label:
              from && to
                ? period.range(from, to)
                : from
                  ? t("periodFrom", { date: period.day(from) })
                  : t("periodTo", { date: period.day(to!) }),
          },
        ]
      : []),
  ];
  const chosenAccounts = [
    ...query.getAll("accountIds"),
    ...(query.get("accountId") ? [query.get("accountId")!] : []),
  ];
  const open = months.find(({ month }) => month === selected);
  const since = months.at(-1)?.month;
  // Only what came in and what went out are also a filter of the exported file.
  const kind = metric === "income" || metric === "expense" ? metric : null;
  const title = (month: string) =>
    month === today.slice(0, 7)
      ? l("untilDay", {
          month: monthName(month),
          day: Number(today.slice(8)),
        })
      : monthName(month);
  return (
    <>
      <PageHeader
        back={{ href: back, label: t("title") }}
        title={name}
        description={`${t("coverage")} ${t("basis")}`}
        actions={
          kind && months.length > 0 ? (
            <Button
              variant="soft"
              className="page-action-compact"
              onClick={() => setExporting(true)}
            >
              <Download aria-hidden="true" />
              {t("exportCsv")}
            </Button>
          ) : undefined
        }
      />
      {exporting && (
        <ExportMovements
          filters={{ ...filtersFromQuery(query), kind: kind! }}
          onClose={() => setExporting(false)}
        />
      )}
      <div className="flex flex-col-reverse gap-3 sm:gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_18.75rem] lg:items-start">
        {open ? (
          <Card className="px-4 py-4.5 sm:px-6 sm:py-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className="text-[17px] leading-6 font-semibold first-letter:uppercase">
                {title(open.month)}
              </h2>
              <p className="text-[17px] leading-6 font-semibold">
                <MoneyValue value={open.amount} />
              </p>
            </div>
            <EntryList
              bare
              gradualKey={`evidence|${metric}|${address}|${open.month}`}
              result={result}
              accounts={accounts}
              labels={labels}
              returnQuery={inMonth(query, open.month).toString()}
            />
          </Card>
        ) : (
          <EmptyState
            icon={SearchX}
            heading="p"
            title={t("emptyTitle")}
            description={t("empty")}
          />
        )}
        <Card className="px-4 py-4.5 sm:px-5 sm:py-5">
          <p className="flex items-center text-[15px] leading-6 text-muted-foreground">
            {since
              ? l("sinceIn", { month: monthName(since), count: accountCount })
              : name}
            <HelpPopover label={name}>
              {t("coverage")} {t("basis")}
            </HelpPopover>
          </p>
          <p className="text-[2rem] leading-10 font-bold tracking-tight whitespace-nowrap">
            <MoneyValue value={total} />
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Select
              aria-label={l("period")}
              value={chosenPeriod}
              options={periods}
              onValueChange={(next) => {
                if (next === "own") return;
                const params = inEveryDate(query);
                if (next === "year") params.set("from", year);
                router.push(href(params));
              }}
              className={filterChip(!everyDate)}
              trigger={
                <>
                  <span className="inline-block first-letter:uppercase">
                    {periods.find(({ value }) => value === chosenPeriod)!.label}
                  </span>
                  <ChevronDown aria-hidden="true" />
                </>
              }
            />
            <MultiSelect
              chip
              key={chosenAccounts.join()}
              label={x("accounts")}
              placeholder={l("accountCount", { count: accounts.length })}
              allLabel={l("accountCount", { count: accounts.length })}
              unit={x("accountsUnit")}
              defaultValue={chosenAccounts}
              options={accounts.map(({ id, nickname }) => ({
                value: id,
                label: nickname,
              }))}
              onCommit={(ids) => {
                const params = new URLSearchParams(query);
                params.delete("accountId");
                params.delete("accountIds");
                for (const id of ids) params.append("accountIds", id);
                router.push(href(params, selected ?? undefined));
              }}
            />
          </div>
          <ul className="-mx-3 mt-2.5" aria-label={l("months")}>
            {months.map(({ month, amount, share }) => (
              <li key={month}>
                <Link
                  href={href(query, month)}
                  scroll={false}
                  aria-current={month === selected ? "true" : undefined}
                  className={cn(
                    "block min-h-11 rounded-lg px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                    month === selected
                      ? "bg-primary-soft"
                      : "hover:bg-subtle/60",
                  )}
                >
                  <span className="flex justify-between gap-3 text-[15px] leading-5">
                    <span
                      className={cn(
                        "min-w-0 first-letter:uppercase",
                        month === selected && "font-semibold",
                      )}
                    >
                      {title(month)}
                    </span>
                    <MoneyValue
                      value={amount}
                      className="shrink-0 font-medium"
                    />
                  </span>
                  <ShareBar
                    size="sm"
                    className="mt-2"
                    parts={[
                      {
                        key: "value",
                        share,
                        fill: metric === "income" ? "income" : "trail",
                      },
                    ]}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
