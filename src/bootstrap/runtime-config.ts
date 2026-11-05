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
