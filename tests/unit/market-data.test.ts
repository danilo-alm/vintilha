import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { BrapiMarketData } from "@/adapters/connectors/brapi-market-data";
import { BrapiTickerCatalog } from "@/adapters/connectors/brapi-ticker-catalog";
import { unavailableConnectors } from "@/adapters/connectors/unavailable";
import { noMarketCache } from "@/adapters/market-data/redis-cache";
import {
  ApplicationFailure,
  type IdentityAccess,
} from "@/modules/access/application/access";
import {
  MarketDataFailure,
  type MarketDailyPrice,
  type MarketDataConnector,
  type MarketQuote,
  type MarketTicker,
} from "@/modules/connectors/ports";
import {
  defaultMarketCachePolicy,
  MarketData,
  revisedFrom,
  type MarketSearchView,
} from "@/modules/market-data/application/market-data";
import type {
  MarketArchive,
  MarketFastCache,
  MarketLookup,
} from "@/modules/market-data/application/ports";
import { MarketTickerCatalogSync } from "@/modules/market-data/application/ticker-catalog";
import type { InvestmentsState } from "@/modules/investments/application/investments";
import {
  InvestmentMarket,
  quoteCandidate,
} from "@/modules/investments/application/market";
import type { Asset } from "@/modules/investments/domain/portfolio";
import { MemoryState } from "./memory-state";

// ---- synthetic provider answers (no real ticker or price is asserted) ----
const token = "synthetic-brapi-token-0001";
const quoteBody = (over: Record<string, unknown> = {}) => ({
  results: [
    {
      requestedSymbol: "SINT3",
      symbol: "SINT3",
      changed: false,
      data: {
        shortName: "SINTETICA ON",
        longName: "Empresa Sintética S.A.",
        currency: "BRL",
        regularMarketPrice: 41.18,
        regularMarketPreviousClose: 40.5,
        regularMarketChangePercent: 1.678,
        regularMarketTime: "2026-11-04T19:58:00.000Z",
        ...over,
      },
    },
  ],
  requestedAt: "2026-11-04T20:30:00.000Z",
  took: 12,
});
// 03/11 and 04/11 at 13:00 UTC (10:00 in São Paulo).
const historyBody = (points: Record<string, unknown>[]) => ({
  results: [
    {
      requestedSymbol: "SINT3",
      symbol: "SINT3",
      data: {
        usedRange: "3mo",
        usedInterval: "1d",
        historicalDataPrice: points,
      },
    },
  ],
});
const day = (iso: string) => Date.parse(`${iso}T13:00:00Z`) / 1000;
const respond = (status: number, body: unknown, headers?: HeadersInit) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
function brapi(
  answer: (url: URL, init: RequestInit) => Response | Promise<Response>,
  config: Partial<ConstructorParameters<typeof BrapiMarketData>[0]> = {},
) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetcher = vi.fn(
    async (input: URL | RequestInfo, init?: RequestInit) => {
      const url = new URL(String(input));
      calls.push({ url, init: init! });
      return answer(url, init!);
    },
  ) as unknown as typeof fetch;
  const connector = new BrapiMarketData(
    {
      token,
      baseUrl: "https://brapi.example.invalid",
      historyRange: "3mo",
      concurrency: 1,
      ...config,
    },
    fetcher,
    () => new Date("2026-11-04T20:30:00.000Z"),
  );
  return { connector, calls };
}

describe("brapi connector", () => {
  it("asks the documented v2 quote endpoint with the token in the header only", async () => {
    const { connector, calls } = brapi(() => respond(200, quoteBody()));
    await expect(connector.quote("SINT3")).resolves.toEqual({
      symbol: "SINT3",
      name: "Empresa Sintética S.A.",
      currency: "BRL",
      price: "41.18",
      previousClose: "40.5",
      changePercent: "1.678",
      marketTime: "2026-11-04T19:58:00.000Z",
    });
    const { url, init } = calls[0]!;
    expect(url.origin + url.pathname).toBe(
      "https://brapi.example.invalid/api/v2/stocks/quote",
    );
    expect(url.searchParams.get("symbols")).toBe("SINT3");
    expect(url.href).not.toContain(token);
    expect(init.redirect).toBe("error");
    expect((init.headers as Record<string, string>).authorization).toBe(
      `Bearer ${token}`,
    );
  });
  it("answers without spending a request when only its status is asked", async () => {
    const { connector, calls } = brapi(() => respond(200, quoteBody()));
    await expect(connector.status()).resolves.toEqual({ available: true });
    expect(connector.configured).toBe(true);
    expect(calls).toHaveLength(0);
  });
  it("keeps exact decimals and drops binary noise beyond six places", async () => {
    const { connector } = brapi(() =>
      respond(
        200,
        quoteBody({
          regularMarketPrice: 0.1 + 0.2,
          regularMarketPreviousClose: null,
          regularMarketChangePercent: -0.00004,
        }),
      ),
    );
    await expect(connector.quote("SINT3")).resolves.toMatchObject({
      price: "0.3",
      previousClose: null,
      changePercent: "0",
    });
  });
  it("treats a symbol the provider leaves out, or a 404, as no data rather than zero", async () => {
    const empty = brapi(() => respond(200, { results: [] }));
    await expect(empty.connector.quote("SINT3")).resolves.toBeNull();
    const missing = brapi(() =>
      respond(404, { error: true, message: "x", code: "NOT_FOUND" }),
    );
    await expect(missing.connector.quote("SINT3")).resolves.toBeNull();
    await expect(missing.connector.dailyHistory("SINT3")).resolves.toBeNull();
  });
  it("follows a renamed ticker without losing what was asked", async () => {
    const { connector } = brapi(() =>
      respond(200, {
        results: [
          {
            requestedSymbol: "SINT3",
            symbol: "NOVA3",
            changed: true,
            data: quoteBody().results[0]!.data,
          },
        ],
      }),
    );
    await expect(connector.quote("SINT3")).resolves.toMatchObject({
      symbol: "NOVA3",
    });
  });
  it.each([
    [401, { code: "INVALID_TOKEN" }, "authentication"],
    [403, { code: "FEATURE_NOT_AVAILABLE" }, "plan-restricted"],
    [400, { code: "INVALID_RANGE" }, "plan-restricted"],
    [400, { code: "VALIDATION_ERROR" }, "invalid-response"],
    [500, {}, "provider-unavailable"],
    [503, {}, "provider-unavailable"],
  ] as const)(
    "maps HTTP %i to the closed code %s, never the vendor message",
    async (status, body, code) => {
      const { connector } = brapi(() =>
        respond(status, {
          error: true,
          message: `segredo ${token} PETR4`,
          ...body,
        }),
      );
      const failure = await connector.quote("SINT3").catch((e: unknown) => e);
      expect(failure).toBeInstanceOf(MarketDataFailure);
      expect(failure).toMatchObject({ code });
      expect(String((failure as Error).message)).not.toContain(token);
      expect(String((failure as Error).message)).not.toContain("segredo");
    },
  );
  it("reads Retry-After in seconds or as a date, capped at one hour", async () => {
    const seconds = brapi(() =>
      respond(429, { code: "RATE_LIMIT" }, { "retry-after": "42" }),
    );
    await expect(seconds.connector.quote("SINT3")).rejects.toMatchObject({
      code: "rate-limited",
      retryAfterSeconds: 42,
    });
    const date = brapi(() =>
      respond(429, {}, { "retry-after": "Wed, 04 Nov 2026 20:32:00 GMT" }),
    );
    await expect(date.connector.quote("SINT3")).rejects.toMatchObject({
      retryAfterSeconds: 120,
    });
    const huge = brapi(() => respond(429, {}, { "retry-after": "999999" }));
    await expect(huge.connector.quote("SINT3")).rejects.toMatchObject({
      retryAfterSeconds: 3600,
    });
    const none = brapi(() => respond(429, {}));
    await expect(none.connector.quote("SINT3")).rejects.toMatchObject({
      retryAfterSeconds: null,
    });
  });
  it("distinguishes a timeout from a network failure", async () => {
    const timeout = brapi(() => {
      throw Object.assign(new Error("t"), { name: "TimeoutError" });
    });
    await expect(timeout.connector.quote("SINT3")).rejects.toMatchObject({
      code: "timeout",
    });
    const network = brapi(() => {
      throw new TypeError("fetch failed");
    });
    await expect(network.connector.quote("SINT3")).rejects.toMatchObject({
      code: "network",
    });
  });
  it("rejects malformed answers instead of inventing a price", async () => {
    for (const body of [
      "not json",
      { results: "x" },
      quoteBody({ regularMarketPrice: 0 }),
      quoteBody({ regularMarketPrice: "41.18" }),
      quoteBody({ currency: "real" }),
      quoteBody({ regularMarketTime: 1781233200 }),
    ]) {
      const { connector } = brapi(
        () =>
          new Response(typeof body === "string" ? body : JSON.stringify(body), {
            status: 200,
          }),
      );
      await expect(connector.quote("SINT3")).rejects.toMatchObject({
        code: "invalid-response",
      });
    }
  });
  it("asks the plan's window in one request and dates sessions on the B3 calendar", async () => {
    const { connector, calls } = brapi(
      () =>
        respond(
          200,
          historyBody([
            { date: day("2026-11-03"), close: 40.5, adjustedClose: 40.5 },
            // 01:30 UTC is still the previous day in São Paulo.
            {
              date: Date.parse("2026-11-05T01:30:00Z") / 1000,
              close: 41.18,
              adjustedClose: null,
            },
            { date: day("2026-11-02"), close: null, adjustedClose: null },
            { date: "2026-11-01", close: 39 },
          ]),
        ),
      { historyRange: "1y" },
    );
    await expect(connector.dailyHistory("SINT3")).resolves.toEqual([
      { date: "2026-11-03", close: "40.5", adjustedClose: "40.5" },
      { date: "2026-11-04", close: "41.18", adjustedClose: null },
    ]);
    const { url } = calls[0]!;
    expect(url.pathname).toBe("/api/v2/stocks/historical");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      symbols: "SINT3",
      range: "1y",
      interval: "1d",
      sortOrder: "asc",
    });
  });
  it("never exceeds the plan's simultaneous requests", async () => {
    let running = 0;
    let peak = 0;
    const { connector } = brapi(async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((done) => setTimeout(done, 5));
      running -= 1;
      return respond(200, quoteBody());
    });
    await Promise.all(
      Array.from({ length: 4 }, () => connector.quote("SINT3")),
    );
    expect(peak).toBe(1);
  });
  it("does not claim dividends the free plan lacks", async () => {
    const { connector } = brapi(() => respond(200, quoteBody()));
    await expect(connector.events()).rejects.toEqual(
      new ApplicationFailure("serviceUnavailable"),
    );
  });
});

describe("brapi ticker catalog connector", () => {
  const page = (
    current: number,
    totalPages: number,
    totalItems: number,
    results: unknown[],
  ) => ({
    pagination: {
      page: current,
      totalPages,
      totalItems,
      hasNextPage: current < totalPages,
    },
    results,
  });
  const ticker = (symbol: string, over: Record<string, unknown> = {}) => ({
    symbol,
    name: `Ativo sintético ${symbol}`,
    assetType: "stock",
    subType: "stock",
    currency: "BRL",
    isActive: true,
    quote: { regularMarketPrice: 123.45 },
    ...over,
  });
  function catalog(answer: (url: URL) => Response | Promise<Response>) {
    const calls: { url: URL; init: RequestInit }[] = [];
    const fetcher = vi.fn(
      async (input: URL | RequestInfo, init?: RequestInit) => {
        const url = new URL(String(input));
        calls.push({ url, init: init! });
        return answer(url);
      },
    ) as unknown as typeof fetch;
    return {
      connector: new BrapiTickerCatalog(
        "https://brapi.example.invalid",
        fetcher,
      ),
      calls,
    };
  }

  it("loads every page without a token and stores only active BRL identity and class", async () => {
    const { connector, calls } = catalog((url) => {
      const current = Number(url.searchParams.get("page"));
      return respond(
        200,
        current === 1
          ? page(1, 2, 4, [
              ticker("SINT3"),
              ticker("FICT11", {
                assetType: "fund",
                subType: "fii",
                quote: { regularMarketPrice: 9.99 },
              }),
            ])
          : page(2, 2, 4, [
              ticker("OLD3", { isActive: false }),
              ticker("USD3", { currency: "USD" }),
            ]),
      );
    });

    await expect(connector.listTickers()).resolves.toEqual([
      { symbol: "FICT11", name: "Ativo sintético FICT11", category: "fii" },
      { symbol: "SINT3", name: "Ativo sintético SINT3", category: "stock" },
    ]);
    expect(calls).toHaveLength(2);
    expect(Object.fromEntries(calls[0]!.url.searchParams)).toEqual({
      limit: "2000",
      page: "1",
      sortBy: "symbol",
      sortOrder: "asc",
    });
    expect(new Headers(calls[0]!.init.headers).has("authorization")).toBe(
      false,
    );
  });

  it("rejects partial, changing, duplicate or malformed catalog snapshots", async () => {
    const broken = [
      { results: [ticker("SINT3")] },
      page(1, 2, 3, [ticker("SINT3")]),
      page(1, 1, 2, [ticker("SINT3")]),
      page(1, 1, 1, [ticker("sint3")]),
      page(1, 1, 1, [ticker("SINT3", { isActive: "yes" })]),
      page(1, 1, 1, [ticker("SINT3", { currency: undefined })]),
      page(1, 1, 1, [ticker("SINT3"), ticker("SINT3")]),
    ];
    for (const body of broken) {
      const { connector } = catalog(() => respond(200, body));
      await expect(connector.listTickers()).rejects.toMatchObject({
        code: "invalid-response",
      });
    }
  });

  it("does not turn an empty provider result into a valid snapshot", async () => {
    const { connector } = catalog(() => respond(200, page(1, 1, 0, [])));
    await expect(connector.listTickers()).rejects.toMatchObject({
      code: "invalid-response",
    });
  });

  it("maps provider errors to closed failures", async () => {
    const { connector } = catalog(() => respond(503, { message: "private" }));
    await expect(connector.listTickers()).rejects.toMatchObject({
      code: "provider-unavailable",
    });
  });
});

// ---- cache layers ----
const syntheticQuote = (price = "41.18"): MarketQuote => ({
  symbol: "SINT3",
  name: "Empresa Sintética S.A.",
  currency: "BRL",
  price,
  previousClose: "40.5",
  changePercent: "1.678",
  marketTime: "2026-11-04T19:58:00.000Z",
});
const sessions = (...closes: [string, string][]): MarketDailyPrice[] =>
  closes.map(([date, close]) => ({ date, close, adjustedClose: close }));

class Clock {
  constructor(public at = Date.parse("2026-11-04T20:30:00.000Z")) {}
  now = () => new Date(this.at);
  advance(seconds: number) {
    this.at += seconds * 1000;
  }
}
class MemoryCache implements MarketFastCache {
  entries = new Map<string, { value: string; until: number }>();
  broken = false;
  heldByOther = new Set<string>();
  constructor(private readonly clock: Clock) {}
  private check() {
    if (this.broken) throw new Error("redis down");
  }
  async get(key: string) {
    this.check();
    const entry = this.entries.get(key);
    return entry && entry.until > this.clock.at ? entry.value : null;
  }
  async set(key: string, value: string, ttl: number) {
    this.check();
    this.entries.set(key, { value, until: this.clock.at + ttl * 1000 });
  }
  async lock(key: string) {
    this.check();
    if (this.heldByOther.has(key)) return null;
    return "token";
  }
  async unlock() {}
}
class MemoryArchive implements MarketArchive {
  quotes = new Map<string, { quote: MarketQuote; fetchedAt: string }>();
  lookups = new Map<string, MarketLookup & { seriesFrom?: string | null }>();
  prices = new Map<string, Map<string, MarketDailyPrice>>();
  catalogs = new Map<
    string,
    {
      tickers: MarketTicker[];
      checkedAt: string | null;
      nextAttemptAt: string;
      leaseUntil: string | null;
      leaseToken: string | null;
    }
  >();
  reads = 0;
  async quote(source: string, symbol: string) {
    this.reads += 1;
    const stored = this.quotes.get(`${source}:${symbol}`);
    return {
      quote: stored?.quote ?? null,
      fetchedAt: stored?.fetchedAt ?? null,
      lookup: this.lookups.get(`${source}:${symbol}:quote`) ?? null,
    };
  }
  async saveQuote(
    source: string,
    symbol: string,
    quote: MarketQuote | null,
    at: string,
  ) {
    if (quote) this.quotes.set(`${source}:${symbol}`, { quote, fetchedAt: at });
    this.lookups.set(`${source}:${symbol}:quote`, {
      outcome: quote ? "found" : "not-found",
      checkedAt: at,
    });
  }
  async history(source: string, symbol: string) {
    this.reads += 1;
    const lookup = this.lookups.get(`${source}:${symbol}:daily`) ?? null;
    const from = lookup?.seriesFrom ?? null;
    const prices = [...(this.prices.get(`${source}:${symbol}`)?.values() ?? [])]
      .filter((p) => !from || p.date >= from)
      .sort((a, b) => a.date.localeCompare(b.date));
    return {
      prices,
      lookup: lookup && {
        outcome: lookup.outcome,
        checkedAt: lookup.checkedAt,
      },
    };
  }
  async saveHistory(
    source: string,
    symbol: string,
    prices: MarketDailyPrice[] | null,
    at: string,
    restartAt: string | null,
  ) {
    const key = `${source}:${symbol}`;
    const stored = this.prices.get(key) ?? new Map();
    for (const p of prices ?? []) stored.set(p.date, p);
    this.prices.set(key, stored);
    const previous = this.lookups.get(`${key}:daily`);
    this.lookups.set(`${key}:daily`, {
      outcome: prices === null ? "not-found" : "found",
      checkedAt: at,
      seriesFrom: restartAt ?? previous?.seriesFrom ?? null,
    });
  }
  async searchTickers(source: string, query: string, limit: number) {
    this.reads += 1;
    const catalog = this.catalogs.get(source);
    if (!catalog?.checkedAt)
      return { source: null, checkedAt: null, tickers: [] };
    const matches = catalog.tickers.filter(
      ({ symbol, name }) =>
        symbol.includes(query) || name?.toUpperCase().includes(query),
    );
    return {
      source,
      checkedAt: catalog.checkedAt,
      tickers: matches.slice(0, limit),
    };
  }
  async claimTickerCatalogSync(
    source: string,
    now: string,
    leaseUntil: string,
  ) {
    const state = this.catalogs.get(source) ?? {
      tickers: [],
      checkedAt: null,
      nextAttemptAt: "1970-01-01T00:00:00.000Z",
      leaseUntil: null,
      leaseToken: null,
    };
    if (
      Date.parse(state.nextAttemptAt) > Date.parse(now) ||
      (state.leaseUntil && Date.parse(state.leaseUntil) > Date.parse(now))
    )
      return null;
    state.leaseUntil = leaseUntil;
    state.leaseToken = `lease-${source}-${now}`;
    this.catalogs.set(source, state);
    return state.leaseToken;
  }
  async saveTickerCatalog(
    source: string,
    tickers: readonly MarketTicker[],
    at: string,
    nextAttemptAt: string,
    leaseToken: string,
  ) {
    const state = this.catalogs.get(source);
    if (!state?.leaseUntil || state.leaseToken !== leaseToken)
      throw new Error("No ticker catalog lease");
    this.catalogs.set(source, {
      tickers: [...tickers],
      checkedAt: at,
      nextAttemptAt,
      leaseUntil: null,
      leaseToken: null,
    });
  }
  async failTickerCatalogSync(
    source: string,
    _failure: MarketDataFailure["code"],
    nextAttemptAt: string,
    leaseToken: string,
  ) {
    const state = this.catalogs.get(source);
    if (state?.leaseToken === leaseToken) {
      state.leaseUntil = null;
      state.nextAttemptAt = nextAttemptAt;
      state.leaseToken = null;
    }
  }
}
function provider(over: Partial<MarketDataConnector> = {}) {
  return {
    id: "market-data",
    source: "brapi",
    configured: true,
    status: async () => ({ available: true }),
    quote: vi.fn(async () => syntheticQuote()),
    dailyHistory: vi.fn(async () =>
      sessions(["2026-11-03", "40.5"], ["2026-11-04", "41.18"]),
    ),
    events: vi.fn(async () => []),
    ...over,
  } as MarketDataConnector & {
    quote: ReturnType<typeof vi.fn>;
    dailyHistory: ReturnType<typeof vi.fn>;
  };
}
function layers(over: Partial<MarketDataConnector> = {}) {
  const clock = new Clock();
  const cache = new MemoryCache(clock);
  const archive = new MemoryArchive();
  const source = provider(over);
  const market = new MarketData(
    source,
    archive,
    cache,
    { ...defaultMarketCachePolicy, waitMs: 1000 },
    clock.now,
    async (ms) => clock.advance(ms / 1000),
  );
  return { clock, cache, archive, source, market };
}

describe("ticker catalog worker sync", () => {
  const now = "2026-11-04T20:30:00.000Z";
  const tickers: MarketTicker[] = [
    { symbol: "SINT3", name: "Empresa Sintética", category: "stock" },
  ];
  const connector = (listTickers: () => Promise<MarketTicker[]>) => ({
    source: "brapi",
    listTickers: vi.fn(listTickers),
  });

  it("writes one complete daily snapshot and skips until its next due time", async () => {
    const { archive } = layers();
    const provider = connector(async () => tickers);
    const sync = new MarketTickerCatalogSync(
      provider,
      archive,
      () => new Date(now),
    );
    await expect(sync.runIfDue()).resolves.toEqual({
      status: "updated",
      count: 1,
    });
    await expect(sync.runIfDue()).resolves.toEqual({ status: "skipped" });
    expect(provider.listTickers).toHaveBeenCalledTimes(1);
    await expect(
      archive.searchTickers("brapi", "SINT", 8),
    ).resolves.toMatchObject({
      source: "brapi",
      checkedAt: now,
      tickers,
    });
  });

  it("serializes concurrent workers with a database lease", async () => {
    const { archive } = layers();
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const provider = connector(async () => {
      await held;
      return tickers;
    });
    const sync = new MarketTickerCatalogSync(
      provider,
      archive,
      () => new Date(now),
    );
    const first = sync.runIfDue();
    await expect(sync.runIfDue()).resolves.toEqual({ status: "skipped" });
    release();
    await expect(first).resolves.toMatchObject({ status: "updated" });
    expect(provider.listTickers).toHaveBeenCalledTimes(1);
  });

  it("keeps the last good catalog when the provider fails and retries later", async () => {
    const { archive } = layers();
    const lease = await archive.claimTickerCatalogSync(
      "brapi",
      "2026-11-03T20:30:00.000Z",
      "2026-11-03T20:40:00.000Z",
    );
    await archive.saveTickerCatalog(
      "brapi",
      tickers,
      "2026-11-03T20:30:00.000Z",
      now,
      lease!,
    );
    const sync = new MarketTickerCatalogSync(
      connector(async () => {
        throw new MarketDataFailure("timeout");
      }),
      archive,
      () => new Date(now),
    );
    await expect(sync.runIfDue()).resolves.toEqual({
      status: "failed",
      failure: "timeout",
    });
    await expect(
      archive.searchTickers("brapi", "SINT", 8),
    ).resolves.toMatchObject({
      checkedAt: "2026-11-03T20:30:00.000Z",
      tickers,
    });
    await expect(sync.runIfDue()).resolves.toEqual({ status: "skipped" });
  });

  it("rejects empty, duplicate and malformed snapshots without replacing data", async () => {
    const invalid: MarketTicker[][] = [
      [],
      [...tickers, tickers[0]!],
      [{ symbol: "invalid", name: null, category: "stock" }],
    ];
    for (const answer of invalid) {
      const { archive } = layers();
      const sync = new MarketTickerCatalogSync(
        connector(async () => answer),
        archive,
        () => new Date(now),
      );
      await expect(sync.runIfDue()).resolves.toEqual({
        status: "failed",
        failure: "invalid-response",
      });
      await expect(
        archive.searchTickers("brapi", "SINT", 8),
      ).resolves.toMatchObject({
        source: null,
        tickers: [],
      });
    }
  });
});

describe("market data cache layers", () => {
  it("asks the provider once, then serves the first layer without touching the archive", async () => {
    const { market, source, archive } = layers();
    const first = await market.quote("SINT3");
    expect(first).toMatchObject({
      status: "found",
      source: "brapi",
      stale: false,
      fetchedAt: "2026-11-04T20:30:00.000Z",
      quote: { price: "41.18" },
    });
    const readsAfterFirst = archive.reads;
    await expect(market.quote("SINT3")).resolves.toEqual(first);
    expect(source.quote).toHaveBeenCalledTimes(1);
    expect(archive.reads).toBe(readsAfterFirst);
  });
  it("falls back to the archive when the first layer lost the entry, and refills it", async () => {
    const { market, source, cache } = layers();
    await market.quote("SINT3");
    cache.entries.clear();
    await expect(market.quote("SINT3")).resolves.toMatchObject({
      status: "found",
      stale: false,
    });
    expect(source.quote).toHaveBeenCalledTimes(1);
    expect([...cache.entries.keys()]).toContain("market:v1:brapi:quote:SINT3");
  });
  it("keeps working on the archive alone when the first layer is down", async () => {
    const { market, source, cache } = layers();
    cache.broken = true;
    await market.quote("SINT3");
    await expect(market.quote("SINT3")).resolves.toMatchObject({
      status: "found",
    });
    expect(source.quote).toHaveBeenCalledTimes(1);
  });
  it("refreshes only after the quote's freshness window", async () => {
    const { market, source, clock } = layers();
    await market.quote("SINT3");
    clock.advance(defaultMarketCachePolicy.quoteSeconds - 1);
    await market.quote("SINT3");
    expect(source.quote).toHaveBeenCalledTimes(1);
    clock.advance(2);
    source.quote.mockResolvedValueOnce(syntheticQuote("42"));
    await expect(market.quote("SINT3")).resolves.toMatchObject({
      quote: { price: "42" },
    });
    expect(source.quote).toHaveBeenCalledTimes(2);
  });
  it("shares one provider call between concurrent requests for the same key", async () => {
    let release!: () => void;
    const held = new Promise<void>((done) => (release = done));
    const { market, source } = layers({
      quote: vi.fn(async () => {
        await held;
        return syntheticQuote();
      }),
    });
    const pending = Array.from({ length: 5 }, () => market.quote("SINT3"));
    release();
    const answers = await Promise.all(pending);
    expect(source.quote).toHaveBeenCalledTimes(1);
    expect(new Set(answers.map((a) => JSON.stringify(a))).size).toBe(1);
  });
  it("waits for another process holding the lock and reuses its answer", async () => {
    const clock = new Clock();
    const cache = new MemoryCache(clock);
    const archive = new MemoryArchive();
    const source = provider();
    cache.heldByOther.add("market:v1:brapi:quote:SINT3:lock");
    const market = new MarketData(
      source,
      archive,
      cache,
      defaultMarketCachePolicy,
      clock.now,
      // The other process stores its answer while this one waits.
      async (ms) => {
        clock.advance(ms / 1000);
        await archive.saveQuote(
          "brapi",
          "SINT3",
          syntheticQuote("40"),
          clock.now().toISOString(),
        );
      },
    );
    await expect(market.quote("SINT3")).resolves.toMatchObject({
      quote: { price: "40" },
    });
    expect(source.quote).not.toHaveBeenCalled();
  });
  it("asks the provider itself when the other process never answers", async () => {
    const { market, source, cache } = layers();
    cache.heldByOther.add("market:v1:brapi:quote:SINT3:lock");
    await expect(market.quote("SINT3")).resolves.toMatchObject({
      status: "found",
    });
    expect(source.quote).toHaveBeenCalledTimes(1);
  });
  it("remembers that the provider has no data, so the symbol is not asked again soon", async () => {
    const { market, source } = layers({ quote: vi.fn(async () => null) });
    await expect(market.quote("SINT3")).resolves.toEqual({
      status: "not-found",
      source: "brapi",
      checkedAt: "2026-11-04T20:30:00.000Z",
    });
    await market.quote("SINT3");
    expect(source.quote).toHaveBeenCalledTimes(1);
  });
  it("serves the last stored quote as stale when the provider fails, never zero", async () => {
    const { market, source, clock, cache } = layers();
    await market.quote("SINT3");
    clock.advance(defaultMarketCachePolicy.quoteSeconds + 1);
    cache.entries.clear();
    source.quote.mockRejectedValueOnce(new MarketDataFailure("timeout"));
    await expect(market.quote("SINT3")).resolves.toMatchObject({
      status: "found",
      stale: true,
      failure: "timeout",
      quote: { price: "41.18" },
      fetchedAt: "2026-11-04T20:30:00.000Z",
    });
  });
  it("reports unavailability with a closed reason when nothing was ever stored", async () => {
    const { market } = layers({
      quote: vi.fn(async () => {
        throw new MarketDataFailure("provider-unavailable");
      }),
    });
    await expect(market.quote("SINT3")).resolves.toEqual({
      status: "unavailable",
      source: "brapi",
      failure: "provider-unavailable",
    });
  });
  it("stops asking during the wait the provider imposes after a rate limit", async () => {
    const { market, source, clock } = layers({
      quote: vi.fn(async () => {
        throw new MarketDataFailure("rate-limited", 120);
      }),
    });
    await market.quote("SINT3");
    await expect(market.quote("ABCD4")).resolves.toMatchObject({
      status: "unavailable",
      failure: "rate-limited",
    });
    expect(source.quote).toHaveBeenCalledTimes(1);
    clock.advance(121);
    await market.quote("ABCD4");
    expect(source.quote).toHaveBeenCalledTimes(2);
  });
  it("never calls a provider that is not configured, but shows what was stored", async () => {
    const empty = layers({ ...unavailableConnectors.marketData });
    await expect(empty.market.quote("SINT3")).resolves.toEqual({
      status: "unavailable",
      source: "none",
      failure: "not-configured",
    });
    const stored = layers({ configured: false });
    await stored.archive.saveQuote(
      "brapi",
      "SINT3",
      syntheticQuote(),
      "2026-11-01T12:00:00.000Z",
    );
    await expect(stored.market.quote("SINT3")).resolves.toMatchObject({
      status: "found",
      stale: true,
      failure: "not-configured",
    });
    expect(stored.source.quote).not.toHaveBeenCalled();
  });
  it("refuses symbols outside the shape of a ticker before any layer", async () => {
    const { market, source } = layers();
    for (const symbol of ["", "sint3", "SIN T3", "../../X", "A".repeat(13)])
      await expect(market.quote(symbol)).rejects.toEqual(
        new ApplicationFailure("invalid"),
      );
    expect(source.quote).not.toHaveBeenCalled();
  });
  it("keys entries by source, kind and symbol only: nothing identifies a person", async () => {
    const { market, cache } = layers();
    await market.quote("SINT3");
    await market.history("SINT3");
    expect([...cache.entries.keys()].sort()).toEqual([
      "market:v1:brapi:daily:SINT3",
      "market:v1:brapi:quote:SINT3",
    ]);
  });
});

describe("ticker catalog search", () => {
  const found = [
    { symbol: "SINT3", name: "Sintética ON", category: "stock" as const },
  ];
  it("searches the last complete database snapshot without querying the provider", async () => {
    const { market, source, archive } = layers();
    const lease = await archive.claimTickerCatalogSync(
      "brapi",
      "2026-11-04T20:30:00.000Z",
      "2026-11-04T20:40:00.000Z",
    );
    await archive.saveTickerCatalog(
      "brapi",
      found,
      "2026-11-04T20:30:00.000Z",
      "2026-11-05T20:30:00.000Z",
      lease!,
    );
    await expect(market.search(" sint ")).resolves.toEqual({
      status: "found",
      source: "brapi",
      tickers: found,
    });
    await expect(market.search("SINT")).resolves.toMatchObject({
      tickers: found,
    });
    expect(source.quote).not.toHaveBeenCalled();
    expect(archive.reads).toBe(2);
  });
  it("keeps search available when quote data is not configured", async () => {
    const { market, archive } = layers({ configured: false });
    const lease = await archive.claimTickerCatalogSync(
      "brapi",
      "2026-11-04T20:30:00.000Z",
      "2026-11-04T20:40:00.000Z",
    );
    await archive.saveTickerCatalog(
      "brapi",
      found,
      "2026-11-04T20:30:00.000Z",
      "2026-11-05T20:30:00.000Z",
      lease!,
    );
    await expect(market.search("SINT")).resolves.toMatchObject({
      status: "found",
      tickers: found,
    });
  });
  it("returns a closed unavailable state before the first snapshot", async () => {
    const { market } = layers();
    await expect(market.search("SINT")).resolves.toEqual({
      status: "unavailable",
      source: "brapi",
      failure: "not-configured",
    });
  });
  it.each(["S", "", "PETR4; DROP", "x".repeat(41)])(
    "refuses the query %j before any layer",
    async (query) => {
      const { market, source } = layers();
      await expect(market.search(query)).rejects.toMatchObject({
        code: "invalid",
      });
      expect(source.quote).not.toHaveBeenCalled();
    },
  );
});

describe("daily history reuse", () => {
  it("stores the series and reads it again without the provider", async () => {
    const { market, source, cache } = layers();
    const first = await market.history("SINT3");
    expect(first).toMatchObject({
      status: "found",
      prices: sessions(["2026-11-03", "40.5"], ["2026-11-04", "41.18"]),
      stale: false,
    });
    cache.entries.clear();
    await expect(market.history("SINT3")).resolves.toEqual(first);
    expect(source.dailyHistory).toHaveBeenCalledTimes(1);
  });
  it("accumulates sessions beyond the window the plan returns", async () => {
    const { market, source, clock, cache } = layers();
    await market.history("SINT3");
    clock.advance(defaultMarketCachePolicy.historySeconds + 1);
    cache.entries.clear();
    source.dailyHistory.mockResolvedValueOnce(
      sessions(["2026-11-04", "41.18"], ["2026-11-05", "41.9"]),
    );
    await expect(market.history("SINT3")).resolves.toMatchObject({
      prices: sessions(
        ["2026-11-03", "40.5"],
        ["2026-11-04", "41.18"],
        ["2026-11-05", "41.9"],
      ),
    });
  });
  it("keeps stored sessions when the provider answers empty or no longer knows the symbol", async () => {
    const { market, source, clock, cache } = layers();
    await market.history("SINT3");
    for (const answer of [[], null]) {
      clock.advance(defaultMarketCachePolicy.historySeconds + 1);
      cache.entries.clear();
      source.dailyHistory.mockResolvedValueOnce(answer);
      await expect(market.history("SINT3")).resolves.toMatchObject({
        status: "found",
        prices: sessions(["2026-11-03", "40.5"], ["2026-11-04", "41.18"]),
      });
    }
  });
  it("starts a new series when the provider re-adjusts past sessions", async () => {
    const { market, source, clock, cache } = layers();
    await market.history("SINT3");
    clock.advance(defaultMarketCachePolicy.historySeconds + 1);
    cache.entries.clear();
    // A 2:1 split: the provider halves the sessions it still returns.
    source.dailyHistory.mockResolvedValueOnce(
      sessions(["2026-11-04", "20.59"], ["2026-11-05", "20.95"]),
    );
    await expect(market.history("SINT3")).resolves.toMatchObject({
      prices: sessions(["2026-11-04", "20.59"], ["2026-11-05", "20.95"]),
    });
  });
  it("detects revisions only beyond rounding", () => {
    const stored = sessions(["2026-11-03", "40.5"]);
    expect(revisedFrom(stored, sessions(["2026-11-03", "40.51"]))).toBeNull();
    expect(revisedFrom(stored, sessions(["2026-11-04", "80"]))).toBeNull();
    expect(
      revisedFrom(
        stored,
        sessions(["2026-11-02", "1"], ["2026-11-03", "20.25"]),
      ),
    ).toBe("2026-11-02");
  });
  it("serves stored sessions as stale when a refresh fails", async () => {
    const { market, source, clock, cache } = layers();
    await market.history("SINT3");
    clock.advance(defaultMarketCachePolicy.historySeconds + 1);
    cache.entries.clear();
    source.dailyHistory.mockRejectedValueOnce(new MarketDataFailure("network"));
    await expect(market.history("SINT3")).resolves.toMatchObject({
      status: "found",
      stale: true,
      failure: "network",
      checkedAt: "2026-11-04T20:30:00.000Z",
    });
  });
  it("works with no first layer at all", async () => {
    const archive = new MemoryArchive();
    const source = provider();
    const market = new MarketData(source, archive, noMarketCache);
    await market.history("SINT3");
    await market.history("SINT3");
    expect(source.dailyHistory).toHaveBeenCalledTimes(1);
  });
});

// ---- tenant-scoped use case ----
const tenants = { a: "tenant-a", b: "tenant-b" } as const;
const assetFor = (over: Partial<Asset> = {}): Asset => ({
  id: randomUUID(),
  version: 1,
  archived: false,
  name: "Empresa Sintética",
  ticker: "SINT3",
  assetClass: "stock",
  listed: true,
  currency: "BRL",
  ...over,
});
const emptyState = (assets: Asset[]): InvestmentsState => ({
  assets,
  declarations: [],
  quotes: [],
  incomes: [],
  items: [],
  operations: [],
  events: [],
});
function useCase(
  assets: Asset[],
  view: Awaited<ReturnType<MarketData["quote"]>> = {
    status: "found",
    source: "brapi",
    quote: syntheticQuote(),
    fetchedAt: "2026-11-04T20:30:00.000Z",
    stale: false,
    failure: null,
  },
  options: {
    configured?: boolean;
    today?: string;
    search?: MarketSearchView;
  } = {},
) {
  const stores: Record<string, MemoryState<InvestmentsState>> = {
    [tenants.a]: new MemoryState(emptyState(assets)),
    [tenants.b]: new MemoryState(emptyState([])),
  };
  const sessions = { "session-a": tenants.a, "session-b": tenants.b };
  const access = {
    authorize: vi.fn(async (session: string | undefined, capability) => {
      const tenantId = sessions[session as keyof typeof sessions];
      if (!tenantId) throw new ApplicationFailure("unauthenticated");
      return { tenantId, actorId: session, capability };
    }),
  } as unknown as IdentityAccess;
  // Like PostgresStateStore: a context authorized for one capability cannot do the other operation.
  const repository = {
    read: (context: { tenantId: string; capability?: string }) => {
      if (context.capability !== "investments:read")
        throw new ApplicationFailure("forbidden");
      return stores[context.tenantId]!.read();
    },
    activeTickerIds: async (
      context: { tenantId: string; capability?: string },
      tickers: readonly string[],
    ) => {
      if (context.capability !== "investments:read")
        throw new ApplicationFailure("forbidden");
      const { assets } = await stores[context.tenantId]!.read();
      return new Map(
        assets.flatMap(({ id, ticker, archived }) =>
          ticker && tickers.includes(ticker) && !archived ? [[ticker, id]] : [],
        ),
      );
    },
    change: <T>(
      context: { tenantId: string; capability?: string },
      change: (state: InvestmentsState) => T,
    ) => {
      if (context.capability !== "investments:write")
        throw new ApplicationFailure("forbidden");
      return stores[context.tenantId]!.change(context, change);
    },
  };
  const market = {
    source: "brapi",
    configured: options.configured ?? true,
    quote: vi.fn(async () => view),
    search: vi.fn(
      async (): Promise<MarketSearchView> =>
        options.search ?? { status: "found", source: "brapi", tickers: [] },
    ),
    history: vi.fn(async () => ({
      status: "found" as const,
      source: "brapi",
      prices: sessions_(),
      checkedAt: "2026-11-04T20:30:00.000Z",
      stale: false,
      failure: null,
    })),
  };
  const service = new InvestmentMarket(access, repository, market, {
    id: randomUUID,
    today: () => options.today ?? "2026-11-05",
  });
  return { service, market, stores, access };
}
const sessions_ = () => sessions(["2026-11-04", "41.18"]);
const holdingOf = (assetId: string) => ({
  id: randomUUID(),
  version: 1,
  accountId: randomUUID(),
  assetId,
  effectiveDate: "2026-10-01",
  quantity: "100",
  costTotal: null,
  cause: "initial" as const,
  note: "",
  registeredAt: "2026-10-01T12:00:00.000Z",
  history: [],
});

describe("market context for the person's investments", () => {
  it("suggests the quote without consulting daily history", async () => {
    const asset = assetFor();
    const { service, market } = useCase([asset]);
    await expect(
      service.assetQuote("session-a", asset.id),
    ).resolves.toMatchObject({
      eligible: true,
      quote: { status: "found", quote: { price: "41.18" } },
    });
    expect(market.quote).toHaveBeenCalledWith(asset.ticker);
    expect(market.history).not.toHaveBeenCalled();
  });
  it("reads the shared cache with the ticker only and proposes a dated quote", async () => {
    const asset = assetFor();
    const { service, market } = useCase([asset]);
    const view = await service.asset("session-a", asset.id);
    expect(market.quote).toHaveBeenCalledWith("SINT3");
    expect(market.history).toHaveBeenCalledWith("SINT3");
    expect(view).toMatchObject({
      eligible: true,
      symbol: "SINT3",
      source: "brapi",
      candidate: {
        date: "2026-11-04",
        nature: "close",
        price: "41.18",
        existing: null,
      },
    });
  });
  it("searches tickers with the typed text only and points to assets already registered", async () => {
    const asset = assetFor();
    const archived = { ...assetFor(), ticker: "INFR11", archived: true };
    const { service, market } = useCase([asset, archived], undefined, {
      search: {
        status: "found",
        source: "brapi",
        tickers: [
          { symbol: "SINT3", name: "Sintética ON", category: "stock" },
          { symbol: "INFR11", name: "Infra Fictícia", category: "fund" },
        ],
      },
    });
    await expect(service.searchTickers("session-a", "sint")).resolves.toEqual({
      status: "found",
      failure: null,
      tickers: [
        {
          symbol: "SINT3",
          name: "Sintética ON",
          kind: "stock",
          assetId: asset.id,
        },
        {
          symbol: "INFR11",
          name: "Infra Fictícia",
          kind: "fund-listed",
          assetId: null,
        },
      ],
    });
    expect(market.search).toHaveBeenCalledWith("sint");
    // Another person sees the same listing, never this person's asset.
    await expect(
      service.searchTickers("session-b", "sint"),
    ).resolves.toMatchObject({
      tickers: [{ assetId: null }, { assetId: null }],
    });
    await expect(service.searchTickers("session-a", "s")).rejects.toMatchObject(
      { code: "invalid" },
    );
    await expect(
      service.searchTickers(undefined, "sint"),
    ).rejects.toBeDefined();
  });
  it("answers an unavailable search without tickers, so the form stays manual", async () => {
    const { service } = useCase([assetFor()], undefined, {
      search: {
        status: "unavailable",
        source: "brapi",
        failure: "not-configured",
      },
    });
    await expect(service.searchTickers("session-a", "sint")).resolves.toEqual({
      status: "unavailable",
      failure: "not-configured",
      tickers: [],
    });
  });
  it("calls the price of an open session delayed, not close", () => {
    const asset = assetFor();
    const view = {
      status: "found" as const,
      source: "brapi",
      quote: syntheticQuote(),
      fetchedAt: "2026-11-04T20:30:00.000Z",
      stale: false,
      failure: null,
    };
    expect(quoteCandidate(asset, view, "2026-11-04")).toMatchObject({
      date: "2026-11-04",
      nature: "delayed",
      source: "brapi",
    });
    // 19:58 UTC on 04/11 is still 04/11 in São Paulo, never the next day.
    expect(quoteCandidate(asset, view, "2026-11-05")?.date).toBe("2026-11-04");
    expect(
      quoteCandidate(
        asset,
        { ...view, quote: { ...view.quote, currency: "USD" } },
        "2026-11-05",
      ),
    ).toBeNull();
  });
  it.each([
    [{ ticker: null }, "no-ticker"],
    [{ listed: false, assetClass: "fund" as const }, "not-listed"],
    [{ assetClass: "crypto" as const }, "crypto"],
  ])(
    "does not look up assets without a public quote (%o)",
    async (over, reason) => {
      const asset = assetFor(over);
      const { service, market } = useCase([asset]);
      await expect(service.asset("session-a", asset.id)).resolves.toMatchObject(
        {
          eligible: false,
          reason,
        },
      );
      expect(market.quote).not.toHaveBeenCalled();
    },
  );
  it("keeps tenants apart: another person's asset is not found", async () => {
    const asset = assetFor();
    const { service, market } = useCase([asset]);
    await expect(service.asset("session-b", asset.id)).rejects.toEqual(
      new ApplicationFailure("notFound"),
    );
    await expect(
      service.recordQuotes("session-b", { assetIds: [asset.id] }),
    ).rejects.toEqual(new ApplicationFailure("notFound"));
    expect(market.quote).not.toHaveBeenCalled();
  });
  it("requires a session and the right capability", async () => {
    const asset = assetFor();
    const { service, access } = useCase([asset]);
    await expect(service.asset(undefined, asset.id)).rejects.toEqual(
      new ApplicationFailure("unauthenticated"),
    );
    await service.recordQuotes("session-a", { assetIds: [asset.id] });
    expect(access.authorize).toHaveBeenCalledWith(
      "session-a",
      "investments:write",
    );
  });
  it("records the market price as the person's quote with date, nature and source", async () => {
    const asset = assetFor();
    const { service, stores } = useCase([asset]);
    await expect(
      service.recordQuotes("session-a", { assetIds: [asset.id] }),
    ).resolves.toMatchObject({
      counts: { recorded: 1, kept: 0, notFound: 0, unavailable: 0 },
      items: [{ assetId: asset.id, outcome: "recorded", date: "2026-11-04" }],
    });
    const { quotes } = await stores[tenants.a]!.read();
    expect(quotes).toEqual([
      expect.objectContaining({
        assetId: asset.id,
        date: "2026-11-04",
        price: "41.18",
        nature: "close",
        source: "brapi",
      }),
    ]);
    expect((await stores[tenants.b]!.read()).quotes).toEqual([]);
  });
  it("never overwrites a quote the person already has for that day", async () => {
    const asset = assetFor();
    const { service, stores } = useCase([asset]);
    await stores[tenants.a]!.change(null, (state) => {
      state.quotes.push({
        id: randomUUID(),
        version: 0,
        assetId: asset.id,
        date: "2026-11-04",
        price: "40",
        nature: "manual",
        source: "nota sintética",
      });
    });
    const once = await service.recordQuotes("session-a", {
      assetIds: [asset.id],
    });
    // Repeating is idempotent too.
    const twice = await service.recordQuotes("session-a", {
      assetIds: [asset.id],
    });
    expect(once.counts).toMatchObject({ recorded: 0, kept: 1 });
    expect(twice.counts).toMatchObject({ recorded: 0, kept: 1 });
    expect((await stores[tenants.a]!.read()).quotes).toEqual([
      expect.objectContaining({ price: "40", source: "nota sintética" }),
    ]);
    await expect(service.asset("session-a", asset.id)).resolves.toMatchObject({
      candidate: { existing: { price: "40", source: "nota sintética" } },
    });
  });
  it("without a list, covers only eligible assets with an open position", async () => {
    const held = assetFor();
    const idle = assetFor({ ticker: "OCIO3" });
    const noTicker = assetFor({ ticker: null });
    const archived = assetFor({ ticker: "ARQV3", archived: true });
    const { service, stores, market } = useCase([
      held,
      idle,
      noTicker,
      archived,
    ]);
    await stores[tenants.a]!.change(null, (state) => {
      state.declarations.push(
        holdingOf(held.id),
        holdingOf(noTicker.id),
        holdingOf(archived.id),
      );
    });
    const result = await service.recordQuotes("session-a", {});
    expect(market.quote).toHaveBeenCalledTimes(1);
    expect(result.items.map((i) => i.assetId)).toEqual([held.id]);
  });
  it("reports missing data per asset and stores nothing for it", async () => {
    const asset = assetFor();
    const missing = useCase([asset], {
      status: "not-found",
      source: "brapi",
      checkedAt: "2026-11-04T20:30:00.000Z",
    });
    await expect(
      missing.service.recordQuotes("session-a", { assetIds: [asset.id] }),
    ).resolves.toMatchObject({
      counts: { notFound: 1, recorded: 0 },
    });
    const failing = useCase([asset], {
      status: "unavailable",
      source: "brapi",
      failure: "rate-limited",
    });
    await expect(
      failing.service.recordQuotes("session-a", { assetIds: [asset.id] }),
    ).resolves.toMatchObject({
      items: [{ outcome: "unavailable", failure: "rate-limited", date: null }],
    });
    expect((await failing.stores[tenants.a]!.read()).quotes).toEqual([]);
  });
  it("refuses invalid requests and an unconfigured provider", async () => {
    const asset = assetFor();
    const { service } = useCase([asset]);
    for (const input of [
      { assetIds: [] },
      { assetIds: ["x"] },
      { assetIds: [asset.id], extra: true },
      { assetIds: Array.from({ length: 51 }, () => randomUUID()) },
    ])
      await expect(service.recordQuotes("session-a", input)).rejects.toEqual(
        new ApplicationFailure("invalid"),
      );
    const noTicker = assetFor({ ticker: null });
    const other = useCase([noTicker]);
    await expect(
      other.service.recordQuotes("session-a", { assetIds: [noTicker.id] }),
    ).rejects.toEqual(new ApplicationFailure("invalid"));
    const off = useCase([asset], undefined, { configured: false });
    await expect(off.service.recordQuotes("session-a", {})).rejects.toEqual(
      new ApplicationFailure("serviceUnavailable"),
    );
  });
});
