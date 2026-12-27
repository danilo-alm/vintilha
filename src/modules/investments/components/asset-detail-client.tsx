"use client";

import Link from "next/link";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { ChevronRight, RefreshCw, Upload } from "lucide-react";
import { Anchor, AnchorFigure, Breakdown } from "@/components/financial/anchor";
import { HelpPopover } from "@/components/ui/help-popover";
import { useRecordDay } from "@/lib/use-day-month";
import { useId, useRef, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/disclosure";
import { FormDialog } from "@/components/ui/form-dialog";
import { Notice } from "@/components/ui/notice";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { ServiceUnavailableAction } from "@/components/ui/service-unavailable";
import { MoneyValue } from "@/modules/transactions/components/money-value";
import { ActionButton } from "@/components/forms/action-button";
import { MenuDialog } from "@/modules/planning/components/menu-dialog";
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
import {
  EmptyRecord,
  RecordRow,
} from "@/modules/investments/components/record-rows";
import { DecimalValue } from "@/modules/investments/components/values";
import { useAssetDetail } from "@/lib/entity-selectors";
import { cn } from "@/lib/utils";
import { incomeDefaults } from "@/modules/investments/domain/portfolio";
import type { assetDetailPage } from "@/modules/investments/read-models/investments";

type Page = ReturnType<typeof assetDetailPage>;
/** The record whose details are open, as it was when opened: it may be deleted from there. */
type Opened =
  | { kind: "operation"; record: Page["operations"][number] }
  | { kind: "quote"; record: Page["view"]["quotes"][number] }
  | { kind: "income"; record: Page["view"]["incomes"][number] };

/** Each block of records can take the focus, for when the line that opened a dialog is gone. */
const block = { "data-records": "", tabIndex: -1, className: "outline-none" };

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
  const [opened, setOpened] = useState<Opened | null>(null);
  const [quotesOpen, setQuotesOpen] = useState(false);
  const quotesId = useId();
  const returnTo = useRef<HTMLElement | null>(null);
  const open = (next: Opened) => (line: HTMLElement) => {
    returnTo.current = line.closest<HTMLElement>("[data-records]");
    setOpened(next);
  };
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
  const visibleQuotes = 12;
  const visibleIncomes = 3;
  const operationRow = (op: (typeof operations)[number]) => (
    <RecordRow
      key={op.id}
      onOpen={open({ kind: "operation", record: op })}
      title={
        <>
          <Badge>{extras(`op_${op.type}`)}</Badge>{" "}
          <DecimalValue value={op.quantity} />{" "}
          <span aria-hidden="true" className="text-muted-foreground">
            ×
          </span>{" "}
          <MoneyValue value={op.unitPrice} />
          {op.source === "import" && (
            <>
              {" "}
              <Badge>{extras("sourceImport")}</Badge>
            </>
          )}
        </>
      }
      value={
        <>
          <span className="text-xs text-muted-foreground">
            {extras(`total_${op.type}`)}
          </span>{" "}
          <span className="font-semibold">
            <MoneyValue value={op.total} />
          </span>
        </>
      }
      note={`${recordDay(op.date)} · ${nameOf(op.accountId)}`}
    />
  );
  const operationDetails = (op: (typeof operations)[number]) => (
    <>
      <p className="mb-2 flex flex-wrap items-center gap-x-3 text-[13px] leading-5 text-muted-foreground">
        <span>
          {extras(`total_${op.type}`)}{" "}
          <span className="font-semibold text-foreground">
            <MoneyValue value={op.total} />
          </span>
        </span>
        {op.cashEntryId && (
          <Link
            href={`/app/transactions/${op.cashEntryId}`}
            className="inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-6"
          >
            {extras("cashEntry")}
          </Link>
        )}
      </p>
      <OperationForm
        assetId={asset.id}
        assetName={asset.ticker ?? asset.name}
        accounts={brokers}
        today={today}
        operation={op}
        quotes={quoteDays}
        marketEnabled={marketEnabled}
      />
      <div className="mt-2 flex justify-end">
        <DeleteRecord
          endpoint={`/api/investments/operations/${op.id}`}
          title={`${extras("deleteOperation")} · ${day(op.date)}`}
          description={
            op.cashEntryId
              ? `${extras("deleteOperationConfirm")} ${extras("cashStays")}`
              : extras("deleteOperationConfirm")
          }
          triggerLabel={extras("deleteOperation")}
          confirmLabel={extras("confirmDelete")}
          conflictMessage={extras("deleteOperationConflict")}
          reviewHref={reviewHref}
        />
      </div>
    </>
  );
  const quoteRow = (q: (typeof view.quotes)[number]) => (
    <RecordRow
      key={q.id}
      onOpen={open({ kind: "quote", record: q })}
      title={recordDay(q.date)}
      value={
        <span className="font-medium">
          <MoneyValue value={q.price} />
        </span>
      }
      note={`${t(`nature_${q.nature}`)}${q.source ? ` · ${sourceLabel(q.source)}` : ""}`}
    />
  );
  const lastQuote =
    view.quotes.find((q) => q.date <= today) ?? view.quotes[0] ?? null;
  const quotesExtra = crypto ? (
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
  );
  const quotesPanel = (
    <section aria-labelledby={quotesId}>
      <Card className="overflow-hidden">
        <div
          className={cn(
            "relative flex min-h-16 items-center gap-2 px-4 py-3",
            lastQuote && "transition-colors hover:bg-subtle/60",
          )}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <h2 className="min-w-0 text-[15px] leading-5 font-semibold">
                {lastQuote ? (
                  // The whole line opens the list; what else is on it stays above this button.
                  <button
                    type="button"
                    aria-expanded={quotesOpen}
                    aria-controls={quotesOpen ? `${quotesId}-list` : undefined}
                    onClick={() => setQuotesOpen((value) => !value)}
                    className="text-start after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring"
                  >
                    <span id={quotesId}>{t("quotes")}</span>{" "}
                    <span className="font-normal text-muted-foreground">
                      <span aria-hidden="true">· </span>
                      {view.quotes.length}
                    </span>
                  </button>
                ) : (
                  <span id={quotesId}>{t("quotes")}</span>
                )}
              </h2>
              <HelpPopover label={t("quotes")} className="relative">
                {crypto ? extras("cryptoNote") : t("quotesNote")}
              </HelpPopover>
            </div>
            <p className="text-[13px] leading-5 text-muted-foreground">
              {lastQuote
                ? extras.rich("lastQuote", {
                    price: () => <MoneyValue value={lastQuote.price} />,
                    date: recordDay(lastQuote.date),
                  })
                : marketT("noRecordedQuotes")}
            </p>
          </div>
          <div className="relative shrink-0">
            <FormDialog
              title={t("addQuote")}
              triggerLabel={t("addQuote")}
              triggerShort={extras("addShort")}
              triggerVariant="text"
              triggerSize="sm"
            >
              <QuoteForm assetId={asset.id} today={today} />
            </FormDialog>
          </div>
          {lastQuote && (
            <ChevronRight
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform",
                quotesOpen && "rotate-90",
              )}
            />
          )}
        </div>
        {quotesExtra && (quotesOpen || !lastQuote) && (
          <div className="px-4 pb-3">{quotesExtra}</div>
        )}
        {quotesOpen && lastQuote && (
          <div id={`${quotesId}-list`} className="row-line">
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
          </div>
        )}
      </Card>
    </section>
  );
  type IncomeItem = (typeof view.incomes)[number];
  const basisDiffers = ({ positionOnRightsDate, view: v }: IncomeItem) =>
    positionOnRightsDate !== null &&
    v.basis !== null &&
    positionOnRightsDate !== v.basis;
  const incomeRow = (item: IncomeItem) => {
    const { income, view: v, positionOnRightsDate, ledgerEntryId } = item;
    const near = ledgerEntryId ? [] : (creditSuggestions[income.id] ?? []);
    const differs = basisDiffers(item);
    return (
      <RecordRow
        key={income.id}
        onOpen={open({ kind: "income", record: item })}
        title={
          <>
            {t(`income_${income.kind}`)}{" "}
            <Badge tone={income.status === "received" ? "success" : "neutral"}>
              {t(`status_${income.status}`)}
            </Badge>
          </>
        }
        value={
          <span className="font-semibold">
            <MoneyValue value={v.total} />
          </span>
        }
        note={
          <>
            {recordDay(income.date)}
            {v.unitValue !== null && (
              <>
                {` · ${t("incomeUnit")}: `}
                <MoneyValue value={v.unitValue} />
              </>
            )}
          </>
        }
      >
        {(v.needsReview || differs || near.length > 0) && (
          <div className="space-y-1.5 px-4 pb-2.5">
            {v.needsReview && <Notice tone="danger">{t("needsReview")}</Notice>}
            {differs && (
              <Notice tone="warning">
                {t("basisDiffers", { declared: positionOnRightsDate! })}
              </Notice>
            )}
            {near.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {near.map((c) => (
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
                    reviewHref={reviewHref}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </RecordRow>
    );
  };
  const incomeDetails = ({ income, view: v, ledgerEntryId }: IncomeItem) => (
    <>
      <div className="mb-2 text-[13px] leading-5 text-muted-foreground">
        <p>
          <span className="font-semibold text-foreground">
            <MoneyValue value={v.total} />
          </span>
          {` · ${income.gross ? t("grossTag") : t("netTag")}`}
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
        {ledgerEntryId && (
          <Link
            className="inline-flex min-h-11 items-center font-medium text-primary hover:underline pointer-fine:min-h-6"
            href={`/app/transactions/${ledgerEntryId}`}
          >
            {t("linkedCredit")}
          </Link>
        )}
      </div>
      <IncomeForm
        assetId={asset.id}
        accounts={brokers}
        today={today}
        income={income}
      />
    </>
  );
  // What is open follows the changes made to it, and stays as it was while it is being deleted.
  const details = () => {
    if (opened?.kind === "operation") {
      const op =
        operations.find((item) => item.id === opened.record.id) ??
        opened.record;
      return {
        title: `${extras("editOperation")} · ${day(op.date)}`,
        body: operationDetails(op),
      };
    }
    if (opened?.kind === "quote") {
      const quote =
        view.quotes.find((item) => item.id === opened.record.id) ??
        opened.record;
      return {
        title: `${t("editQuote")} · ${day(quote.date)}`,
        body: (
          <QuoteForm
            assetId={asset.id}
            today={today}
            quote={quote}
            marketSource={market.source}
          />
        ),
      };
    }
    if (opened?.kind === "income") {
      const item =
        view.incomes.find(
          ({ income }) => income.id === opened.record.income.id,
        ) ?? opened.record;
      return {
        title: `${t("editIncome")} · ${day(item.income.date)}`,
        body: incomeDetails(item),
      };
    }
    return null;
  };
  const shown = details();
  const hiddenIncomes = view.incomes.slice(visibleIncomes);
  const declareAction = (compact: boolean) => (
    <FormDialog
      title={t("declarePosition")}
      triggerLabel={t("declarePosition")}
      {...(compact
        ? {
            triggerShort: extras("enterShort"),
            triggerVariant: "text",
            triggerSize: "sm",
          }
        : { triggerVariant: "soft" })}
    >
      {brokers.length === 0 ? (
        <Notice>{t("needBroker")}</Notice>
      ) : (
        <DeclarationForm assetId={asset.id} accounts={brokers} today={today} />
      )}
    </FormDialog>
  );
  const eventAction = (compact: boolean) => (
    <FormDialog
      title={extras("addEvent")}
      triggerLabel={extras("addEvent")}
      description={extras("eventFormNote")}
      {...(compact
        ? {
            triggerShort: extras("recordShort"),
            triggerVariant: "text",
            triggerSize: "sm",
          }
        : { triggerVariant: "soft" })}
    >
      <EventForm assetId={asset.id} />
    </FormDialog>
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
            {asset.archived && <Badge>{extras("archivedOne")}</Badge>}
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
                    key: "averagePrice",
                    label: (
                      <Labelled
                        label={t("averagePrice")}
                        help={t("averagePriceHint")}
                      />
                    ),
                    value: <MoneyValue value={holding?.averagePrice ?? null} />,
                  },
                ]}
              />
              <Disclosure className="mt-1.5" summary={extras("itemDetails")}>
                <Breakdown
                  items={[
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
              </Disclosure>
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
          <div {...block}>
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
          </div>
          {view.declarations.length > 0 && (
            <Panel
              flush
              title={t("positions")}
              description={t("positionsNote")}
              actions={declareAction(false)}
            >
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
            </Panel>
          )}
        </div>
        <div className="min-w-0 space-y-3">
          <div {...block}>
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
                <>
                  <ul className="rows">
                    {view.incomes.slice(0, visibleIncomes).map(incomeRow)}
                  </ul>
                  {hiddenIncomes.length > 0 && (
                    <Disclosure
                      className="row-line px-4 py-1"
                      // What needs a correction is never left behind a closed list.
                      open={hiddenIncomes.some(
                        (item) => item.view.needsReview || basisDiffers(item),
                      )}
                      summary={extras("showAllIncomes", {
                        count: hiddenIncomes.length,
                      })}
                    >
                      <ul className="-mx-4 rows">
                        {hiddenIncomes.map(incomeRow)}
                      </ul>
                    </Disclosure>
                  )}
                </>
              )}
            </Panel>
          </div>
          <div {...block}>{quotesPanel}</div>
          {events.length > 0 && (
            <Panel
              flush
              title={extras("events")}
              description={extras("eventsNote")}
              actions={eventAction(false)}
            >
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
            </Panel>
          )}
          {(!marketHero ||
            view.declarations.length === 0 ||
            events.length === 0) && (
            <Card className="rows">
              {!marketHero && (
                <MarketIneligibleNote reason={ineligible ?? "not-configured"} />
              )}
              {view.declarations.length === 0 && (
                <EmptyRecord
                  title={t("positions")}
                  help={t("positionsNote")}
                  note={t("noPositions")}
                  action={declareAction(true)}
                />
              )}
              {events.length === 0 && (
                <EmptyRecord
                  title={extras("events")}
                  help={extras("eventsNote")}
                  note={extras("noEvents")}
                  action={eventAction(true)}
                />
              )}
            </Card>
          )}
        </div>
      </div>
      <Card className="mt-3 flex min-h-16 items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <p className="min-w-0 text-sm leading-5 text-muted-foreground">
          {extras(asset.archived ? "restoreNote" : "archiveNote")}
        </p>
        <ActionButton
          endpoint={`/api/investments/assets/${asset.id}`}
          body={{
            action: "archive",
            version: asset.version,
            archived: !asset.archived,
          }}
          label={t(asset.archived ? "restore" : "archive")}
          variant="text"
          reviewHref={reviewHref}
        />
      </Card>
      {opened && shown && (
        <MenuDialog
          key={`${opened.kind}-${"income" in opened.record ? opened.record.income.id : opened.record.id}`}
          title={shown.title}
          size="lg"
          fallbackFocus={returnTo}
          onClose={() => setOpened(null)}
        >
          {shown.body}
        </MenuDialog>
      )}
    </>
  );
}
