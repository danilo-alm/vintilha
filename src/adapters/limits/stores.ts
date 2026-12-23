import { RedisConnection } from "@/adapters/redis/connection";
import type { LimitStore } from "@/modules/limits/limits";

/** Counts within this process. Expired keys leave as others arrive, so it cannot grow forever. */
export class MemoryLimitStore implements LimitStore {
  private readonly entries = new Map<
    string,
    { count: number; until: number }
  >();
  constructor(
    private readonly now: () => number = Date.now,
    private readonly capacity = 50_000,
  ) {}
  async hit(key: string, seconds: number) {
    const now = this.now();
    let entry = this.entries.get(key);
    if (!entry || entry.until <= now) {
      if (this.entries.size >= this.capacity) this.prune(now);
      entry = { count: 0, until: now + seconds * 1000 };
      this.entries.delete(key);
      this.entries.set(key, entry);
    }
    entry.count += 1;
    return {
      count: entry.count,
      resetSeconds: Math.ceil((entry.until - now) / 1000),
    };
  }
  async clear(key: string) {
    this.entries.delete(key);
  }
  private prune(now: number) {
    for (const [key, entry] of this.entries)
      if (entry.until <= now) this.entries.delete(key);
    // Still full of live keys: the oldest go first.
    for (const key of this.entries.keys()) {
      if (this.entries.size < this.capacity) break;
      this.entries.delete(key);
    }
  }
}

/** One step, so two processes never read the same count or leave a key without expiry. */
const hitScript =
  "local n = redis.call('INCR', KEYS[1]) if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end return {n, redis.call('PTTL', KEYS[1])}";

/** Shared by every web process. With Redis out, each process keeps counting on its own. */
export class RedisLimitStore implements LimitStore {
  private readonly redis: RedisConnection;
  constructor(
    url: string,
    private readonly fallback: LimitStore = new MemoryLimitStore(),
    timeoutMs?: number,
  ) {
    this.redis = new RedisConnection(url, timeoutMs);
  }
  async hit(key: string, seconds: number) {
    try {
      const [count, left] = (await this.redis.run(key, (client, name) =>
        client.eval(hitScript, {
          keys: [name],
          arguments: [String(seconds * 1000)],
        }),
      )) as [number, number];
      return { count, resetSeconds: Math.ceil(left / 1000) };
    } catch {
      return this.fallback.hit(key, seconds);
    }
  }
  async clear(key: string) {
    await this.fallback.clear(key);
    await this.redis
      .run(key, (client, name) => client.del(name))
      .catch(() => {});
  }
  close() {
    return this.redis.close();
  }
}
