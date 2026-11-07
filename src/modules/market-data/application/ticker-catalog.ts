import {
  MarketDataFailure,
  type MarketDataFailureCode,
  type MarketTicker,
  type MarketTickerCatalogConnector,
} from "@/modules/connectors/ports";
import type { MarketArchive } from "./ports";

const dayMs = 24 * 60 * 60 * 1000;
const retryMs = 60 * 60 * 1000;
const leaseMs = 10 * 60 * 1000;

export type TickerCatalogSyncResult =
  | { status: "skipped" }
  | { status: "updated"; count: number }
  | { status: "failed"; failure: MarketDataFailureCode };

/**
 * Refreshes the complete public ticker catalog at most once per day. This is a metadata sync only;
 * prices stay on demand through MarketData. Failed or partial snapshots never replace good rows.
 */
export class MarketTickerCatalogSync {
  constructor(
    private readonly connector: MarketTickerCatalogConnector,
    private readonly archive: MarketArchive,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async runIfDue(): Promise<TickerCatalogSyncResult> {
    const now = this.clock();
    const at = now.toISOString();
    const leaseToken = await this.archive.claimTickerCatalogSync(
      this.connector.source,
      at,
      new Date(now.getTime() + leaseMs).toISOString(),
    );
    if (!leaseToken) return { status: "skipped" };

    let tickers: MarketTicker[];
    try {
      tickers = await this.connector.listTickers();
      if (
        !tickers.length ||
        tickers.some(
          (ticker) =>
            !/^[A-Z0-9]{3,12}$/u.test(ticker.symbol) ||
            !["stock", "unit", "fii", "etf", "bdr", "fund", "other"].includes(
              ticker.category,
            ),
        ) ||
        new Set(tickers.map((ticker) => ticker.symbol)).size !== tickers.length
      )
        throw new MarketDataFailure("invalid-response");
    } catch (error) {
      const failure =
        error instanceof MarketDataFailure
          ? error.code
          : "provider-unavailable";
      await this.archive.failTickerCatalogSync(
        this.connector.source,
        failure,
        new Date(now.getTime() + retryMs).toISOString(),
        leaseToken,
      );
      return { status: "failed", failure };
    }

    await this.archive.saveTickerCatalog(
      this.connector.source,
      tickers,
      at,
      new Date(now.getTime() + dayMs).toISOString(),
      leaseToken,
    );
    return { status: "updated", count: tickers.length };
  }
}
