import type { Pool } from "pg";
import { BrapiMarketData } from "@/adapters/connectors/brapi-market-data";
import { unavailableConnectors } from "@/adapters/connectors/unavailable";
import { PostgresMarketArchive } from "@/adapters/postgres/market-archive";
import {
  noMarketCache,
  RedisMarketCache,
} from "@/adapters/market-data/redis-cache";
import {
  defaultMarketCachePolicy,
  MarketData,
} from "@/modules/market-data/application/market-data";
import type { MarketDataConnector } from "@/modules/connectors/ports";
import { marketCacheUrl, marketDataConfiguration } from "./runtime-config";

type Environment = Readonly<Record<string, string | undefined>>;

/** The only place that knows which provider and which caches back the market reads. */
export function composeMarketData(pool: Pool, env: Environment = process.env) {
  const config = marketDataConfiguration(env);
  const connector: MarketDataConnector =
    config.provider === "brapi"
      ? new BrapiMarketData({
          token: config.token,
          baseUrl: config.baseUrl,
          historyRange: config.historyRange,
          concurrency: config.concurrency,
        })
      : unavailableConnectors.marketData;
  const { url } = marketCacheUrl(env);
  const cache = url ? new RedisMarketCache(url) : noMarketCache;
  const market = new MarketData(
    connector,
    new PostgresMarketArchive(pool),
    cache,
    {
      ...defaultMarketCachePolicy,
      ...(config.provider === "brapi"
        ? { quoteSeconds: config.quoteSeconds }
        : {}),
    },
  );
  return { connector, market, cacheConfigured: !!url };
}
