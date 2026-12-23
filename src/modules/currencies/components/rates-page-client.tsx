"use client";

import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { TransactionsIcon } from "@/components/icons";
import { useRates } from "@/lib/entity-selectors";
import { Badge } from "@/components/ui/badge";
import { Disclosure } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  currencyName,
  formatRate,
} from "@/modules/currencies/components/format";
import { RateDelete } from "@/modules/currencies/components/rate-delete";
import { RateForm } from "@/modules/currencies/components/rate-form";
import {
  currencies,
  presentationCurrency,
  type FxRate,
} from "@/modules/currencies/domain/fx";
import { useRecordDay } from "@/lib/use-day-month";
import { formatDay } from "@/modules/transactions/components/entry-list";

const visibleRates = 6;

/** Exchange rates by currency, from the synced entities. */
export function RatesPageClient({
  requested,
  skeleton,
}: {
  requested?: string;
  skeleton: ReactNode;
}) {
  const t = useTranslations("Exchange");
  const locale = useLocale();
  const recordDay = useRecordDay();
  const query = useRates();
  const today = todayInBrazil();
  if (query.error)
    return (
      <>
        <PageHeader
          back={{ href: "/app/accounts", label: t("back") }}
          title={t("title")}
          description={t("description")}
        />
        <Notice tone="danger" role="alert">
          {t("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={query.retry}
          >
            {t("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const { rates } = query.data;
  const foreignAccounts = query.data.accounts.filter(
    (account) => !account.archived && account.currency !== presentationCurrency,
  );
  // Accounts first: a currency someone holds matters more than one merely followed.
  const shown = currencies.filter(
    (code) =>
      code !== presentationCurrency &&
      (foreignAccounts.some((account) => account.currency === code) ||
        rates.some((rate) => rate.currency === code)),
  );
  const row = (rate: FxRate, latest: boolean) => (
    <li key={rate.id} className="flex min-w-0 items-center gap-2 px-4 py-2">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 text-sm leading-5 font-semibold tabular-nums">
          {formatRate(rate.rate, locale)}
          {latest && <Badge tone="primary">{t("latest")}</Badge>}
        </p>
        <p
          className="truncate text-xs leading-4 text-muted-foreground"
          title={rate.source}
        >
          {recordDay(rate.date)} · {rate.source}
        </p>
      </div>
      <RateDelete
        id={rate.id}
        label={t("deleteLabel", {
          currency: rate.currency,
          date: formatDay(rate.date, locale),
        })}
      />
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
            <RateForm today={today} initialCurrency={requested} />
          </FormDialog>
        }
      />
      {shown.length === 0 ? (
        <EmptyState
          icon={TransactionsIcon}
          title={t("emptyTitle")}
          description={t("emptyNote")}
        />
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-2">
          {shown.map((code) => {
            const own = rates.filter((rate) => rate.currency === code);
            const holders = foreignAccounts.filter(
              (account) => account.currency === code,
            );
            const older = own.slice(visibleRates);
            return (
              <Panel
                key={code}
                flush={own.length > 0}
                title={currencyName(code, locale)}
                description={
                  holders.length > 0
                    ? t("usedBy", {
                        accounts: holders
                          .map((account) => account.nickname)
                          .join(", "),
                      })
                    : t("notUsed")
                }
                actions={
                  <FormDialog
                    title={t("setRate")}
                    triggerLabel={t("setRateShort")}
                    triggerVariant="soft"
                    triggerSize="sm"
                  >
                    <RateForm today={today} initialCurrency={code} />
                  </FormDialog>
                }
              >
                {own.length === 0 ? (
                  <Notice tone="warning" role="note" title={t("missingTitle")}>
                    {t("missingNote")}
                  </Notice>
                ) : (
                  <>
                    <p className="px-4 pb-1.5 text-xs leading-4 text-muted-foreground">
                      {t("perUnit", { currency: code })}
                    </p>
                    <ul className="rows">
                      {own
                        .slice(0, visibleRates)
                        .map((rate, index) => row(rate, index === 0))}
                    </ul>
                    {older.length > 0 && (
                      <Disclosure
                        className="row-line px-4 py-1"
                        summary={t("olderRates", { count: older.length })}
                      >
                        <ul className="rows -mx-4">
                          {older.map((rate) => row(rate, false))}
                        </ul>
                      </Disclosure>
                    )}
                  </>
                )}
              </Panel>
            );
          })}
        </div>
      )}
    </>
  );
}
