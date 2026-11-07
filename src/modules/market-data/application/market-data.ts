import { ApplicationFailure } from "@/modules/access/application/access";
import {
  MarketDataFailure,
  type MarketDailyPrice,
  type MarketDataConnector,
  type MarketDataFailureCode,
  type MarketQuote,
  type MarketTicker,
} from "@/modules/connectors/ports";
import type { MarketArchive, MarketFastCache, MarketLookup } from "./ports";

/** Why a figure could not be refreshed. Shown as a closed reason, never as a vendor message. */
export type MarketUnavailableReason = MarketDataFailureCode | "not-configured";
export type MarketQuoteView =
  | {
      status: "found";
      source: string;
      quote: MarketQuote;
      fetchedAt: string;
      /** Older than the freshness window: kept because the refresh failed or was held back. */
      stale: boolean;
      failure: MarketUnavailableReason | null;
    }
  | { status: "not-found"; source: string; checkedAt: string }
  | { status: "unavailable"; source: string; failure: MarketUnavailableReason };
export type MarketHistoryView =
  | {
      status: "found";
      source: string;
      prices: MarketDailyPrice[];
      /** Last time the provider answered for this series. */
      checkedAt: string;
      stale: boolean;
      failure: MarketUnavailableReason | null;
    }
  | { status: "not-found"; source: string; checkedAt: string }
  | { status: "unavailable"; source: string; failure: MarketUnavailableReason };

export type MarketSearchView =
  | { status: "found"; source: string; tickers: MarketTicker[] }
  | { status: "unavailable"; source: string; failure: MarketUnavailableReason };
/** Letters, digits and the separators of company names; at least two characters. */
export const marketSearchQuery = /^[\p{L}\p{N}][\p{L}\p{N} .&-]{1,39}$/u;

/**
 * Freshness by kind of data, matched to what the provider can deliver. A quote is delayed by the
 * plan (about 30 minutes on the free one): asking again sooner returns the same figure. Closed
 * sessions do not change, so the daily series is refreshed at most twice a day.
 */
export interface MarketCachePolicy {
  quoteSeconds: number;
  historySeconds: number;
  notFoundSeconds: number;
  /** Wait imposed when the provider limits us without saying for how long. */
  cooldownSeconds: number;
  lockMs: number;
  /** How long a caller waits for another process already asking the provider. */
  waitMs: number;
}
export const defaultMarketCachePolicy: MarketCachePolicy = {
  quoteSeconds: 30 * 60,
  historySeconds: 12 * 60 * 60,
  notFoundSeconds: 24 * 60 * 60,
  cooldownSeconds: 60,
  lockMs: 15_000,
  waitMs: 4_000,
};
export const marketSymbol = /^[A-Z0-9]{3,12}$/u;
/** Relative change above which an overlapping session means the provider re-adjusted the series. */
const revisionTolerance = 0.001;

type Cached<T> = T & { status: "found" | "not-found" };
const failureOf = (error: unknown): MarketUnavailableReason => {
  if (error instanceof MarketDataFailure) return error.code;
  if (
    error instanceof ApplicationFailure &&
    error.code === "serviceUnavailable"
  )
    return "not-configured";
  throw error;
};

/**
 * Public market data read through two caches, in order: the fast cache, the durable archive and
 * only then the provider. Shared by every tenant on purpose: the same symbol is asked once for the
 * whole installation. Concurrent requests for one key share a single provider call, inside the
 * process and, through the fast cache's lock, across processes.
 */
export class MarketData {
  private readonly inflight = new Map<string, Promise<unknown>>();
  private cooldownUntil = 0;
  constructor(
    private readonly provider: MarketDataConnector,
    private readonly archive: MarketArchive,
    private readonly cache: MarketFastCache,
    private readonly policy: MarketCachePolicy = defaultMarketCachePolicy,
    private readonly clock: () => Date = () => new Date(),
    private readonly sleep: (ms: number) => Promise<void> = (ms) =>
      new Promise((done) => setTimeout(done, ms)),
  ) {}
  get source() {
    return this.provider.source;
  }
  get configured() {
    return this.provider.configured;
  }
  private key(kind: string, symbol: string) {
    return `market:v1:${this.provider.source}:${kind}:${symbol}`;
  }
  private now() {
    return this.clock().getTime();
  }
  /** The fast cache is an optimization: any failure there reads as a miss. */
  private async cached<T>(key: string): Promise<Cached<T> | null> {
    try {
      const value = await this.cache.get(key);
      return value ? (JSON.parse(value) as Cached<T>) : null;
    } catch {
      return null;
    }
  }
  private async remember(key: string, value: unknown, seconds: number) {
    if (seconds < 1) return;
    try {
      await this.cache.set(key, JSON.stringify(value), Math.floor(seconds));
    } catch {
      /* A later reader falls back to the archive. */
    }
  }
  /** Seconds left before a lookup made at `at` stops being usable; zero or less when expired. */
  private remaining(lookup: MarketLookup | null, found: number) {
    if (!lookup) return 0;
    const window =
      lookup.outcome === "found" ? found : this.policy.notFoundSeconds;
    return window - (this.now() - Date.parse(lookup.checkedAt)) / 1000;
  }
  private async coolingDown() {
    if (this.now() < this.cooldownUntil) return true;
    return !!(await this.cached(this.key("cooldown", "all")));
  }
  private async coolDown(error: unknown) {
    if (!(error instanceof MarketDataFailure) || error.code !== "rate-limited")
      return;
    const seconds = error.retryAfterSeconds ?? this.policy.cooldownSeconds;
    this.cooldownUntil = this.now() + seconds * 1000;
    await this.remember(
      this.key("cooldown", "all"),
      { status: "found" },
      seconds,
    );
  }
  /** One loader per key in this process; others await the same promise. */
  private shared<T>(key: string, load: () => Promise<T>): Promise<T> {
    const running = this.inflight.get(key) as Promise<T> | undefined;
    if (running) return running;
    const started = load().finally(() => this.inflight.delete(key));
    this.inflight.set(key, started);
    return started;
  }
  /**
   * Runs `fetch` holding the cross-process lock. When another process holds it, waits for its
   * result in the fast cache and then re-reads the archive before asking the provider itself.
   */
  private async exclusive<T>(
    key: string,
    reuse: () => Promise<T | null>,
    fetch: () => Promise<T>,
  ): Promise<T> {
    let token: string | null = null;
    let locked = false;
    try {
      token = await this.cache.lock(`${key}:lock`, this.policy.lockMs);
      locked = true;
    } catch {
      // Without the fast cache, the in-process sharing is the remaining protection.
    }
    if (locked && !token) {
      const deadline = this.now() + this.policy.waitMs;
      while (this.now() < deadline) {
        await this.sleep(200);
        if (await this.cached(key)) break;
      }
      const ready = await reuse();
      if (ready) return ready;
    }
    try {
      return await fetch();
    } finally {
      if (token) await this.cache.unlock(`${key}:lock`, token).catch(() => {});
    }
  }
  private checkSymbol(symbol: string) {
    if (!marketSymbol.test(symbol)) throw new ApplicationFailure("invalid");
  }

  async quote(symbol: string): Promise<MarketQuoteView> {
    this.checkSymbol(symbol);
    const source = this.provider.source;
    const key = this.key("quote", symbol);
    const hit = await this.cached<
      { quote: MarketQuote; fetchedAt: string } | { checkedAt: string }
    >(key);
    if (hit?.status === "found" && "quote" in hit)
      return { ...hit, status: "found", source, stale: false, failure: null };
    if (hit?.status === "not-found" && "checkedAt" in hit)
      return { status: "not-found", source, checkedAt: hit.checkedAt };
    return this.shared(key, () => this.loadQuote(symbol, key));
  }
  private async loadQuote(
    symbol: string,
    key: string,
  ): Promise<MarketQuoteView> {
    const source = this.provider.source;
    const fromArchive = async () => {
      const stored = await this.archive.quote(source, symbol);
      const left = this.remaining(stored.lookup, this.policy.quoteSeconds);
      if (left <= 0 || !stored.lookup) return { stored, view: null };
      const view: MarketQuoteView =
        stored.lookup.outcome === "found" && stored.quote && stored.fetchedAt
          ? {
              status: "found",
              source,
              quote: stored.quote,
              fetchedAt: stored.fetchedAt,
              stale: false,
              failure: null,
            }
          : {
              status: "not-found",
              source,
              checkedAt: stored.lookup.checkedAt,
            };
      await this.remember(
        key,
        view.status === "found"
          ? { status: "found", quote: view.quote, fetchedAt: view.fetchedAt }
          : view,
        left,
      );
      return { stored, view };
    };
    const first = await fromArchive();
    if (first.view) return first.view;
    const fallback = (
      stored: typeof first.stored,
      failure: MarketUnavailableReason,
    ): MarketQuoteView =>
      stored.quote && stored.fetchedAt
        ? {
            status: "found",
            source,
            quote: stored.quote,
            fetchedAt: stored.fetchedAt,
            stale: true,
            failure,
          }
        : { status: "unavailable", source, failure };
    if (!this.provider.configured)
      return fallback(first.stored, "not-configured");
    if (await this.coolingDown()) return fallback(first.stored, "rate-limited");
    return this.exclusive(
      key,
      async () => (await fromArchive()).view,
      async () => {
        const at = this.clock().toISOString();
        try {
          const quote = await this.provider.quote(symbol);
          await this.archive.saveQuote(source, symbol, quote, at);
          if (!quote) {
            await this.remember(
              key,
              { status: "not-found", checkedAt: at },
              this.policy.notFoundSeconds,
            );
            return { status: "not-found", source, checkedAt: at };
          }
          await this.remember(
            key,
            { status: "found", quote, fetchedAt: at },
            this.policy.quoteSeconds,
          );
          return {
            status: "found",
            source,
            quote,
            fetchedAt: at,
            stale: false,
            failure: null,
          };
        } catch (error) {
          const failure = failureOf(error);
          await this.coolDown(error);
          return fallback(first.stored, failure);
        }
      },
    );
  }

  /** Ticker search reads the latest complete shared catalog and never calls the provider. */
  async search(query: string): Promise<MarketSearchView> {
    const normal = query.trim().replace(/\s+/gu, " ").toUpperCase();
    if (!marketSearchQuery.test(normal))
      throw new ApplicationFailure("invalid");
    const stored = await this.archive.searchTickers(
      this.provider.source,
      normal,
      8,
    );
    if (!stored.source || !stored.checkedAt)
      return {
        status: "unavailable",
        source: this.provider.source,
        failure: "not-configured",
      };
    return {
      status: "found",
      source: stored.source,
      tickers: stored.tickers,
    };
  }

  async history(symbol: string): Promise<MarketHistoryView> {
    this.checkSymbol(symbol);
    const source = this.provider.source;
    const key = this.key("daily", symbol);
    const hit = await this.cached<
      { prices: MarketDailyPrice[]; checkedAt: string } | { checkedAt: string }
    >(key);
    if (hit?.status === "found" && "prices" in hit)
      return { ...hit, status: "found", source, stale: false, failure: null };
    if (hit?.status === "not-found")
      return { status: "not-found", source, checkedAt: hit.checkedAt };
    return this.shared(key, () => this.loadHistory(symbol, key));
  }
  private async loadHistory(
    symbol: string,
    key: string,
  ): Promise<MarketHistoryView> {
    const source = this.provider.source;
    const fromArchive = async () => {
      const stored = await this.archive.history(source, symbol);
      const left = this.remaining(stored.lookup, this.policy.historySeconds);
      if (left <= 0 || !stored.lookup) return { stored, view: null };
      // A symbol that disappeared keeps the sessions already stored.
      const view: MarketHistoryView = stored.prices.length
        ? {
            status: "found",
            source,
            prices: stored.prices,
            checkedAt: stored.lookup.checkedAt,
            stale: false,
            failure: null,
          }
        : { status: "not-found", source, checkedAt: stored.lookup.checkedAt };
      await this.remember(
        key,
        view.status === "found"
          ? {
              status: "found",
              prices: view.prices,
              checkedAt: view.checkedAt,
            }
          : view,
        left,
      );
      return { stored, view };
    };
    const first = await fromArchive();
    if (first.view) return first.view;
    const fallback = (
      stored: typeof first.stored,
      failure: MarketUnavailableReason,
    ): MarketHistoryView =>
      stored.prices.length && stored.lookup
        ? {
            status: "found",
            source,
            prices: stored.prices,
            checkedAt: stored.lookup.checkedAt,
            stale: true,
            failure,
          }
        : { status: "unavailable", source, failure };
    if (!this.provider.configured)
      return fallback(first.stored, "not-configured");
    if (await this.coolingDown()) return fallback(first.stored, "rate-limited");
    return this.exclusive(
      key,
      async () => (await fromArchive()).view,
      async () => {
        const at = this.clock().toISOString();
        try {
          const prices = await this.provider.dailyHistory(symbol);
          const restartAt = prices?.length
            ? revisedFrom(first.stored.prices, prices)
            : null;
          await this.archive.saveHistory(source, symbol, prices, at, restartAt);
          const after = await this.archive.history(source, symbol);
          const view: MarketHistoryView = after.prices.length
            ? {
                status: "found",
                source,
                prices: after.prices,
                checkedAt: at,
                stale: false,
                failure: null,
              }
            : { status: "not-found", source, checkedAt: at };
          await this.remember(
            key,
            view.status === "found"
              ? { status: "found", prices: view.prices, checkedAt: at }
              : view,
            view.status === "found"
              ? this.policy.historySeconds
              : this.policy.notFoundSeconds,
          );
          return view;
        } catch (error) {
          const failure = failureOf(error);
          await this.coolDown(error);
          return fallback(first.stored, failure);
        }
      },
    );
  }
}

/**
 * First session of the new answer when it disagrees with what is stored for the same days: the
 * provider re-adjusted its series (after a split, for instance). Older stored sessions are on the
 * previous scale and are no longer joined to the new ones.
 */
export function revisedFrom(
  stored: readonly MarketDailyPrice[],
  fresh: readonly MarketDailyPrice[],
) {
  const previous = new Map(stored.map((p) => [p.date, Number(p.close)]));
  const revised = fresh.some((p) => {
    const before = previous.get(p.date);
    return (
      before !== undefined &&
      Math.abs(Number(p.close) - before) / before > revisionTolerance
    );
  });
  return revised ? fresh[0]!.date : null;
}
