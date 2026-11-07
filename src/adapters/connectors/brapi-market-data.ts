import Decimal from "decimal.js";
import { ApplicationFailure } from "@/modules/access/application/access";
import {
  MarketDataFailure,
  type ConnectorStatus,
  type MarketDailyPrice,
  type MarketDataConnector,
  type MarketQuote,
  type MarketTicker,
} from "@/modules/connectors/ports";

/**
 * brapi REST API v2, without an SDK: only documented fields of `/api/v2/stocks/quote` and
 * `/api/v2/stocks/historical`. Payloads, status codes and field names stop here. Consulted on
 * 05/11/2026; see docs/dados-de-mercado.md.
 */
export const brapiHistoryRanges = [
  "1mo",
  "3mo",
  "6mo",
  "1y",
  "2y",
  "5y",
  "10y",
  "max",
] as const;
export type BrapiHistoryRange = (typeof brapiHistoryRanges)[number];
export interface BrapiConfiguration {
  token: string;
  baseUrl: string;
  /** Largest window the contracted plan accepts. The free plan stops at three months. */
  historyRange: BrapiHistoryRange;
  /** Simultaneous requests the plan allows per account (free: 1). */
  concurrency: number;
}
type Fetcher = typeof fetch;

const planCodes = new Set([
  "INVALID_RANGE",
  "INVALID_INTERVAL",
  "QUOTES_PER_REQUEST_EXCEEDED",
  "FEATURE_NOT_AVAILABLE",
  "MODULES_NOT_AVAILABLE",
]);
const symbolShape = /^[A-Z0-9]{3,12}$/u;
const subTypes: Record<string, MarketTicker["category"]> = {
  stock: "stock",
  unit: "unit",
  fii: "fii",
  etf: "etf",
  bdr: "bdr",
  "fi-infra": "fund",
  "fi-agro": "fund",
  fidc: "fund",
  fip: "fund",
};
/** Prefer a recognized `subType` to the broader `assetType`. */
export function brapiTickerCategory(subType: unknown, assetType: unknown) {
  if (typeof subType === "string" && Object.hasOwn(subTypes, subType))
    return subTypes[subType]!;
  if (assetType === "stock" || assetType === "bdr" || assetType === "fund")
    return assetType;
  return "other";
}

/** Exact decimal from a JSON number. Null for anything that is not a usable finite figure. */
function decimal(value: unknown, places: number, positive: boolean) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (positive && value <= 0) return null;
  const fixed = new Decimal(String(value))
    .toDecimalPlaces(places, Decimal.ROUND_HALF_EVEN)
    .toFixed();
  return fixed === "-0" ? "0" : fixed;
}
const plainText = (value: unknown) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f]/gu, "")
        .trim()
        .slice(0, 160) || null
    : null;
/** Session date on the B3 calendar for a Unix timestamp in seconds. */
export function sessionDate(seconds: number) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(seconds * 1000));
}
/** Relative wait in seconds, from either form of Retry-After; capped at one hour. */
function retryAfter(headers: Headers, now: number) {
  const value = headers.get("retry-after")?.trim();
  if (!value) return null;
  const seconds = /^\d+$/u.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - now) / 1000);
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds, 3600)
    : null;
}
const bodyOf = async (response: Response) => {
  try {
    return (await response.json()) as unknown;
  } catch {
    return undefined;
  }
};
const record = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

export class BrapiMarketData implements MarketDataConnector {
  readonly id = "market-data" as const;
  readonly source = "brapi";
  readonly configured = true;
  private running = 0;
  private readonly waiting: (() => void)[] = [];
  constructor(
    private readonly config: BrapiConfiguration,
    private readonly fetcher: Fetcher = fetch,
    private readonly clock: () => Date = () => new Date(),
    private readonly timeoutMs = 8000,
  ) {}
  /** Configuration is checked at composition; nothing here spends the monthly quota. */
  async status(): Promise<ConnectorStatus> {
    return { available: true };
  }
  private async slot() {
    if (this.running >= Math.max(1, this.config.concurrency))
      await new Promise<void>((resume) => this.waiting.push(resume));
    this.running += 1;
  }
  private release() {
    this.running -= 1;
    this.waiting.shift()?.();
  }
  /** Parsed body of a successful answer; null for a documented "no data" 404. */
  private async get(path: string, query: Record<string, string>) {
    const url = new URL(`${this.config.baseUrl}${path}`);
    for (const [name, value] of Object.entries(query))
      url.searchParams.set(name, value);
    await this.slot();
    let response: Response;
    try {
      response = await this.fetcher(url, {
        redirect: "error",
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: {
          accept: "application/json",
          authorization: `Bearer ${this.config.token}`,
        },
      });
    } catch (error) {
      const timedOut =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      throw new MarketDataFailure(timedOut ? "timeout" : "network");
    } finally {
      this.release();
    }
    if (response.ok) {
      const body = record(await bodyOf(response));
      if (!body || !Array.isArray(body.results))
        throw new MarketDataFailure("invalid-response");
      return body.results as unknown[];
    }
    const code = record(await bodyOf(response))?.code;
    if (response.status === 404) return null;
    if (response.status === 429)
      throw new MarketDataFailure(
        "rate-limited",
        retryAfter(response.headers, this.clock().getTime()),
      );
    if (response.status >= 500)
      throw new MarketDataFailure("provider-unavailable");
    if (response.status === 401) throw new MarketDataFailure("authentication");
    if (
      response.status === 403 ||
      (typeof code === "string" && planCodes.has(code))
    )
      throw new MarketDataFailure("plan-restricted");
    throw new MarketDataFailure("invalid-response");
  }
  async quote(symbol: string): Promise<MarketQuote | null> {
    const results = await this.get("/api/v2/stocks/quote", {
      symbols: symbol,
    });
    if (!results) return null;
    const found = results
      .map(record)
      .find(
        (item) =>
          item?.requestedSymbol === symbol ||
          (item?.requestedSymbol === undefined && item?.symbol === symbol),
      );
    // Tickers without data are left out of `results`.
    if (!found) return null;
    const data = record(found.data);
    if (!data) throw new MarketDataFailure("invalid-response");
    const price = decimal(data.regularMarketPrice, 6, true);
    const currency = data.currency;
    const time =
      typeof data.regularMarketTime === "string"
        ? Date.parse(data.regularMarketTime)
        : Number.NaN;
    if (
      !price ||
      typeof currency !== "string" ||
      !/^[A-Z]{3}$/u.test(currency) ||
      !Number.isFinite(time)
    )
      throw new MarketDataFailure("invalid-response");
    const answered =
      typeof found.symbol === "string" && symbolShape.test(found.symbol)
        ? found.symbol
        : symbol;
    return {
      symbol: answered,
      name: plainText(data.longName) ?? plainText(data.shortName),
      currency,
      price,
      previousClose: decimal(data.regularMarketPreviousClose, 6, true),
      changePercent: decimal(data.regularMarketChangePercent, 4, false),
      marketTime: new Date(time).toISOString(),
    };
  }
  async dailyHistory(symbol: string): Promise<MarketDailyPrice[] | null> {
    const results = await this.get("/api/v2/stocks/historical", {
      symbols: symbol,
      range: this.config.historyRange,
      interval: "1d",
      sortOrder: "asc",
    });
    if (!results) return null;
    const found = results
      .map(record)
      .find(
        (item) =>
          item?.requestedSymbol === symbol ||
          (item?.requestedSymbol === undefined && item?.symbol === symbol),
      );
    if (!found) return null;
    const series = record(found.data)?.historicalDataPrice;
    if (!Array.isArray(series)) throw new MarketDataFailure("invalid-response");
    const byDate = new Map<string, MarketDailyPrice>();
    for (const item of series.map(record)) {
      // Nullable in the schema: a session without a close is left out, never read as zero.
      const close = decimal(item?.close, 6, true);
      if (!item || !close || typeof item.date !== "number") continue;
      if (!Number.isFinite(item.date) || item.date <= 0) continue;
      const date = sessionDate(item.date);
      byDate.set(date, {
        date,
        close,
        adjustedClose: decimal(item.adjustedClose, 6, true),
      });
    }
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
  async events(): Promise<never> {
    // Dividends are outside the free plan; manual incomes do not depend on them.
    throw new ApplicationFailure("serviceUnavailable");
  }
}
