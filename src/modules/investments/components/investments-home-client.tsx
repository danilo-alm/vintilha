"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useInvestmentsHome } from "@/lib/entity-selectors";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { AssetForm } from "@/modules/investments/components/investment-forms";
import {
  AllocationChart,
  PortfolioEvolutionChart,
} from "@/modules/investments/components/investment-charts";
import {
  DecimalValue,
  PercentValue,
} from "@/modules/investments/components/values";
import { RecordMarketQuotesButton } from "@/modules/investments/components/market-panel";
import {
  CircleDollarSign,
  HandCoins,
  LineChart,
  RefreshCw,
  Scale,
  Timer,
  TrendingUp,
  Upload,
  Waypoints,
} from "lucide-react";
import { MetricCard } from "@/components/financial/metric-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, Section } from "@/components/ui/panel";
import { ServiceUnavailableAction } from "@/components/ui/service-unavailable";
import { TableFrame } from "@/components/ui/table-frame";

export function InvestmentsHomeClient({
  skeleton,
  marketConfigured,
}: {
  skeleton: ReactNode;
  /** Whether a market data source is configured on the server. */
  marketConfigured: boolean;
}) {
  const t = useTranslations("Investments");
  const extras = useTranslations("InvestmentsExtras");
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const query = useInvestmentsHome();
  if (query.error)
    return (
      <>
        <PageHeader title={t("title")} description={t("intro")} />
        <Notice tone="danger" role="alert">
          {extras("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={() => query.retry()}
          >
            {extras("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data) return skeleton;
  const { view, series } = query.data;
  const asset = (id: string) => view.assets.find((a) => a.id === id)!;
  const archived = view.assets.filter((a) => a.archived);
  const activeAssets = view.assets.filter((a) => !a.archived);
  const held = new Set(view.holdings.map((h) => h.assetId));
  const unheld = activeAssets.filter((a) => !held.has(a.id));
  const { performance } = view;
  const firstFlow = performance.firstFlowDate;
  const twrDetail =
    performance.twr !== null && firstFlow
      ? extras("twrSince", { date: day(firstFlow) })
      : !firstFlow
        ? extras("needOperations")
        : extras("twrNeedQuotes");
  const xirrDetail =
    performance.xirr !== null && firstFlow
      ? extras("xirrSince", { date: day(firstFlow) })
      : !firstFlow
        ? extras("needOperations")
        : view.partial
          ? extras("needQuotes", { count: view.withoutPriceCount })
          : extras("xirrNeedFlows");
  return (
    <>
      <PageHeader
        title={t("title")}
        description={t("intro")}
        meta={
          archived.length > 0 ? (
            <Badge>{t("archivedCount", { count: archived.length })}</Badge>
          ) : undefined
        }
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/app/investments/net-worth">
                <Scale aria-hidden="true" />
                {t("netWorthLink")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/app/imports/new?target=operations">
                <Upload aria-hidden="true" />
                {extras("importOperations")}
              </Link>
            </Button>
            <FormDialog
              title={t("newAsset")}
              triggerLabel={t("newAsset")}
              description={t("newAssetNote")}
            >
              <AssetForm />
            </FormDialog>
          </>
        }
      />
      <section aria-label={t("portfolio")}>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCard
            primary
            className="col-span-2 lg:col-span-1"
            label={t("marketValue")}
            value={<MoneyValue value={view.total} />}
            icon={LineChart}
          />
          <MetricCard
            label={t("unrealized")}
            value={<MoneyValue value={view.unrealized} tone="auto" />}
            icon={TrendingUp}
            tone="teal"
          />
          <MetricCard
            label={extras("realized")}
            value={<MoneyValue value={view.realized} tone="auto" />}
            detail={
              view.realized === null ? extras("realizedMissing") : undefined
            }
            icon={CircleDollarSign}
            tone="sky"
          />
          <MetricCard
            className="col-span-2 lg:col-span-1"
            label={t("incomeYear", { year: view.date.slice(0, 4) })}
            value={<MoneyValue value={view.incomeReceived} tone="auto" />}
            icon={HandCoins}
            tone="amber"
          />
        </div>
        {view.partial && (
          <Notice tone="warning" className="mt-2">
            {t("partialNote", { count: view.withoutPriceCount })}
          </Notice>
        )}
      </section>
      <section aria-label={extras("performance")} className="mt-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <MetricCard
            label={extras("twr")}
            value={<PercentValue value={performance.twr} tone="auto" />}
            description={extras("twrExplain")}
            detail={twrDetail}
            icon={Timer}
            tone="primary"
          />
          <MetricCard
            label={extras("xirr")}
            value={<PercentValue value={performance.xirr} tone="auto" />}
            description={extras("xirrExplain")}
            detail={xirrDetail}
            icon={Waypoints}
            tone="primary"
          />
        </div>
        <p className="mt-2 text-xs leading-4 text-muted-foreground">
          {extras("performanceScope")}
        </p>
      </section>
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-2">
        <PortfolioEvolutionChart points={series} />
        <AllocationChart
          items={view.allocation}
          total={view.total}
          excluded={view.withoutPriceCount}
        />
      </div>
      {view.holdings.length === 0 ? (
        <EmptyState
          className="mt-3"
          icon={LineChart}
          tone="teal"
          heading="p"
          title={t("emptyTitle")}
          description={t("empty")}
        />
      ) : (
        <Panel
          flush
          className="mt-3"
          title={extras("positionsTitle")}
          actions={
            marketConfigured ? (
              <RecordMarketQuotesButton />
            ) : (
              <ServiceUnavailableAction
                service="market-data"
                label={extras("updateQuotes")}
                icon={<RefreshCw aria-hidden="true" />}
                size="sm"
              />
            )
          }
        >
          <TableFrame label={t("portfolio")}>
            <table className="data-table data-table-stack sm:min-w-[46rem]">
              <caption className="sr-only">{t("portfolio")}</caption>
              <thead>
                <tr>
                  <th scope="col">{t("asset")}</th>
                  <th scope="col" className="num">
                    {t("quantity")}
                  </th>
                  <th scope="col" className="num">
                    {t("lastPrice")}
                  </th>
                  <th scope="col" className="num">
                    {t("marketValue")}
                  </th>
                  <th scope="col" className="num">
                    {t("knownCost")}
                  </th>
                  <th scope="col" className="num">
                    {t("unrealized")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {view.holdings.map((h) => (
                  <tr key={h.assetId}>
                    <th scope="row">
                      <Link
                        className="inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-0"
                        href={`/app/investments/assets/${h.assetId}`}
                      >
                        {asset(h.assetId).name}
                      </Link>
                      <span className="block text-xs font-normal text-muted-foreground">
                        {asset(h.assetId).ticker ?? t("noTicker")} ·{" "}
                        {t(`class_${asset(h.assetId).assetClass}`)}
                      </span>
                    </th>
                    <td className="num" data-label={t("quantity")}>
                      <DecimalValue value={h.quantity} />
                    </td>
                    <td className="num" data-label={t("lastPrice")}>
                      <div>
                        <MoneyValue value={h.price?.value ?? null} />
                        {h.price ? (
                          <span className="block text-xs text-muted-foreground">
                            {day(h.price.date)} ·{" "}
                            {t(`nature_${h.price.nature as "close"}`)}
                            {h.priceStale ? ` · ${t("stale")}` : ""}
                          </span>
                        ) : (
                          <Link
                            href={`/app/investments/assets/${h.assetId}`}
                            className="mt-0.5 inline-flex min-h-11 items-center pointer-fine:min-h-6"
                          >
                            <Badge tone="warning">{t("noPrice")}</Badge>
                          </Link>
                        )}
                      </div>
                    </td>
                    <td className="num" data-label={t("marketValue")}>
                      <MoneyValue value={h.value} />
                    </td>
                    <td className="num" data-label={t("knownCost")}>
                      <MoneyValue value={h.knownCost} />
                    </td>
                    <td className="num" data-label={t("unrealized")}>
                      <MoneyValue value={h.unrealized} tone="auto" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        </Panel>
      )}
      {unheld.length > 0 && (
        <Section title={t("assets")} description={t("assetsWithoutPosition")}>
          <ul className="flex flex-wrap gap-1.5">
            {unheld.map((a) => (
              <li key={a.id} className="min-w-0 max-w-full">
                <Link
                  className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-lg border border-divider bg-card px-2.5 text-[13px] font-medium hover:bg-subtle pointer-fine:min-h-8"
                  href={`/app/investments/assets/${a.id}`}
                >
                  <span className="min-w-0 truncate">{a.name}</span>
                  <span className="shrink-0 text-xs font-normal text-muted-foreground">
                    {a.ticker ? `${a.ticker} · ` : ""}
                    {t(`class_${a.assetClass}`)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
