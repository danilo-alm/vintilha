import { Card } from "@/components/ui/card";
import Link from "next/link";
import { getTranslations, getLocale } from "next-intl/server";
import { SearchX } from "lucide-react";
import { privatePage } from "@/entrypoints/application";
import { MetricCard } from "@/components/financial/metric-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { formatDay } from "@/modules/transactions/components/entry-list";
import { metricKeys, type Metric } from "@/modules/transactions/domain/ledger";
import { isApplicationFailure } from "@/modules/access/application/access";
import {
  filtersFromQuery,
  pageQuery,
} from "@/modules/transactions/presentation/filters-query";
export default async function EvidencePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { ledger, accounts, cookie } = await privatePage();
  const t = await getTranslations("LedgerFlow");
  const locale = await getLocale();
  const query = pageQuery(await searchParams);
  const metric = query.get("metric");
  query.delete("metric");
  const filters = filtersFromQuery(query);
  const back = `/app/transactions?${query}`;
  // An address without a valid indicator is still a page: it keeps its title and the way back.
  const invalid = (
    <>
      <PageHeader
        back={{ href: back, label: t("back") }}
        title={t("evidenceBadge")}
      />
      <Notice tone="danger" role="alert">
        {t("evidenceMissing")}
      </Notice>
      <Button asChild className="mt-3">
        <Link href="/app/transactions">{t("seeEntries")}</Link>
      </Button>
    </>
  );
  if (!metricKeys.includes(metric as Metric)) return invalid;
  let result;
  try {
    result = await ledger.query(cookie, filters);
  } catch (error) {
    if (isApplicationFailure(error)) return invalid;
    throw error;
  }
  const name = metric === "expense" ? "expenseTotal" : (metric as Metric);
  const evidence = result.breakdown[metric as Metric];
  const list = await accounts.list(cookie);
  const from = query.get("from");
  const to = query.get("to");
  return (
    <>
      <PageHeader
        back={{ href: back, label: t("back") }}
        title={t(name)}
        description={`${t("coverage")} ${t("basis")}`}
        meta={
          <>
            <Badge tone="primary">{t("evidenceBadge")}</Badge>
            <span className="text-xs text-muted-foreground">
              {!from && !to
                ? t("allDates")
                : [from, to]
                    .map((day) =>
                      day ? formatDay(day, locale) : t("allDates"),
                    )
                    .join(" – ")}
              {" · "}
              {list
                .filter((a) => result.accountIds.includes(a.id))
                .map((a) => a.nickname)
                .join(", ")}{" "}
            </span>
          </>
        }
      />
      <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-3">
        <MetricCard
          primary
          className="col-span-2 md:col-span-1"
          label={t(name)}
          value={
            <MoneyValue value={result.totals?.[metric as Metric] ?? null} />
          }
        />
      </div>
      {evidence.length === 0 ? (
        <EmptyState
          icon={SearchX}
          heading="p"
          title={t("emptyTitle")}
          description={t("empty")}
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="rows">
            {evidence.map((leg) => (
              <li
                key={`${leg.entryId}:${leg.accountId}`}
                className="relative flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-subtle/60"
              >
                <div className="min-w-0">
                  <Link
                    className="break-words text-[13px] leading-5 font-medium after:absolute after:inset-0 focus-visible:underline"
                    href={`/app/transactions/${leg.entryId}?${query}`}
                  >
                    {
                      result.entries.find((e) => e.id === leg.entryId)
                        ?.description
                    }
                  </Link>
                  <p className="break-words text-xs leading-4 text-muted-foreground">
                    {list.find((a) => a.id === leg.accountId)?.nickname} ·{" "}
                    {formatDay(leg.date, locale)}
                  </p>
                </div>
                <span className="shrink-0 text-end text-[13px] font-semibold">
                  <MoneyValue value={leg.amount} />
                  {leg.currency && leg.currency !== "BRL" && (
                    <span className="block text-xs leading-4 font-normal text-muted-foreground">
                      <MoneyValue
                        value={leg.originalAmount ?? null}
                        currency={leg.currency}
                      />
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
