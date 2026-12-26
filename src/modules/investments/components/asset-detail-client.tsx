"use client";

import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { RefreshCw, Upload } from "lucide-react";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { HelpPopover } from "@/components/ui/help-popover";
import { useRecordDay } from "@/lib/use-day-month";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { ServiceUnavailableAction } from "@/components/ui/service-unavailable";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { ActionButton } from "@/components/forms/action-button";
import {
  AssetForm,
  DeclarationForm,
  EventForm,
  IncomeForm,
  OperationForm,
  QuoteForm,
} from "@/modules/investments/components/investment-forms";
import { DeleteRecord } from "@/modules/investments/components/delete-record";
import {
  MarketIneligibleNote,
  MarketPanel,
} from "@/modules/investments/components/market-panel";
import { quoteSourceLabel } from "@/modules/investments/components/market-windows";
import {
  eventEffectKey,
  formatDecimal,
} from "@/modules/investments/components/format-decimal";
import { DecimalValue } from "@/modules/investments/components/values";
import { useAssetDetail } from "@/lib/entity-selectors";
import { incomeDefaults } from "@/modules/investments/domain/portfolio";

const isZero = (value: string) => /^-?0+(\.0+)?$/.test(value);

function Labelled({ label, help }: { label: string; help: ReactNode }) {
  return (
    <span className="flex items-center gap-1">
      {label}
      <HelpPopover label={label}>{help}</HelpPopover>
    </span>
  );
}

export function AssetDetailClient({
  id,
  skeleton,
  market,
}: {
  id: string;
  skeleton: ReactNode;
  /** The market data source, a server setting. */
  market: { configured: boolean; source: string };
}) {
  const t = useTranslations("Investments");
  const recordDay = useRecordDay();
  const extras = useTranslations("InvestmentsExtras");
  const marketT = useTranslations("InvestmentsMarket");
  const locale = useLocale();
  const format = useFormatter();
  const day = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), {
      dateStyle: "medium",
      timeZone: "UTC",
    });
  const query = useAssetDetail(id);
  if (query.error || query.data?.missing)
    return (
      <>
        <PageHeader title={t("title")} />
        <Notice tone="danger" role="alert">
          {extras("loadError")}{" "}
          <button
            type="button"
            className="font-medium underline underline-offset-2"
            onClick={query.retry}
          >
            {extras("retry")}
          </button>
        </Notice>
      </>
    );
  if (!query.data || query.data.missing) return skeleton;
  const {
    view,
    operations,
    events,
    brokers,
    accountNames,
    holding,
    realized,
    ineligible,
    creditSuggestions,
    cashAccounts,
    today,
  } = query.data.page;
  const nameOf = (accountId: string) => accountNames[accountId] ?? "";
  const { asset } = view;
  const crypto = asset.assetClass === "crypto";
  // The operation form suggests the market price and warns, before saving, about a day that
  // already has a quote; only dates, prices and natures go to the client.
  const marketEnabled = market.configured && !ineligible && !asset.archived;
  // An asset with a public price leads with it; otherwise a compact note gives the next step.
  const marketHero = market.configured && !ineligible;
  const quoteDays = view.quotes.map((q) => ({
    date: q.date,
    price: q.price,
    nature: q.nature,
  }));
  const reviewHref = `/app/investments/assets/${asset.id}`;
  // Reserved provenance ids read as names; what the person typed stays as typed.
  const sourceLabel = (source: string) =>
    quoteSourceLabel(source, market.source, {
      market: marketT("sourceMarket"),
      operation: marketT("sourceOperation"),
      connection: marketT("sourceConnection"),
    });
  const visibleOperations = 8;
  const visibleQuotes = 5;
  const operationRow = (op: (typeof operations)[number]) => (
    <li key={op.id} className="px-4 py-2.5 text-[13px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 font-medium">
          <Badge>{extras(`op_${op.type}`)}</Badge>
          <DecimalValue value={op.quantity} />
          <span aria-hidden="true" className="text-muted-foreground">
            ×
          </span>
          <MoneyValue value={op.unitPrice} />
          {op.source === "import" && <Badge>{extras("sourceImport")}</Badge>}
        </p>
        <p>
          <span className="text-xs text-muted-foreground">
            {extras(`total_${op.type}`)}{" "}
          </span>
          <span className="font-semibold">
            <MoneyValue value={op.total} />
          </span>
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p className="max-w-full min-w-0 truncate text-xs leading-4 text-muted-foreground">
          {recordDay(op.date)} · {nameOf(op.accountId)}
          {!isZero(op.costs) && (
            <>
              {` · ${extras("costsLabel")} `}
              <MoneyValue value={op.costs} />
            </>
          )}
          {op.cashEntryId && (
            <>
              {" · "}
              <Link
                href={`/app/transactions/${op.cashEntryId}`}
                className="font-medium text-primary hover:underline"
              >
                {extras("cashEntry")}
              </Link>
            </>
          )}
        </p>
        <div className="-me-2 ms-auto flex items-center gap-0.5">
          <FormDialog
            title={`${extras("editOperation")} · ${day(op.date)}`}
            triggerLabel={extras("edit")}
            triggerVariant="ghost"
            triggerIcon="pencil"
            description={extras("operationFormNote")}
          >
            <OperationForm
              assetId={asset.id}
              assetName={asset.ticker ?? asset.name}
              accounts={brokers}
              today={today}
              operation={op}
              quotes={quoteDays}
              marketEnabled={marketEnabled}
            />
          </FormDialog>
          <DeleteRecord
            endpoint={`/api/investments/operations/${op.id}`}
            title={`${extras("deleteOperation")} · ${day(op.date)}`}
            description={
              op.cashEntryId
                ? `${extras("deleteOperationConfirm")} ${extras("cashStays")}`
                : extras("deleteOperationConfirm")
            }
            triggerLabel={extras("delete")}
            confirmLabel={extras("confirmDelete")}
            conflictMessage={extras("deleteOperationConflict")}
            reviewHref={reviewHref}
          />
        </div>
      </div>
      {op.note && <p className="mt-0.5 text-xs">{op.note}</p>}
    </li>
  );
  const quoteRow = (q: (typeof view.quotes)[number]) => (
    <li
      key={q.id}
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2 text-[13px]"
    >
      <span className="max-w-full min-w-0 truncate">
        {recordDay(q.date)}
        <span className="text-xs text-muted-foreground">
          {" "}
          · {t(`nature_${q.nature}`)}
          {q.source ? ` · ${sourceLabel(q.source)}` : ""}
        </span>
      </span>
      <div className="-me-2 ms-auto flex items-center gap-1">
        <span className="font-medium">
          <MoneyValue value={q.price} />
        </span>
        <FormDialog
          title={`${t("editQuote")} · ${day(q.date)}`}
          triggerLabel={t("editQuote")}
          triggerVariant="ghost"
          triggerIcon="pencil"
        >
          <QuoteForm
            assetId={asset.id}
            today={today}
            quote={q}
            marketSource={market.source}
          />
        </FormDialog>
      </div>
    </li>
  );
  const quotesPanel = (
    <Panel
      flush={view.quotes.length > 0}
      title={t("quotes")}
      description={crypto ? extras("cryptoNote") : t("quotesNote")}
      actions={
        <>
          {crypto ? (
            <Badge>{extras("cryptoQuoteSource")}</Badge>
          ) : (
            !market.configured && (
              <ServiceUnavailableAction
                service="market-data"
                label={extras("updateQuotes")}
                icon={<RefreshCw aria-hidden="true" />}
                size="sm"
              />
            )
          )}
          <FormDialog
            title={t("addQuote")}
            triggerLabel={t("addQuote")}
            triggerVariant="soft"
          >
            <QuoteForm assetId={asset.id} today={today} />
          </FormDialog>
        </>
      }
    >
      {view.quotes.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">
          {marketT("noRecordedQuotes")}
        </p>
      ) : (
        <>
          <ul className="rows">
            {view.quotes.slice(0, visibleQuotes).map(quoteRow)}
          </ul>
          {view.quotes.length > visibleQuotes && (
            <Disclosure
              className="row-line px-4 py-1"
              summary={extras("showAllQuotes", {
                count: view.quotes.length - visibleQuotes,
              })}
            >
              <ul className="-mx-4 rows">
                {view.quotes.slice(visibleQuotes).map(quoteRow)}
              </ul>
            </Disclosure>
          )}
        </>
      )}
    </Panel>
  );
  return (
    <>
      <PageHeader
        back={{ href: "/app/investments", label: t("back") }}
        title={asset.name}
        meta={
          <>
            {asset.ticker && <Badge>{asset.ticker}</Badge>}
            <Badge>{t(`class_${asset.assetClass}`)}</Badge>
          </>
        }
        actions={
          <>
            <FormDialog
              title={extras("addOperation")}
              triggerLabel={extras("addOperation")}
              description={
                brokers.length === 0 ? undefined : extras("operationFormNote")
              }
            >
              {brokers.length === 0 ? (
                <Notice>{t("needBroker")}</Notice>
              ) : (
                <OperationForm
                  assetId={asset.id}
                  assetName={asset.ticker ?? asset.name}
                  accounts={brokers}
                  cashAccounts={cashAccounts}
                  today={today}
                  quotes={quoteDays}
                  marketEnabled={marketEnabled}
                />
              )}
            </FormDialog>
            <FormDialog
              title={t("editAsset")}
              triggerLabel={t("editAsset")}
              triggerVariant="outline"
              triggerIcon="pencil"
            >
              <AssetForm asset={asset} />
            </FormDialog>
            <ActionButton
              endpoint={`/api/investments/assets/${asset.id}`}
              body={{
                action: "archive",
                version: asset.version,
                archived: !asset.archived,
              }}
              label={t(asset.archived ? "restore" : "archive")}
              reviewHref={`/app/investments/assets/${asset.id}`}
            />
          </>
        }
      />
      {marketHero && (
        <MarketPanel
          key={asset.id}
          className="mb-3"
          assetId={asset.id}
          recordable={!asset.archived}
        />
      )}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <Anchor>
            <AnchorFigure
              label={t("marketValue")}
              value={<MoneyValue value={holding?.value ?? null} />}
              aside={
                holding &&
                holding.unrealized !== null && (
                  <>
                    <MoneyValue value={holding.unrealized} tone="auto" />{" "}
                    {extras("onCost")}
                  </>
                )
              }
              help={`${extras("currentPositionNote")} ${extras("declarationRule")}${holding && holding.unrealized === null ? ` ${extras("unrealizedMissing")}` : ""}`}
            >
              <Breakdown
                className="mt-2"
                items={[
                  {
                    key: "quantity",
                    label: (
                      <Labelled
                        label={t("quantity")}
                        help={
                          !holding
                            ? extras("quantityMissing")
                            : extras("quantityAccounts", {
                                count: holding.accounts.length,
                              })
                        }
                      />
                    ),
                    value: <DecimalValue value={holding?.quantity ?? "0"} />,
                  },
                  {
                    key: "lastPrice",
                    label: (
                      <Labelled
                        label={t("lastPrice")}
                        help={
                          holding?.price ? (
                            <>
                              {day(holding.price.date)}
                              {holding.priceStale ? ` · ${t("stale")}` : ""}
                              {holding.priceChange !== null && (
                                <span className="block">
                                  {extras("priceChangeSince", {
                                    date: day(holding.firstReference!.date),
                                  })}{" "}
                                  <MoneyValue value={holding.priceChange} />
                                </span>
                              )}
                            </>
                          ) : (
                            extras("priceMissing")
                          )
                        }
                      />
                    ),
                    value: <MoneyValue value={holding?.price?.value ?? null} />,
                  },
                  {
                    key: "knownCost",
                    label: (
                      <Labelled
                        label={t("knownCost")}
                        help={
                          holding && holding.knownCost === null
                            ? extras("costMissing")
                            : undefined
                        }
                      />
                    ),
                    value: <MoneyValue value={holding?.knownCost ?? null} />,
                  },
                  {
                    key: "averagePrice",
                    label: (
                      <Labelled
                        label={t("averagePrice")}
                        help={t("averagePriceHint")}
                      />
                    ),
                    value: <MoneyValue value={holding?.averagePrice ?? null} />,
                  },
                  {
                    key: "realized",
                    label: (
                      <Labelled
                        label={extras("realized")}
                        help={
                          realized === null
                            ? extras("realizedMissing")
                            : extras("realizedHint")
                        }
                      />
                    ),
                    value: <MoneyValue value={realized} />,
                  },
                ]}
              />
            </AnchorFigure>
            {holding && holding.accounts.length > 1 && (
              <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                {holding.accounts.map((a) => (
                  <li key={a.accountId}>
                    {nameOf(a.accountId)}: <DecimalValue value={a.quantity} />
                  </li>
                ))}
              </ul>
            )}
          </Anchor>
          <Panel
            flush={operations.length > 0}
            title={extras("operations")}
            description={extras("operationsNote")}
            actions={
              <Button asChild variant="ghost" size="sm">
                <Link href="/app/imports/new?target=operations">
                  <Upload aria-hidden="true" />
                  {extras("importOperations")}
                </Link>
              </Button>
            }
          >
            {operations.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                {extras("noOperations")}
              </p>
            ) : (
              <>
                <ul className="rows">
                  {operations.slice(0, visibleOperations).map(operationRow)}
                </ul>
                {operations.length > visibleOperations && (
                  <Disclosure
                    className="row-line px-4 py-1"
                    summary={extras("showAllOperations", {
                      count: operations.length - visibleOperations,
                    })}
                  >
                    <ul className="-mx-4 rows">
                      {operations.slice(visibleOperations).map(operationRow)}
                    </ul>
                  </Disclosure>
                )}
              </>
            )}
          </Panel>
          <Panel
            flush={view.declarations.length > 0}
            title={t("positions")}
            description={t("positionsNote")}
            actions={
              <FormDialog
                title={t("declarePosition")}
                triggerLabel={t("declarePosition")}
                triggerVariant="soft"
              >
                {brokers.length === 0 ? (
                  <Notice>{t("needBroker")}</Notice>
                ) : (
                  <DeclarationForm
                    assetId={asset.id}
                    accounts={brokers}
                    today={today}
                  />
                )}
              </FormDialog>
            }
          >
            {view.declarations.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                {t("noPositions")}
              </p>
            ) : (
              <ul className="rows">
                {view.declarations.map((d) => (
                  <li key={d.id} className="px-4 py-2.5 text-[13px]">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <p className="font-medium">
                        <DecimalValue value={d.quantity} />{" "}
                        <span className="font-normal text-muted-foreground">
                          · {nameOf(d.accountId)}
                        </span>
                      </p>
                      <span>
                        <span className="text-xs text-muted-foreground">
                          {t("costShort")}{" "}
                        </span>
                        <MoneyValue value={d.costTotal} />
                      </span>
                    </div>
                    <p className="text-xs leading-4 text-muted-foreground">
                      {day(d.effectiveDate)} · {t(`cause_${d.cause}`)} ·{" "}
                      {t("registeredOn", {
                        date: day(d.registeredAt.slice(0, 10)),
                      })}
                      {d.difference !== null && (
                        <>
                          {` · ${extras("differenceLabel")} `}
                          <DecimalValue value={d.difference} />
                        </>
                      )}
                    </p>
                    {d.note && <p className="mt-0.5 text-xs">{d.note}</p>}
                    <div className="mt-2 flex justify-end">
                      <FormDialog
                        title={`${t("reviseDeclaration")} · ${day(d.effectiveDate)}`}
                        triggerLabel={t("reviseDeclaration")}
                        triggerVariant="ghost"
                        triggerIcon="pencil"
                      >
                        <DeclarationForm
                          assetId={asset.id}
                          accounts={brokers}
                          today={today}
                          declaration={d}
                        />
                      </FormDialog>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
        <div className="min-w-0 space-y-3">
          {!marketHero && (
            <MarketIneligibleNote reason={ineligible ?? "not-configured"} />
          )}
          {quotesPanel}
          <Panel
            flush={events.length > 0}
            title={extras("events")}
            description={extras("eventsNote")}
            actions={
              <FormDialog
                title={extras("addEvent")}
                triggerLabel={extras("addEvent")}
                triggerVariant="soft"
                description={extras("eventFormNote")}
              >
                <EventForm assetId={asset.id} />
              </FormDialog>
            }
          >
            {events.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                {extras("noEvents")}
              </p>
            ) : (
              <ul className="rows">
                {events.map((event) => (
                  <li
                    key={event.id}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2.5 text-[13px]"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-medium">
                        <Badge>{extras(`event_${event.type}`)}</Badge>
                        {extras(eventEffectKey(event.factorFrom), {
                          from: formatDecimal(event.factorFrom, locale),
                          to: formatDecimal(event.factorTo, locale),
                        })}
                      </p>
                      <p className="mt-0.5 text-xs leading-4 text-muted-foreground">
                        {day(event.date)}
                        {event.note ? ` · ${event.note}` : ""}
                      </p>
                    </div>
                    <div className="-me-2 ms-auto">
                      <DeleteRecord
                        endpoint={`/api/investments/events/${event.id}`}
                        title={`${extras("deleteEvent")} · ${day(event.date)}`}
                        description={extras("deleteEventConfirm")}
                        triggerLabel={extras("delete")}
                        confirmLabel={extras("confirmDelete")}
                        reviewHref={reviewHref}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel
            flush={view.incomes.length > 0}
            title={t("incomes")}
            description={t("incomesNote")}
            actions={
              <FormDialog
                title={t("addIncome")}
                triggerLabel={t("addIncome")}
                triggerVariant="soft"
                size="lg"
              >
                <IncomeForm
                  assetId={asset.id}
                  accounts={brokers}
                  today={today}
                  defaults={incomeDefaults(
                    asset,
                    view.incomes.map(({ income }) => income),
                  )}
                />
              </FormDialog>
            }
          >
            {view.incomes.length === 0 ? (
              <p className="text-[13px] text-muted-foreground">
                {t("noIncomes")}
              </p>
            ) : (
              <ul className="rows">
                {view.incomes.map(
                  ({
                    income,
                    view: v,
                    positionOnRightsDate,
                    ledgerEntryId,
                  }) => {
                    const near = creditSuggestions[income.id] ?? [];
                    return (
                      <li key={income.id} className="px-4 py-2.5 text-[13px]">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                          <p className="flex flex-wrap items-center gap-1.5 font-medium">
                            {t(`income_${income.kind}`)}
                            <Badge
                              tone={
                                income.status === "received"
                                  ? "success"
                                  : "neutral"
                              }
                            >
                              {t(`status_${income.status}`)}
                            </Badge>
                          </p>
                          <span className="font-semibold">
                            <MoneyValue value={v.total} />
                          </span>
                        </div>
                        <p className="text-xs leading-4 text-muted-foreground">
                          {day(income.date)} ·{" "}
                          {income.gross ? t("grossTag") : t("netTag")}
                          {v.unitValue !== null && (
                            <>
                              {` · ${t("incomeUnit")}: `}
                              <MoneyValue value={v.unitValue} />
                            </>
                          )}
                          {v.basis && (
                            <>
                              {` · ${t("eligibleQuantity")}: `}
                              <DecimalValue value={v.basis} />
                              {` (${t(`basis_${income.quantityBasis ?? "declared"}`)})`}
                            </>
                          )}
                        </p>
                        {v.needsReview && (
                          <Notice tone="danger" className="mt-1.5">
                            {t("needsReview")}
                          </Notice>
                        )}
                        {positionOnRightsDate !== null &&
                          v.basis !== null &&
                          positionOnRightsDate !== v.basis && (
                            <Notice tone="warning" className="mt-1.5">
                              {t("basisDiffers", {
                                declared: positionOnRightsDate,
                              })}
                            </Notice>
                          )}
                        {ledgerEntryId ? (
                          <Link
                            className="inline-flex min-h-11 items-center text-xs font-medium text-primary hover:underline pointer-fine:min-h-6"
                            href={`/app/transactions/${ledgerEntryId}`}
                          >
                            {t("linkedCredit")}
                          </Link>
                        ) : (
                          near.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {near.slice(0, 3).map((c) => (
                                <ActionButton
                                  key={c.id}
                                  endpoint={`/api/investments/incomes/${income.id}`}
                                  body={{
                                    action: "link",
                                    version: income.version,
                                    entryId: c.id,
                                  }}
                                  label={t("linkCredit", {
                                    date: day(c.date),
                                    amount: c.amount,
                                  })}
                                  reviewHref={`/app/investments/assets/${asset.id}`}
                                />
                              ))}
                            </div>
                          )
                        )}
                        <div className="mt-2 flex justify-end">
                          <FormDialog
                            title={`${t("editIncome")} · ${day(income.date)}`}
                            triggerLabel={t("editIncome")}
                            triggerVariant="ghost"
                            triggerIcon="pencil"
                            size="lg"
                          >
                            <IncomeForm
                              assetId={asset.id}
                              accounts={brokers}
                              today={today}
                              income={income}
                            />
                          </FormDialog>
                        </div>
                      </li>
                    );
                  },
                )}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
