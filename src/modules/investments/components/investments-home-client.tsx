"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useInvestmentsHome } from "@/lib/entity-selectors";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { AssetForm } from "@/modules/investments/components/investment-forms";
import { PortfolioEvolutionChart } from "@/modules/investments/components/investment-charts";
import { PercentValue } from "@/modules/investments/components/values";
import { RecordMarketQuotesButton } from "@/modules/investments/components/market-panel";
import { RefreshCw, Upload } from "lucide-react";
import { BalanceIcon, InvestmentsIcon } from "@/components/icons";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { ShareBar, stepFill } from "@/components/financial/share-bar";
import { HelpPopover } from "@/components/ui/help-popover";
import { Masked } from "@/components/ui/meter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, Section } from "@/components/ui/panel";
import { ServiceUnavailableAction } from "@/components/ui/service-unavailable";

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
  const percent = (share: number) =>
    format.number(share / 100, {
      style: "percent",
      maximumFractionDigits: share < 1 ? 1 : 0,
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
  // On a phone they wait below the header, with their names: an icon alone says nothing.
  const shortcuts = (variant: "outline" | "text") => {
    const size = variant === "text" ? "sm" : "default";
    return (
      <>
        <Button asChild variant={variant} size={size}>
          <Link href="/app/investments/net-worth">
            <BalanceIcon aria-hidden="true" />
            {t("netWorthLink")}
          </Link>
        </Button>
        <Button asChild variant={variant} size={size}>
          <Link href="/app/imports/new?target=operations">
            <Upload aria-hidden="true" />
            {extras("importOperations")}
          </Link>
        </Button>
      </>
    );
  };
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
            <div className="flex gap-2 max-sm:hidden">
              {shortcuts("outline")}
            </div>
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
      <div className="-mx-2 -mt-1 mb-2 flex flex-wrap sm:hidden">
        {shortcuts("text")}
      </div>
      <section aria-label={t("portfolio")}>
        <Anchor>
          <AnchorFigure
            label={t("marketValue")}
            value={<MoneyValue value={view.total} />}
            aside={
              view.unrealized !== null && (
                <>
                  <MoneyValue value={view.unrealized} tone="auto" />{" "}
                  {extras("onCost")}
                </>
              )
            }
            help={t("unrealizedExplain")}
          >
            {view.allocation.length > 0 && (
              <div className="grid items-center gap-x-8 gap-y-2 lg:grid-cols-2">
                <ShareBar
                  className="mt-3 lg:mt-0"
                  size="lg"
                  parts={view.allocation.map((item, index) => ({
                    key: item.assetClass,
                    share: item.share,
                    fill: stepFill(index),
                  }))}
                />
                <Breakdown
                  items={view.allocation.map((item, index) => ({
                    key: item.assetClass,
                    label: (
                      <>
                        {t(`class_${item.assetClass as "fii"}`)}{" "}
                        <span className="text-muted-foreground tabular-nums">
                          <Masked>{percent(item.share)}</Masked>
                        </span>
                      </>
                    ),
                    value: <MoneyValue value={item.value} />,
                    fill: stepFill(index),
                  }))}
                />
              </div>
            )}
          </AnchorFigure>
        </Anchor>
        {view.partial && (
          <Notice tone="warning" className="mt-2">
            {t("partialNote", { count: view.withoutPriceCount })}
          </Notice>
        )}
      </section>
      <div className="mt-3 grid gap-3 lg:grid-cols-[7fr_5fr]">
        <PortfolioEvolutionChart points={series} />
        <Panel
          title={extras("totalResult")}
          description={extras("totalResultExplain")}
        >
          <p className="text-2xl leading-8 font-semibold tracking-[-0.01em]">
            <MoneyValue value={view.totalResult} tone="auto" />
          </p>
          {view.totalResult === null && (
            <p className="text-xs leading-4 text-muted-foreground">
              {extras("totalResultMissing")}
            </p>
          )}
          <dl className="mt-3 divide-y divide-divider border-t border-divider text-[13px] leading-5">
            {(
              [
                [
                  "realized",
                  extras("realizedSales"),
                  view.realized === null
                    ? extras("realizedMissing")
                    : extras("realizedHint"),
                  <MoneyValue
                    key="realized"
                    value={view.realized}
                    tone="auto"
                  />,
                ],
                [
                  "income",
                  extras("incomeIn", { year: view.date.slice(0, 4) }),
                  undefined,
                  <MoneyValue
                    key="income"
                    value={view.incomeReceived}
                    tone="auto"
                  />,
                ],
                [
                  "twr",
                  extras("twr"),
                  `${extras("twrExplain")} ${twrDetail}`,
                  <PercentValue
                    key="twr"
                    value={performance.twr}
                    tone="auto"
                  />,
                ],
                [
                  "xirr",
                  extras("xirr"),
                  `${extras("xirrExplain")} ${xirrDetail}`,
                  <PercentValue
                    key="xirr"
                    value={performance.xirr}
                    tone="auto"
                  />,
                ],
              ] as const
            ).map(([key, label, help, value]) => (
              <div
                key={key}
                className="flex min-h-9 items-center justify-between gap-3 py-1"
              >
                <dt className="flex items-center gap-1">
                  {label}
                  {help && <HelpPopover label={label}>{help}</HelpPopover>}
                </dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      </div>
      {view.holdings.length === 0 ? (
        <EmptyState
          className="mt-3"
          icon={InvestmentsIcon}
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
          <ul className="rows">
            {view.holdings.map((h) => {
              const { name, ticker, assetClass } = asset(h.assetId);
              return (
                <li
                  key={h.assetId}
                  className="relative px-4 py-2.5 text-[13px] leading-5 transition-colors hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-ring"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <Link
                      href={`/app/investments/assets/${h.assetId}`}
                      title={name}
                      className="min-w-0 truncate font-medium after:absolute after:inset-0 focus-visible:outline-none"
                    >
                      {name}
                    </Link>
                    {h.value === null ? (
                      <Badge tone="warning">{t("noPrice")}</Badge>
                    ) : (
                      <MoneyValue value={h.value} className="font-semibold" />
                    )}
                  </div>
                  <div className="flex items-baseline justify-between gap-3 text-xs">
                    <span className="flex min-w-0 items-center gap-2 text-muted-foreground">
                      <span className="truncate">
                        {ticker ?? t(`class_${assetClass}`)}
                      </span>
                      {h.price && h.priceStale && (
                        <Badge tone="warning">{t("stale")}</Badge>
                      )}
                    </span>
                    {h.unrealized !== null && (
                      <span className="shrink-0">
                        <MoneyValue value={h.unrealized} tone="auto" />{" "}
                        <span className="text-muted-foreground max-[22.4rem]:sr-only">
                          {extras("onCost")}
                        </span>
                      </span>
                    )}
                  </div>
                  {h.share !== null && (
                    <div className="mt-1 flex items-center gap-2.5 text-xs text-muted-foreground">
                      <ShareBar
                        size="sm"
                        parts={[{ key: h.assetId, share: h.share, fill: "2" }]}
                      />
                      <span className="w-9 shrink-0 text-end tabular-nums">
                        <span className="sr-only">{extras("weight")}: </span>
                        <Masked>{percent(h.share)}</Masked>
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
      {unheld.length > 0 && (
        <Section title={t("assets")} description={t("assetsWithoutPosition")}>
          <ul className="flex flex-wrap gap-1.5">
            {unheld.map((a) => (
              <li key={a.id} className="min-w-0 max-w-full">
                <Link
                  className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-control border border-divider bg-card px-2.5 text-[13px] font-medium hover:bg-subtle pointer-fine:min-h-8"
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
