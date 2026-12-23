import { randomUUID } from "node:crypto";
import { RedisConnection } from "@/adapters/redis/connection";
import type { MarketFastCache } from "@/modules/market-data/application/ports";

/** Compare-and-delete: a lock expired and taken by another process is never released by us. */
const unlockScript =
  "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";

/** First cache layer over Redis; when it fails, the caller reads the PostgreSQL archive. */
export class RedisMarketCache implements MarketFastCache {
  private readonly redis: RedisConnection;
  constructor(url: string, timeoutMs?: number) {
    this.redis = new RedisConnection(url, timeoutMs);
  }
  get(key: string) {
    return this.redis.run(key, (client, name) => client.get(name));
  }
  async set(key: string, value: string, ttlSeconds: number) {
    await this.redis.run(key, (client, name) =>
      client.set(name, value, {
        expiration: { type: "EX", value: ttlSeconds },
      }),
    );
  }
  async lock(key: string, ttlMs: number) {
    const token = randomUUID();
    const reply = await this.redis.run(key, (client, name) =>
      client.set(name, token, {
        condition: "NX",
        expiration: { type: "PX", value: ttlMs },
      }),
    );
    return reply === "OK" ? token : null;
  }
  async unlock(key: string, token: string) {
    await this.redis.run(key, (client, name) =>
      client.eval(unlockScript, { keys: [name], arguments: [token] }),
    );
  }
  close() {
    return this.redis.close();
  }
}

/** Without Redis configured: every read misses and no lock is shared beyond the process. */
export const noMarketCache: MarketFastCache = {
  get: async () => null,
  set: async () => {},
  lock: async () => {
    throw new Error("No shared lock");
  },
  unlock: async () => {},
};
