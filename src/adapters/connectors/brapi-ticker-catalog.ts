import {
  MarketDataFailure,
  type MarketTicker,
  type MarketTickerCatalogConnector,
} from "@/modules/connectors/ports";
import { brapiTickerCategory } from "./brapi-market-data";

const pageLimit = 2000;
const maxPages = 20;
const symbolShape = /^[A-Z0-9]{3,12}$/u;
type Fetcher = typeof fetch;

const record = (value: unknown) =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const text = (value: unknown) =>
  typeof value === "string"
    ? value
        .replace(/[\u0000-\u001f\u007f]/gu, "")
        .trim()
        .slice(0, 160) || null
    : null;

/**
 * Full ticker snapshot from the documented unauthenticated brapi catalog endpoint. This adapter
 * stores only ticker identity and class, never the quote summary returned with each row.
 */
export class BrapiTickerCatalog implements MarketTickerCatalogConnector {
  readonly source = "brapi";

  constructor(
    private readonly baseUrl = "https://brapi.dev",
    private readonly fetcher: Fetcher = fetch,
    private readonly timeoutMs = 8000,
  ) {}

  async listTickers(): Promise<MarketTicker[]> {
    const symbols = new Set<string>();
    const tickers: MarketTicker[] = [];
    let expectedPages: number | null = null;
    let expectedItems: number | null = null;
    let receivedItems = 0;

    for (let page = 1; page <= (expectedPages ?? 1); page++) {
      const body = await this.readPage(page);
      const pagination = record(body?.pagination);
      const results = body?.results;
      const currentPage = pagination?.page;
      const totalPages = pagination?.totalPages;
      const totalItems = pagination?.totalItems;
      const hasNextPage = pagination?.hasNextPage;
      if (
        !pagination ||
        !Array.isArray(results) ||
        currentPage !== page ||
        !Number.isSafeInteger(totalPages) ||
        (totalPages as number) < 1 ||
        (totalPages as number) > maxPages ||
        !Number.isSafeInteger(totalItems) ||
        (totalItems as number) < 1 ||
        typeof hasNextPage !== "boolean" ||
        hasNextPage !== page < (totalPages as number)
      )
        throw new MarketDataFailure("invalid-response");

      if (expectedPages === null) {
        expectedPages = totalPages as number;
        expectedItems = totalItems as number;
      } else if (expectedPages !== totalPages || expectedItems !== totalItems) {
        // A changing page count could otherwise replace a complete catalog with a partial one.
        throw new MarketDataFailure("invalid-response");
      }

      if (results.length === 0 || results.length > pageLimit)
        throw new MarketDataFailure("invalid-response");
      for (const raw of results) {
        const item = record(raw);
        const symbol = item?.symbol;
        if (
          !item ||
          typeof symbol !== "string" ||
          !symbolShape.test(symbol) ||
          typeof item.isActive !== "boolean" ||
          typeof item.currency !== "string" ||
          symbols.has(symbol)
        )
          throw new MarketDataFailure("invalid-response");
        symbols.add(symbol);
        receivedItems += 1;
        if (item.isActive && item.currency === "BRL")
          tickers.push({
            symbol,
            name: text(item.name) ?? text(item.longName),
            category: brapiTickerCategory(item.subType, item.assetType),
          });
      }
    }

    if (
      expectedItems === null ||
      receivedItems !== expectedItems ||
      tickers.length === 0
    )
      throw new MarketDataFailure("invalid-response");
    return tickers.sort((a, b) => a.symbol.localeCompare(b.symbol));
  }

  private async readPage(page: number) {
    const url = new URL("/api/v2/tickers", this.baseUrl);
    url.searchParams.set("limit", String(pageLimit));
    url.searchParams.set("page", String(page));
    url.searchParams.set("sortBy", "symbol");
    url.searchParams.set("sortOrder", "asc");
    let response: Response;
    try {
      response = await this.fetcher(url, {
        redirect: "error",
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: { accept: "application/json" },
      });
    } catch (error) {
      const timedOut =
        error instanceof Error &&
        (error.name === "TimeoutError" || error.name === "AbortError");
      throw new MarketDataFailure(timedOut ? "timeout" : "network");
    }
    if (!response.ok) {
      if (response.status === 429) throw new MarketDataFailure("rate-limited");
      if (response.status >= 500)
        throw new MarketDataFailure("provider-unavailable");
      throw new MarketDataFailure("invalid-response");
    }
    try {
      return record(await response.json());
    } catch {
      throw new MarketDataFailure("invalid-response");
    }
  }
}
