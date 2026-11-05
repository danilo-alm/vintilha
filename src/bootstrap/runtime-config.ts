/** Process boundaries only. No connection, provisioning or implicit local defaults. */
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
  if (env.ENCRYPTION_KEY_PROVIDER !== "local" || env.NODE_ENV === "production")
    throw new ConfigurationFailure(["ENCRYPTION_KEY_PROVIDER"]);
  // A path is configuration, never a supplied/default master key.
  if (!env.LOCAL_KEK_PATH?.startsWith("/"))
    throw new ConfigurationFailure(["LOCAL_KEK_PATH"]);
  return { provider: "local" as const, path: env.LOCAL_KEK_PATH };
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
