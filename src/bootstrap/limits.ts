import { createHmac } from "node:crypto";
import { MemoryLimitStore, RedisLimitStore } from "@/adapters/limits/stores";
import {
  CountedLimits,
  noLimits,
  type RequestLimits,
} from "@/modules/limits/limits";
import { marketCacheUrl, requestLimitsEnabled } from "./runtime-config";

type Environment = Readonly<Record<string, string | undefined>>;

/** Counters hold a keyed digest, never an e-mail, address, session or person's id. */
export function composeLimits(
  secret: string,
  env: Environment = process.env,
): RequestLimits {
  if (!requestLimitsEnabled(env)) return noLimits;
  const { url } = marketCacheUrl(env);
  return new CountedLimits(
    url ? new RedisLimitStore(url) : new MemoryLimitStore(),
    (subject) =>
      createHmac("sha256", secret)
        .update(`request-limits:${subject}`)
        .digest("base64url"),
  );
}
