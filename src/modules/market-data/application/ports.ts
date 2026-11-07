import type {
  MarketDailyPrice,
  MarketDataFailureCode,
  MarketQuote,
  MarketTicker,
} from "@/modules/connectors/ports";

/**
 * Storage of public market data, shared by every person of the installation. Nothing here knows
 * a tenant: entries are keyed by source and symbol only, and carry no quantity, cost or owner.
 */

/** First layer: volatile and fast. Losing it costs a database read, never a wrong figure. */
export interface MarketFastCache {
  get(key: string): Promise<string | null>;
  /** Kept only while still fresh: a hit is always usable. */
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  /** Exclusive for `ttlMs`; returns the holder's token, or null when another holds it. */
  lock(key: string, ttlMs: number): Promise<string | null>;
  /** Releases only a lock still held with this token. */
  unlock(key: string, token: string): Promise<void>;
}

export interface MarketLookup {
  outcome: "found" | "not-found";
  checkedAt: string;
}
export interface StoredQuote {
  quote: MarketQuote | null;
  /** When the stored quote was fetched; it outlives a later "not found". */
  fetchedAt: string | null;
  lookup: MarketLookup | null;
}
export interface StoredHistory {
  prices: MarketDailyPrice[];
  lookup: MarketLookup | null;
}
export interface StoredTickerSearch {
  source: string | null;
  checkedAt: string | null;
  tickers: MarketTicker[];
}

/** Second layer: durable, so history fetched once is queried again without the provider. */
export interface MarketArchive {
  quote(source: string, symbol: string): Promise<StoredQuote>;
  /** Null records that the provider has no quote; a previous quote is kept, never erased. */
  saveQuote(
    source: string,
    symbol: string,
    quote: MarketQuote | null,
    at: string,
  ): Promise<void>;
  /** Sessions from the start of the current series, oldest first. */
  history(source: string, symbol: string): Promise<StoredHistory>;
  /**
   * Upserts the sessions answered and records the lookup. Null or an empty answer never removes
   * what is stored. `restartAt` starts a new series when the provider revised its adjustment.
   */
  saveHistory(
    source: string,
    symbol: string,
    prices: MarketDailyPrice[] | null,
    at: string,
    restartAt: string | null,
  ): Promise<void>;
  /** Searches the last complete shared listing snapshot; never contacts a provider. */
  searchTickers(
    source: string,
    query: string,
    limit: number,
  ): Promise<StoredTickerSearch>;
  /** Acquires a short persistent lease so only one worker refreshes a source at a time. */
  claimTickerCatalogSync(
    source: string,
    now: string,
    leaseUntil: string,
  ): Promise<string | null>;
  /** Atomically replaces the active view after a complete snapshot and schedules the next run. */
  saveTickerCatalog(
    source: string,
    tickers: readonly MarketTicker[],
    at: string,
    nextAttemptAt: string,
    leaseToken: string,
  ): Promise<void>;
  /** Stores a closed failure code and retry time; vendor messages are never retained. */
  failTickerCatalogSync(
    source: string,
    failure: MarketDataFailureCode,
    nextAttemptAt: string,
    leaseToken: string,
  ): Promise<void>;
}
