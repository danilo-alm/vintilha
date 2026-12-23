/** Process boundaries only. No connection, provisioning or implicit local defaults. */
import {
  isProductionHomologation,
  privateRuntimeAllowed,
} from "./private-runtime";

export type ProcessKind = "web" | "worker" | "migrations" | "maintenance";
type Environment = Readonly<Record<string, string | undefined>>;

export class ConfigurationFailure extends Error {
  readonly variables: readonly string[];
  constructor(variables: string[]) {
    const names = [...new Set(variables)].sort();
    super(`Invalid configuration: ${names.join(", ")}`);
    this.name = "ConfigurationFailure";
    this.variables = names;
  }
}

export function assertRuntimeIsolation(env: Environment) {
  const forbidden = ["DATABASE_MIGRATIONS_URL", "DATABASE_ADMIN_URL"].filter(
    (name) => !!env[name]?.trim(),
  );
  if (forbidden.length) throw new ConfigurationFailure(forbidden);
}

export function databaseConfiguration(kind: ProcessKind, env: Environment) {
  if (kind === "web" || kind === "worker") assertRuntimeIsolation(env);
  // Only the worker talks to the e-mail provider; the web has no reason to hold its key.
  if (kind === "web" && env.BREVO_API_KEY?.trim())
    throw new ConfigurationFailure(["BREVO_API_KEY"]);
  const name =
    kind === "migrations"
      ? "DATABASE_MIGRATIONS_URL"
      : kind === "maintenance"
        ? "DATABASE_ADMIN_URL"
        : kind === "worker" && env.DATABASE_WORKER_URL?.trim()
          ? "DATABASE_WORKER_URL"
          : "DATABASE_URL";
  const connectionString = env[name]?.trim();
  try {
    if (!connectionString || /[<>]/u.test(connectionString)) throw new Error();
    const url = new URL(connectionString);
    if (
      !["postgres:", "postgresql:"].includes(url.protocol) ||
      !url.hostname ||
      url.pathname.length < 2 ||
      url.hash
    )
      throw new Error();
  } catch {
    // Never attach URL, validation input or a vendor error as cause.
    throw new ConfigurationFailure([name]);
  }
  return { connectionString: connectionString!, source: name };
}

export function keyProviderConfiguration(env: Environment) {
  if (env.ENCRYPTION_KEY_PROVIDER === "gcp-kms") {
    if (
      !/^projects\/[^/\s<>]+\/locations\/[^/\s<>]+\/keyRings\/[^/\s<>]+\/cryptoKeys\/[^/\s<>]+$/u.test(
        env.GCP_KMS_KEY_NAME ?? "",
      )
    )
      throw new ConfigurationFailure(["GCP_KMS_KEY_NAME"]);
    return { provider: "gcp-kms" as const, keyName: env.GCP_KMS_KEY_NAME! };
  }
  if (env.ENCRYPTION_KEY_PROVIDER !== "local" || !privateRuntimeAllowed(env))
    throw new ConfigurationFailure(["ENCRYPTION_KEY_PROVIDER"]);
  // A path is configuration, never a supplied/default master key.
  if (!env.LOCAL_KEK_PATH?.startsWith("/"))
    throw new ConfigurationFailure(["LOCAL_KEK_PATH"]);
  return { provider: "local" as const, path: env.LOCAL_KEK_PATH };
}

export const marketDataVariables = ["MARKET_DATA_PROVIDER", "BRAPI_API_TOKEN"];
const brapiRanges = ["1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "max"];
/** https, or http on loopback for a test double only. No credentials or query in the address. */
function providerBaseUrl(value: string | undefined, fallback: string) {
  if (!value?.trim()) return fallback;
  const url = new URL(value);
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(url.protocol === "https:" || (url.protocol === "http:" && loopback))
  )
    throw new Error();
  return url.href.replace(/\/+$/u, "");
}
const boundedInteger = (
  value: string | undefined,
  fallback: number,
  min: number,
  max: number,
) => {
  if (!value?.trim()) return fallback;
  if (!/^\d+$/u.test(value.trim())) return null;
  const parsed = Number(value.trim());
  return parsed >= min && parsed <= max ? parsed : null;
};
export type MarketDataConfiguration =
  | { provider: "none" }
  | { provider: "invalid"; variables: string[] }
  | {
      provider: "brapi";
      token: string;
      baseUrl: string;
      historyRange: "1mo" | "3mo" | "6mo" | "1y" | "2y" | "5y" | "10y" | "max";
      concurrency: number;
      quoteSeconds: number;
    };
/**
 * Never throws: market data complements the portfolio, so a broken setup leaves the screens
 * saying the service is unavailable instead of taking the web down.
 */
export function marketDataConfiguration(
  env: Environment,
): MarketDataConfiguration {
  const provider = env.MARKET_DATA_PROVIDER?.trim();
  const token = env.BRAPI_API_TOKEN?.trim() ?? "";
  if (!provider || provider === "none") return { provider: "none" };
  if (provider !== "brapi")
    return { provider: "invalid", variables: ["MARKET_DATA_PROVIDER"] };
  // The documented default: the provider is chosen, the key is not there yet.
  if (!token) return { provider: "none" };
  const invalid: string[] = [];
  if (!/^[\x21-\x7e]{8,512}$/u.test(token)) invalid.push("BRAPI_API_TOKEN");
  let baseUrl = "";
  try {
    baseUrl = providerBaseUrl(env.BRAPI_API_BASE_URL, "https://brapi.dev");
  } catch {
    invalid.push("BRAPI_API_BASE_URL");
  }
  const historyRange = env.BRAPI_HISTORY_RANGE?.trim() || "3mo";
  if (!brapiRanges.includes(historyRange)) invalid.push("BRAPI_HISTORY_RANGE");
  const concurrency = boundedInteger(env.BRAPI_MAX_CONCURRENCY, 1, 1, 16);
  if (concurrency === null) invalid.push("BRAPI_MAX_CONCURRENCY");
  // Below the plan's delay a new request returns the same figure: 15 minutes is the fastest plan.
  const quoteSeconds = boundedInteger(
    env.MARKET_QUOTE_TTL_SECONDS,
    1800,
    900,
    86_400,
  );
  if (quoteSeconds === null) invalid.push("MARKET_QUOTE_TTL_SECONDS");
  if (invalid.length) return { provider: "invalid", variables: invalid };
  return {
    provider: "brapi",
    token,
    baseUrl,
    historyRange: historyRange as "3mo",
    concurrency: concurrency!,
    quoteSeconds: quoteSeconds!,
  };
}
/** Null without Redis: the durable archive alone still avoids repeated provider calls. */
export function marketCacheUrl(env: Environment) {
  const value = env.REDIS_URL?.trim();
  if (!value) return { url: null };
  try {
    const url = new URL(value);
    if (!["redis:", "rediss:"].includes(url.protocol) || !url.hostname)
      throw new Error();
    return { url: value };
  } catch {
    return { url: null, invalid: true as const };
  }
}

/**
 * Off in development unless asked for, so tests and seeds are not slowed down. A production build
 * always has limits; only the synthetic homologation stack may switch them off.
 */
export function requestLimitsEnabled(env: Environment) {
  const choice = env.REQUEST_LIMITS?.trim();
  if (env.NODE_ENV !== "production") return choice === "on";
  return !(choice === "off" && isProductionHomologation(env));
}
/** Anyone may sign up. Real production opens it only on an explicit word, like a shop its door. */
export function registrationOpen(env: Environment) {
  const choice = env.REGISTRATION?.trim();
  return privateRuntimeAllowed(env) ? choice !== "closed" : choice === "open";
}
/**
 * The header in which the proxy in front writes the caller's address. Unset, no address is trusted:
 * a client can send any X-Forwarded-For it likes.
 */
export function clientAddress(
  request: Request,
  env: Environment = process.env,
) {
  const header = env.CLIENT_ADDRESS_HEADER?.trim();
  if (!header || !/^[A-Za-z0-9-]+$/u.test(header)) return null;
  // The proxy appends, so only the last value is its own.
  return request.headers.get(header)?.split(",").at(-1)?.trim() || null;
}

/** The public ticker catalog endpoint has no token; only its worker receives this address. */
export function marketTickerCatalogConfiguration(env: Environment) {
  if (env.MARKET_CATALOG_SYNC_ENABLED?.trim() !== "true")
    return { enabled: false as const };
  try {
    return {
      enabled: true as const,
      baseUrl: providerBaseUrl(
        env.MARKET_CATALOG_BASE_URL,
        "https://brapi.dev",
      ),
    };
  } catch {
    throw new ConfigurationFailure(["MARKET_CATALOG_BASE_URL"]);
  }
}

export const emailVariables = [
  "EMAIL_PROVIDER",
  "BREVO_API_KEY",
  "EMAIL_FROM_ADDRESS",
  "EMAIL_FROM_NAME",
] as const;
const emailShape = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/u;
const nameShape = /^[^\r\n<>"]{1,70}$/u;
function emailBaseUrl(value: string | undefined) {
  if (!value?.trim()) return "https://api.brevo.com/v3";
  const url = new URL(value);
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(url.protocol === "https:" || (url.protocol === "http:" && loopback))
  )
    throw new Error();
  return url.href.replace(/\/+$/u, "");
}
export type EmailConfiguration =
  | { provider: "none" }
  | { provider: "invalid"; variables: string[] }
  | {
      provider: "brevo";
      apiKey: string;
      baseUrl: string;
      sender: { address: string; name: string };
      replyTo: string | null;
    };
/** Never throws: a broken e-mail setup must not take the worker's other tasks down with it. */
export function emailConfiguration(env: Environment): EmailConfiguration {
  const provider = env.EMAIL_PROVIDER?.trim();
  if (!provider) return { provider: "none" };
  if (provider !== "brevo")
    return { provider: "invalid", variables: ["EMAIL_PROVIDER"] };
  const invalid: string[] = [];
  const apiKey = env.BREVO_API_KEY?.trim() ?? "";
  if (!apiKey || /\s/u.test(apiKey)) invalid.push("BREVO_API_KEY");
  const address = env.EMAIL_FROM_ADDRESS?.trim().toLowerCase() ?? "";
  if (!emailShape.test(address)) invalid.push("EMAIL_FROM_ADDRESS");
  const name = env.EMAIL_FROM_NAME?.trim() ?? "";
  if (!nameShape.test(env.EMAIL_FROM_NAME ?? "") || !name)
    invalid.push("EMAIL_FROM_NAME");
  const replyTo = env.EMAIL_REPLY_TO?.trim() || null;
  if (replyTo && !emailShape.test(replyTo)) invalid.push("EMAIL_REPLY_TO");
  let baseUrl = "";
  try {
    baseUrl = emailBaseUrl(env.BREVO_API_BASE_URL);
  } catch {
    invalid.push("BREVO_API_BASE_URL");
  }
  if (invalid.length) return { provider: "invalid", variables: invalid };
  return {
    provider: "brevo",
    apiKey,
    baseUrl,
    sender: { address, name },
    replyTo,
  };
}
