import { createClient } from "@redis/client";

const prefix = "vintilha:";

/**
 * One lazily opened Redis connection. Fails fast: with Redis down, commands are refused instead of
 * queued, and the caller uses its fallback. Client errors are swallowed without logging, since
 * they could carry the connection URL.
 */
export class RedisConnection {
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
    if (!this.client.isReady) throw new Error("Redis unavailable");
    return this.client;
  }
  /** Runs one command within the time allowed, with the namespaced key. */
  run<T>(
    key: string,
    command: (
      client: ReturnType<typeof createClient>,
      key: string,
    ) => Promise<T>,
  ): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    return Promise.race([
      this.ready().then((client) =>
        command(client as ReturnType<typeof createClient>, prefix + key),
      ),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Redis timeout")),
          this.timeoutMs,
        );
      }),
    ]).finally(() => clearTimeout(timer));
  }
  async close() {
    if (this.client.isOpen) await this.client.close().catch(() => {});
  }
}
