import { randomUUID } from "node:crypto";
import { createClient } from "@redis/client";
import type { MarketFastCache } from "@/modules/market-data/application/ports";

/** Compare-and-delete: a lock expired and taken by another process is never released by us. */
const unlockScript =
  "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end";
const prefix = "vintilha:";

/**
 * First cache layer over Redis. Fails fast: with Redis down, commands are refused instead of
 * queued, and the caller reads the PostgreSQL archive. Client errors are swallowed without
 * logging, since they could carry the connection URL.
 */
export class RedisMarketCache implements MarketFastCache {
  private readonly client;
  private connecting: Promise<unknown> | undefined;
  constructor(
    url: string,
    private readonly timeoutMs = 500,
  ) {
    this.client = createClient({
      url,
      disableOfflineQueue: true,
      socket: {
        connectTimeout: 1000,
        reconnectStrategy: (retries: number) =>
          Math.min(250 * 2 ** retries, 30_000),
      },
    });
    this.client.on("error", () => {});
  }
  private async ready() {
    if (!this.client.isOpen)
      this.connecting ??= this.client.connect().catch((error: unknown) => {
        this.connecting = undefined;
        throw error;
      });
    await this.connecting;
    if (!this.client.isReady) throw new Error("Cache unavailable");
    return this.client;
  }
  private within<T>(work: () => Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    return Promise.race([
      work(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Cache timeout")),
          this.timeoutMs,
        );
      }),
    ]).finally(() => clearTimeout(timer));
  }
  get(key: string) {
    return this.within(async () => (await this.ready()).get(prefix + key));
  }
  async set(key: string, value: string, ttlSeconds: number) {
    await this.within(async () =>
      (await this.ready()).set(prefix + key, value, {
        expiration: { type: "EX", value: ttlSeconds },
      }),
    );
  }
  async lock(key: string, ttlMs: number) {
    const token = randomUUID();
    const reply = await this.within(async () =>
      (await this.ready()).set(prefix + key, token, {
        condition: "NX",
        expiration: { type: "PX", value: ttlMs },
      }),
    );
    return reply === "OK" ? token : null;
  }
  async unlock(key: string, token: string) {
    await this.within(async () =>
      (await this.ready()).eval(unlockScript, {
        keys: [prefix + key],
        arguments: [token],
      }),
    );
  }
  async close() {
    if (this.client.isOpen) await this.client.close().catch(() => {});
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
