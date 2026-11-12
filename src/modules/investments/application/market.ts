import { z } from "zod";
import {
  ApplicationFailure,
  type AccessContext,
  type IdentityAccess,
} from "@/modules/access/application/access";
import { todayInBrazil } from "@/lib/brazil-date";
import type {
  MarketHistoryView,
  MarketQuoteView,
  MarketSearchView,
  MarketUnavailableReason,
} from "@/modules/market-data/application/market-data";
import type { MarketTicker } from "@/modules/connectors/ports";
import { positionsAt } from "../domain/performance";
import {
  qty,
  type Asset,
  type AssetKind,
  type Quote,
} from "../domain/portfolio";
import type { InvestmentsRepository, InvestmentsRuntime } from "./investments";
import { quoteDetailsSchema } from "../contracts/validation";

/** The shared, tenant-free market reads this use case depends on. */
export interface MarketReader {
  readonly source: string;
  readonly configured: boolean;
  quote(symbol: string): Promise<MarketQuoteView>;
  history(symbol: string): Promise<MarketHistoryView>;
  search(query: string): Promise<MarketSearchView>;
}
interface MarketInvestmentsRepository extends InvestmentsRepository {
  activeTickerIds(
    context: AccessContext,
    tickers: readonly string[],
  ): Promise<ReadonlyMap<string, string>>;
}
/** The registration choice a provider's category points to. Listed funds are the only funds it lists. */
const kindOfCategory: Record<MarketTicker["category"], AssetKind> = {
  stock: "stock",
  unit: "unit",
  fii: "fii",
  etf: "etf",
  bdr: "bdr",
  fund: "fund-listed",
  other: "other-listed",
};
const searchSchema = z.string().trim().min(2).max(40);
export type MarketIneligibility = "no-ticker" | "not-listed" | "crypto";
/** Only listed instruments with a ticker have a public quote to look up. */
export function marketIneligibility(asset: Asset): MarketIneligibility | null {
  if (!asset.ticker) return "no-ticker";
  if (asset.assetClass === "crypto") return "crypto";
  if (!asset.listed) return "not-listed";
  return null;
}
/**
 * The person's quote a market price would become: its day on the B3 calendar, and "close" only once
 * that day is over. Null when the price cannot be one of this asset's quotes.
 */
export function quoteCandidate(
  asset: Asset,
  view: MarketQuoteView,
  today: string,
): Omit<Quote, "id" | "version"> | null {
  if (view.status !== "found" || view.quote.currency !== asset.currency)
    return null;
  const date = todayInBrazil(new Date(view.quote.marketTime));
  const parsed = quoteDetailsSchema.safeParse({
    assetId: asset.id,
    date,
    price: view.quote.price,
    nature: date < today ? "close" : "delayed",
    source: view.source,
  });
  return parsed.success && date <= today ? parsed.data : null;
}

export type QuoteRecordOutcome =
  | "recorded"
  /** A quote for that day already exists; the person's figure wins and is never overwritten. */
  | "kept"
  | "not-found"
  | "unavailable";
export interface QuoteRecordItem {
  assetId: string;
  outcome: QuoteRecordOutcome;
  date: string | null;
  failure: MarketUnavailableReason | null;
}
const recordSchema = z
  .object({
    assetIds: z.array(z.string().uuid()).min(1).max(50).optional(),
  })
  .strict();
/** Bound on one request: the free plan answers one ticker at a time. */
const bulkLimit = 50;

/**
 * Market context for the person's investments. Reads the shared cache with a symbol only; the
 * person's quantities, costs and identity never leave this use case. Market figures become part
 * of the portfolio only as quotes the person asks to record, with date, nature and source.
 */
export class InvestmentMarket {
  constructor(
    private readonly access: IdentityAccess,
    private readonly repository: MarketInvestmentsRepository,
    private readonly market: MarketReader,
    private readonly runtime: Pick<InvestmentsRuntime, "id" | "today">,
  ) {}
  async status(session: string | undefined) {
    await this.access.authorize(session, "investments:read");
    return { source: this.market.source, configured: this.market.configured };
  }
  /**
   * Exchange tickers matching what the person typed, each with the registration kind it implies
   * and, when the person already registered that ticker, the asset it belongs to. Only the typed
   * text reaches the shared cache and the provider.
   */
  async searchTickers(session: string | undefined, query: unknown) {
    const context = await this.access.authorize(session, "investments:read");
    const parsed = searchSchema.safeParse(query);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    const view = await this.market.search(parsed.data);
    if (view.status !== "found")
      return { status: view.status, failure: view.failure, tickers: [] };
    const assetIds = view.tickers.length
      ? await this.repository.activeTickerIds(
          context,
          view.tickers.map(({ symbol }) => symbol),
        )
      : new Map<string, string>();
    return {
      status: view.status,
      failure: null,
      tickers: view.tickers.map((ticker) => ({
        symbol: ticker.symbol,
        name: ticker.name,
        kind: kindOfCategory[ticker.category],
        assetId: assetIds.get(ticker.symbol) ?? null,
      })),
    };
  }
  async asset(session: string | undefined, assetId: string) {
    const view = await this.assetQuote(session, assetId);
    if (!view.eligible) return view;
    return { ...view, history: await this.market.history(view.symbol) };
  }
  async assetQuote(session: string | undefined, assetId: string) {
    const context = await this.access.authorize(session, "investments:read");
    const state = await this.repository.read(context);
    const asset = state.assets.find((a) => a.id === assetId);
    if (!asset) throw new ApplicationFailure("notFound");
    const base = {
      assetId,
      source: this.market.source,
      configured: this.market.configured,
    };
    const ineligible = marketIneligibility(asset);
    if (ineligible)
      return { ...base, eligible: false as const, reason: ineligible };
    const symbol = asset.ticker!;
    const quote = await this.market.quote(symbol);
    const today = this.runtime.today();
    const candidate = quoteCandidate(asset, quote, today);
    const existing = candidate
      ? state.quotes.find(
          (q) => q.assetId === assetId && q.date === candidate.date,
        )
      : undefined;
    return {
      ...base,
      eligible: true as const,
      symbol,
      quote,
      today,
      /** What recording would store, or why it would keep the person's own quote. */
      candidate: candidate && {
        date: candidate.date,
        nature: candidate.nature,
        price: candidate.price,
        existing: existing
          ? {
              price: existing.price,
              source: existing.source,
              nature: existing.nature,
            }
          : null,
      },
    };
  }
  /**
   * Records the latest market price of the given assets, or of every eligible asset with an open
   * position today, as the person's quote. A day that already has a quote keeps it.
   */
  async recordQuotes(session: string | undefined, input: unknown) {
    const context = await this.access.authorize(session, "investments:write");
    const parsed = recordSchema.safeParse(input);
    if (!parsed.success) throw new ApplicationFailure("invalid");
    if (!this.market.configured)
      throw new ApplicationFailure("serviceUnavailable");
    const today = this.runtime.today();
    // Each grant serves one operation: reading the targets needs its own read authorization.
    const state = await this.repository.read(
      await this.access.authorize(session, "investments:read"),
    );
    const active = state.assets.filter((a) => !a.archived);
    let targets: Asset[];
    if (parsed.data.assetIds) {
      const ids = [...new Set(parsed.data.assetIds)];
      targets = ids.map((id) => {
        const asset = active.find((a) => a.id === id);
        if (!asset) throw new ApplicationFailure("notFound");
        if (marketIneligibility(asset)) throw new ApplicationFailure("invalid");
        return asset;
      });
    } else {
      const held = new Set(
        positionsAt(state.declarations, state.operations, state.events, today)
          .declarations.filter((d) => qty(d.quantity).gt(0))
          .map((d) => d.assetId),
      );
      targets = active
        .filter((a) => held.has(a.id) && !marketIneligibility(a))
        .slice(0, bulkLimit);
    }
    // One symbol after another: the plan limits simultaneous requests, and the cache absorbs repeats.
    const looked: {
      asset: Asset;
      view: MarketQuoteView;
    }[] = [];
    for (const asset of targets)
      looked.push({ asset, view: await this.market.quote(asset.ticker!) });
    const items = await this.repository.change(context, (current) => {
      return looked.map(({ asset, view }): QuoteRecordItem => {
        if (view.status !== "found")
          return {
            assetId: asset.id,
            outcome: view.status === "not-found" ? "not-found" : "unavailable",
            date: null,
            failure: view.status === "unavailable" ? view.failure : null,
          };
        const candidate = quoteCandidate(asset, view, today);
        if (!candidate)
          return {
            assetId: asset.id,
            outcome: "unavailable",
            date: null,
            failure: "invalid-response",
          };
        if (!current.assets.some((a) => a.id === asset.id))
          throw new ApplicationFailure("notFound");
        if (
          current.quotes.some(
            (q) => q.assetId === asset.id && q.date === candidate.date,
          )
        )
          return {
            assetId: asset.id,
            outcome: "kept",
            date: candidate.date,
            failure: null,
          };
        if (current.quotes.length >= 20000)
          throw new ApplicationFailure("capacity");
        current.quotes.push({
          ...candidate,
          id: this.runtime.id(),
          version: 0,
        });
        return {
          assetId: asset.id,
          outcome: "recorded",
          date: candidate.date,
          failure: null,
        };
      });
    });
    const count = (outcome: QuoteRecordOutcome) =>
      items.filter((item) => item.outcome === outcome).length;
    return {
      items,
      counts: {
        recorded: count("recorded"),
        kept: count("kept"),
        notFound: count("not-found"),
        unavailable: count("unavailable"),
      },
    };
  }
}
