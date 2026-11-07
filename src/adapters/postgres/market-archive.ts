import type { Pool } from "pg";
import type {
  MarketDailyPrice,
  MarketDataFailureCode,
  MarketQuote,
  MarketTicker,
} from "@/modules/connectors/ports";
import type {
  MarketArchive,
  MarketLookup,
  StoredTickerSearch,
  StoredHistory,
  StoredQuote,
} from "@/modules/market-data/application/ports";

/** numeric comes back as text; drop the zeros a column scale or arithmetic may add. */
const exact = (value: string | null) =>
  value === null
    ? null
    : value.includes(".")
      ? value.replace(/\.?0+$/u, "")
      : value;
const instant = (value: Date | string) => new Date(value).toISOString();
/** Oldest sessions first; bounded so one symbol never grows a response without limit. */
const historyLimit = 2600;

/**
 * The durable layer of the market cache, in the `vintilha_market` schema. No tenant context: the
 * rows are public data shared by the installation, and the web role can add and update them only.
 */
export class PostgresMarketArchive implements MarketArchive {
  constructor(private readonly pool: Pool) {}
  private async lookup(
    source: string,
    symbol: string,
    kind: "quote" | "daily",
  ) {
    const { rows } = await this.pool.query<{
      outcome: MarketLookup["outcome"];
      checked_at: Date;
      series_from: string | null;
    }>(
      `SELECT outcome, checked_at, series_from::text AS series_from FROM vintilha_market.lookups
        WHERE source=$1 AND symbol=$2 AND kind=$3`,
      [source, symbol, kind],
    );
    const row = rows[0];
    return row
      ? {
          lookup: { outcome: row.outcome, checkedAt: instant(row.checked_at) },
          seriesFrom: row.series_from,
        }
      : { lookup: null, seriesFrom: null };
  }
  async quote(source: string, symbol: string): Promise<StoredQuote> {
    const [{ lookup }, { rows }] = await Promise.all([
      this.lookup(source, symbol, "quote"),
      this.pool.query<{
        answered_symbol: string;
        name: string | null;
        currency: string;
        price: string;
        previous_close: string | null;
        change_percent: string | null;
        market_time: Date;
        fetched_at: Date;
      }>(
        `SELECT answered_symbol, name, currency, price::text, previous_close::text,
                change_percent::text, market_time, fetched_at
           FROM vintilha_market.quotes WHERE source=$1 AND symbol=$2`,
        [source, symbol],
      ),
    ]);
    const row = rows[0];
    if (!row) return { quote: null, fetchedAt: null, lookup };
    const quote: MarketQuote = {
      symbol: row.answered_symbol,
      name: row.name,
      currency: row.currency,
      price: exact(row.price)!,
      previousClose: exact(row.previous_close),
      changePercent: exact(row.change_percent),
      marketTime: instant(row.market_time),
    };
    return { quote, fetchedAt: instant(row.fetched_at), lookup };
  }
  async saveQuote(
    source: string,
    symbol: string,
    quote: MarketQuote | null,
    at: string,
  ) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      if (quote)
        await client.query(
          `INSERT INTO vintilha_market.quotes(source, symbol, answered_symbol, name, currency, price,
             previous_close, change_percent, market_time, fetched_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
           ON CONFLICT (source, symbol) DO UPDATE SET answered_symbol=EXCLUDED.answered_symbol,
             name=EXCLUDED.name, currency=EXCLUDED.currency, price=EXCLUDED.price,
             previous_close=EXCLUDED.previous_close, change_percent=EXCLUDED.change_percent,
             market_time=EXCLUDED.market_time, fetched_at=EXCLUDED.fetched_at
           WHERE vintilha_market.quotes.fetched_at <= EXCLUDED.fetched_at`,
          [
            source,
            symbol,
            quote.symbol,
            quote.name,
            quote.currency,
            quote.price,
            quote.previousClose,
            quote.changePercent,
            quote.marketTime,
            at,
          ],
        );
      await this.saveLookup(
        client,
        source,
        symbol,
        "quote",
        quote ? "found" : "not-found",
        at,
        null,
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  private saveLookup(
    client: { query: Pool["query"] },
    source: string,
    symbol: string,
    kind: "quote" | "daily",
    outcome: MarketLookup["outcome"],
    at: string,
    restartAt: string | null,
  ) {
    // An older answer arriving late never replaces a newer one.
    return client.query(
      `INSERT INTO vintilha_market.lookups(source, symbol, kind, outcome, checked_at, series_from)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (source, symbol, kind) DO UPDATE SET outcome=EXCLUDED.outcome,
         checked_at=EXCLUDED.checked_at,
         series_from=COALESCE(EXCLUDED.series_from, vintilha_market.lookups.series_from)
       WHERE vintilha_market.lookups.checked_at <= EXCLUDED.checked_at`,
      [source, symbol, kind, outcome, at, restartAt],
    );
  }
  async history(source: string, symbol: string): Promise<StoredHistory> {
    const { lookup, seriesFrom } = await this.lookup(source, symbol, "daily");
    const { rows } = await this.pool.query<{
      trade_date: string;
      close: string;
      adjusted_close: string | null;
    }>(
      `SELECT trade_date::text AS trade_date, close::text, adjusted_close::text FROM (
         SELECT trade_date, close, adjusted_close FROM vintilha_market.daily_prices
          WHERE source=$1 AND symbol=$2 AND ($3::date IS NULL OR trade_date >= $3::date)
          ORDER BY trade_date DESC LIMIT $4) recent
        ORDER BY trade_date`,
      [source, symbol, seriesFrom, historyLimit],
    );
    const prices: MarketDailyPrice[] = rows.map((row) => ({
      date: row.trade_date,
      close: exact(row.close)!,
      adjustedClose: exact(row.adjusted_close),
    }));
    return { prices, lookup };
  }
  async saveHistory(
    source: string,
    symbol: string,
    prices: MarketDailyPrice[] | null,
    at: string,
    restartAt: string | null,
  ) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      if (prices?.length)
        await client.query(
          `INSERT INTO vintilha_market.daily_prices(source, symbol, trade_date, close, adjusted_close, fetched_at)
           SELECT $1, $2, day, close, adjusted, $6
             FROM unnest($3::date[], $4::numeric[], $5::numeric[]) AS t(day, close, adjusted)
           ON CONFLICT (source, symbol, trade_date) DO UPDATE SET close=EXCLUDED.close,
             adjusted_close=EXCLUDED.adjusted_close, fetched_at=EXCLUDED.fetched_at
           WHERE vintilha_market.daily_prices.fetched_at <= EXCLUDED.fetched_at`,
          [
            source,
            symbol,
            prices.map((p) => p.date),
            prices.map((p) => p.close),
            prices.map((p) => p.adjustedClose),
            at,
          ],
        );
      // An empty answer is not proof that history vanished: what is stored stays.
      await this.saveLookup(
        client,
        source,
        symbol,
        "daily",
        prices === null ? "not-found" : "found",
        at,
        restartAt,
      );
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async searchTickers(
    source: string,
    query: string,
    limit: number,
  ): Promise<StoredTickerSearch> {
    const { rows: states } = await this.pool.query<{
      last_success_at: Date;
    }>(
      `SELECT last_success_at FROM vintilha_market.ticker_catalog_sync
        WHERE source=$1 AND last_success_at IS NOT NULL LIMIT 1`,
      [source],
    );
    const state = states[0];
    if (!state) return { source: null, checkedAt: null, tickers: [] };
    const pattern = `%${query}%`;
    const prefix = `${query}%`;
    const { rows } = await this.pool.query<{
      symbol: string;
      name: string | null;
      category: MarketTicker["category"];
    }>(
      `SELECT symbol, name, category
         FROM vintilha_market.ticker_catalog
        WHERE source=$1 AND is_active AND (symbol ILIKE $2 OR name ILIKE $2)
        ORDER BY CASE
          WHEN symbol=$3 THEN 0
          WHEN symbol ILIKE $4 THEN 1
          WHEN name ILIKE $4 THEN 2
          ELSE 3 END, symbol
        LIMIT $5`,
      [source, pattern, query, prefix, limit],
    );
    return {
      source,
      checkedAt: instant(state.last_success_at),
      tickers: rows,
    };
  }

  async claimTickerCatalogSync(
    source: string,
    now: string,
    leaseUntil: string,
  ) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO vintilha_market.ticker_catalog_sync(source)
         VALUES ($1) ON CONFLICT (source) DO NOTHING`,
        [source],
      );
      const { rows } = await client.query(
        `UPDATE vintilha_market.ticker_catalog_sync
            SET last_attempt_at=$2, lease_until=$3, lease_token=gen_random_uuid()
          WHERE source=$1 AND next_attempt_at <= $2
            AND (lease_until IS NULL OR lease_until <= $2)
          RETURNING lease_token::text AS lease_token`,
        [source, now, leaseUntil],
      );
      await client.query("COMMIT");
      return rows[0]?.lease_token ?? null;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async saveTickerCatalog(
    source: string,
    tickers: readonly MarketTicker[],
    at: string,
    nextAttemptAt: string,
    leaseToken: string,
  ) {
    if (!tickers.length) throw new Error("Empty ticker catalog snapshot");
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `INSERT INTO vintilha_market.ticker_catalog
           (source,symbol,name,category,is_active,last_seen_at)
         SELECT $1,symbol,name,category,true,$5
           FROM unnest($2::text[],$3::text[],$4::text[])
                AS t(symbol,name,category)
         ON CONFLICT (source,symbol) DO UPDATE SET
           name=EXCLUDED.name, category=EXCLUDED.category, is_active=true,
           last_seen_at=EXCLUDED.last_seen_at
         WHERE vintilha_market.ticker_catalog.last_seen_at <= EXCLUDED.last_seen_at`,
        [
          source,
          tickers.map((ticker) => ticker.symbol),
          tickers.map((ticker) => ticker.name),
          tickers.map((ticker) => ticker.category),
          at,
        ],
      );
      await client.query(
        `UPDATE vintilha_market.ticker_catalog
            SET is_active=false
          WHERE source=$1 AND is_active AND NOT (symbol = ANY($2::text[]))`,
        [source, tickers.map((ticker) => ticker.symbol)],
      );
      const { rows } = await client.query(
        `UPDATE vintilha_market.ticker_catalog_sync
            SET last_success_at=$2, next_attempt_at=$3, lease_until=NULL,
                lease_token=NULL, active_count=$4, last_failure_code=NULL
          WHERE source=$1 AND lease_token=$5::uuid
          RETURNING source`,
        [source, at, nextAttemptAt, tickers.length, leaseToken],
      );
      if (rows.length !== 1) throw new Error("Ticker catalog lease expired");
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async failTickerCatalogSync(
    source: string,
    failure: MarketDataFailureCode,
    nextAttemptAt: string,
    leaseToken: string,
  ) {
    await this.pool.query(
      `UPDATE vintilha_market.ticker_catalog_sync
          SET lease_until=NULL, lease_token=NULL,
              last_failure_code=$2, next_attempt_at=$3
        WHERE source=$1 AND lease_token=$4::uuid`,
      [source, failure, nextAttemptAt, leaseToken],
    );
  }
}
