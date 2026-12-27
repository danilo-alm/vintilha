"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { TransactionsIcon } from "@/components/icons";
import { InstitutionMark } from "@/components/financial/institution-identity";
import { StateDot } from "@/components/financial/state-dot";
import { TrailChart } from "@/components/financial/trail-chart";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { LoadFailure } from "@/components/ui/load-failure";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { todayInBrazil } from "@/lib/brazil-date";
import { useRates } from "@/lib/entity-selectors";
import { useMonthName, useRecordDay } from "@/lib/use-day-month";
import { cn } from "@/lib/utils";
import { useReadingDetail } from "@/modules/balances/components/trail-detail";
import {
  formatRate,
  isManualRate,
} from "@/modules/currencies/components/format";
import { RateDelete } from "@/modules/currencies/components/rate-delete";
import { RateForm } from "@/modules/currencies/components/rate-form";
import {
  currencies,
  presentationCurrency,
  type FxRate,
} from "@/modules/currencies/domain/fx";
import { shownRates } from "@/modules/currencies/read-models/rates-page";
import { findInstitution } from "@/modules/institutions/catalog";
import { formatDay } from "@/modules/transactions/components/entry-list";
import { MoneyValue } from "@/modules/transactions/components/money-value";

/** What a foreign currency is worth, where that counts, and every rate that was entered. */
export function RatesPageClient({
  requested,
  skeleton,
}: {
  requested?: string;
  skeleton: ReactNode;
}) {
  const t = useTranslations("Exchange");
  const locale = useLocale();
  const format = useFormatter();
  const recordDay = useRecordDay();
  const detail = useReadingDetail();
  const monthName = useMonthName();
  const query = useRates();
  const today = todayInBrazil();
  const [chosen, setChosen] = useState(requested);
  if (query.error)
    return (
      <>
        <PageHeader
          back={{ href: "/app/accounts", label: t("back") }}
          title={t("title")}
          description={t("description")}
        />
        <LoadFailure title={t("loadError")} onRetry={query.retry} />
      </>
    );
  if (!query.data) return skeleton;
  const shown = query.data;
  const view = shown.find(({ code }) => code === chosen) ?? shown[0];
  const row = (rate: FxRate) => (
    <li
      key={rate.id}
      className="flex min-h-12 min-w-0 items-center gap-2.5 border-b border-divider last:border-0"
    >
      <StateDot state={rate.date > today ? "plan" : "done"} />
      <span className="min-w-0 flex-1 text-[15px] leading-5">
        {recordDay(rate.date)}
        {!isManualRate(rate.source) && (
          <span
            className="block truncate text-[13px] leading-[1.125rem] text-muted-foreground"
            title={rate.source}
          >
            {rate.source}
          </span>
        )}
      </span>
      {rate.id === view?.current?.id && (
        <Badge tone="primary">{t("inUse")}</Badge>
      )}
      <span className="text-[15px] leading-5 font-semibold tabular-nums">
        {formatRate(rate.rate, locale)}
      </span>
      <span className="-me-2.5">
        <RateDelete
          id={rate.id}
          label={t("deleteLabel", {
            currency: rate.currency,
            date: formatDay(rate.date, locale),
          })}
        />
      </span>
    </li>
  );
  return (
    <>
      <PageHeader
        back={{ href: "/app/accounts", label: t("back") }}
        title={t("title")}
        description={t("description")}
        actions={
          <FormDialog
            title={t("setRate")}
            triggerLabel={t("setRate")}
            defaultOpen={
              !!requested &&
              requested !== presentationCurrency &&
              currencies.some((code) => code === requested)
            }
            closeHref={requested ? "/app/accounts/rates" : undefined}
          >
            <RateForm
              key={view?.code}
              today={today}
              initialCurrency={requested ?? view?.code}
            />
          </FormDialog>
        }
      />
      {!view ? (
        <EmptyState
          icon={TransactionsIcon}
          title={t("emptyTitle")}
          description={t("emptyNote")}
        />
      ) : (
        <div className="grid gap-3 sm:gap-4">
          {shown.length > 1 && (
            <SegmentedControl
              name="currency-in-view"
              aria-label={t("chooser")}
              value={view.code}
              onValueChange={setChosen}
              options={shown.map(({ code }) => ({
                value: code as string,
                label: t("name", { code }),
              }))}
            />
          )}
          <div
            className={cn(
              "grid items-start gap-3 sm:gap-4",
              view.rates.length > 0 &&
                "lg:grid-cols-[minmax(0,1fr)_minmax(20rem,24rem)]",
            )}
          >
            <div className="grid min-w-0 gap-3 sm:gap-4">
              {view.current || view.rates.length > 0 ? (
                <Card className="px-4 py-4.5 sm:px-6 sm:py-5.5">
                  <h2 className="text-[15px] leading-5 text-muted-foreground">
                    {t("worth", { unit: t("unit", { code: view.code }) })}
                  </h2>
                  <p
                    data-anchor-value=""
                    className="text-[2.125rem] leading-[1.2] font-semibold tracking-[-0.02em] tabular-nums sm:text-[2.5rem]"
                  >
                    {formatRate(view.current?.rate ?? "0.00", locale)}
                  </p>
                  {view.current && (
                    <p className="text-[15px] leading-5 text-muted-foreground [overflow-wrap:anywhere]">
                      {t(
                        isManualRate(view.current.source)
                          ? "sinceManual"
                          : "sinceSource",
                        {
                          source: view.current.source,
                          date: format.dateTime(
                            new Date(`${view.current.date}T12:00:00Z`),
                            {
                              day: "numeric",
                              month: "long",
                              ...(view.current.date.startsWith(
                                today.slice(0, 4),
                              )
                                ? {}
                                : { year: "numeric" }),
                              timeZone: "UTC",
                            },
                          ),
                        },
                      )}
                    </p>
                  )}
                  {view.trail.length > 1 && (
                    <TrailChart
                      smooth
                      className="mt-4"
                      height={230}
                      phoneHeight={190}
                      label={t("trail", {
                        name: t("name", { code: view.code }),
                      })}
                      points={view.trail.map((point) => ({
                        x: point.at,
                        value: point.value,
                        detail: detail(
                          recordDay(point.date),
                          t("name", { code: view.code }),
                          formatRate(point.value, locale),
                        ),
                        mark:
                          point.id === view.current?.id
                            ? ("today" as const)
                            : point.date > today
                              ? ("plan" as const)
                              : ("done" as const),
                        ...((point.highest ||
                          point.id === view.current?.id) && {
                          label: formatRate(point.value, locale).replace(
                            /^R\$\s*/u,
                            "",
                          ),
                        }),
                      }))}
                      axis={view.trail.map((point, index) => ({
                        x: point.at,
                        text:
                          point.date.slice(0, 7) ===
                          view.trail[index - 1]?.date.slice(0, 7)
                            ? ""
                            : monthName(point.date, "short"),
                      }))}
                    />
                  )}
                </Card>
              ) : (
                <Notice tone="warning" role="note" title={t("missingTitle")}>
                  {t("missingNote")}
                </Notice>
              )}
              <Panel title={t("whereUsed")}>
                {view.holders.length ? (
                  <ul className="-mb-2">
                    {view.holders.map(({ account, balance, presentation }) => {
                      const bank = findInstitution(account.institutionId);
                      return (
                        <li
                          key={account.id}
                          className="relative flex min-h-14 items-center gap-2.5 border-b border-divider py-2.5 last:border-0"
                        >
                          <InstitutionMark
                            accent={bank?.accent}
                            secondaryAccent={bank?.secondaryAccent}
                            logo={bank?.logo}
                          />
                          <div className="min-w-0 flex-1">
                            <Link
                              href={`/app/accounts/${account.id}`}
                              className="text-[15px] leading-5 font-medium [overflow-wrap:anywhere] after:absolute after:inset-0"
                            >
                              {account.nickname}
                            </Link>
                            <p className="text-[13px] leading-[1.125rem] text-muted-foreground">
                              <MoneyValue
                                value={balance}
                                currency={account.currency}
                              />
                            </p>
                          </div>
                          {presentation !== null && (
                            <p className="shrink-0 text-base font-semibold">
                              <MoneyValue value={presentation} />
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-sm leading-5 text-muted-foreground">
                    {t("notUsed")}
                  </p>
                )}
              </Panel>
            </div>
            {view.rates.length > 0 && (
              <Panel title={t("informed")} note={t("informedNote")}>
                <ul>{view.rates.slice(0, shownRates).map(row)}</ul>
                {view.rates.length > shownRates && (
                  <Disclosure
                    className="border-t border-divider pt-1"
                    summary={t("moreRates", {
                      count: view.rates.length - shownRates,
                    })}
                  >
                    <ul>{view.rates.slice(shownRates).map(row)}</ul>
                  </Disclosure>
                )}
              </Panel>
            )}
          </div>
        </div>
      )}
    </>
  );
}
