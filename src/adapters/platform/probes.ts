import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import type { Connector, ProductConnectorId } from "@/modules/connectors/ports";
import type {
  ServiceCheck,
  ServiceFailure,
  ServiceProbe,
} from "@/modules/administration/application/platform";
import type { EncryptionService } from "@/modules/protection/application/encryption";

const probeTimeout = 3000;
type Environment = Readonly<Record<string, string | undefined>>;

/** Only names and presence: a value, or its length, never leaves this function. */
export const configurationOf = (
  env: Environment,
  names: readonly string[],
): ServiceCheck["configuration"] =>
  names.map((name) => ({ name, present: !!env[name]?.trim() }));

function within<T>(work: Promise<T>) {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    work,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new ProbeTimeout()), probeTimeout);
    }),
  ]).finally(() => clearTimeout(timer));
}
class ProbeTimeout extends Error {}

/** The vendor's message can carry addresses or credentials, so only its kind is kept. */
function failureOf(error: unknown): ServiceFailure {
  if (error instanceof ProbeTimeout) return "timeout";
  const { code, name, $metadata } = (error ?? {}) as {
    code?: unknown;
    name?: unknown;
    $metadata?: { httpStatusCode?: number };
  };
  if (
    code === "28P01" ||
    code === "42501" ||
    name === "AccessDenied" ||
    name === "Forbidden" ||
    $metadata?.httpStatusCode === 401 ||
    $metadata?.httpStatusCode === 403
  )
    return "denied";
  if (
    typeof code === "string" &&
    ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "ETIMEDOUT"].includes(code)
  )
    return "unreachable";
  return "failed";
}

async function measured(
  base: Pick<ServiceCheck, "id" | "group" | "provider" | "configuration">,
  work: () => Promise<string | void>,
): Promise<ServiceCheck> {
  const started = performance.now();
  try {
    const provider = await within(work());
    return {
      ...base,
      provider: provider || base.provider,
      state: "operational",
      latencyMs: Math.round(performance.now() - started),
      failure: null,
    };
  } catch (error) {
    return {
      ...base,
      state: "unavailable",
      latencyMs: null,
      failure: failureOf(error),
    };
  }
}

export class DatabaseProbe implements ServiceProbe {
  constructor(
    private readonly pool: Pool,
    private readonly env: Environment,
  ) {}
  check() {
    return measured(
      {
        id: "database",
        group: "infrastructure",
        provider: "PostgreSQL",
        configuration: configurationOf(this.env, ["DATABASE_URL"]),
      },
      async () => {
        const { rows } = await this.pool.query<{ version: string }>(
          "SELECT current_setting('server_version') AS version",
        );
        const major = rows[0]?.version.split(" ")[0];
        return major ? `PostgreSQL ${major}` : undefined;
      },
    );
  }
}

const storageVariables = [
  "OBJECT_STORAGE_ENDPOINT",
  "OBJECT_STORAGE_REGION",
  "OBJECT_STORAGE_BUCKET",
  "OBJECT_STORAGE_ACCESS_KEY_ID",
  "OBJECT_STORAGE_SECRET_ACCESS_KEY",
];
export class ObjectStorageProbe implements ServiceProbe {
  constructor(
    private readonly storage: { reachable(): Promise<void> } | null,
    private readonly env: Environment,
  ) {}
  async check(): Promise<ServiceCheck> {
    const base = {
      id: "object-storage",
      group: "infrastructure",
      provider: "S3",
      configuration: configurationOf(this.env, storageVariables),
    } as const;
    if (!this.storage)
      return {
        ...base,
        state: "notConfigured",
        latencyMs: null,
        failure: null,
      };
    return measured(base, () => this.storage!.reachable());
  }
}

/** A full seal and open: proves the key provider answers, not merely that it was configured. */
export class KeyProviderProbe implements ServiceProbe {
  constructor(
    private readonly encryption: EncryptionService,
    private readonly provider: "local" | "gcp-kms",
    private readonly installationId: string,
    private readonly env: Environment,
  ) {}
  check() {
    return measured(
      {
        id: "key-provider",
        group: "infrastructure",
        provider:
          this.provider === "gcp-kms" ? "Google Cloud KMS" : "Local KEK",
        configuration: configurationOf(
          this.env,
          this.provider === "gcp-kms"
            ? ["ENCRYPTION_KEY_PROVIDER", "GCP_KMS_KEY_NAME"]
            : ["ENCRYPTION_KEY_PROVIDER", "LOCAL_KEK_PATH"],
        ),
      },
      async () => {
        const scope = {
          tenantId: this.installationId,
          entityId: randomUUID(),
          purpose: "administration-health-probe",
          version: 1,
        };
        const sample = Buffer.from("health-probe");
        const opened = await this.encryption.open(
          scope,
          await this.encryption.seal(scope, sample),
        );
        if (!sample.equals(Buffer.from(opened))) throw new Error("mismatch");
      },
    );
  }
}

const connectorDetails: Record<
  Exclude<ProductConnectorId, "open-finance">,
  { provider: string; variables: readonly string[] }
> = {
  "market-data": { provider: "brapi", variables: ["BRAPI_API_TOKEN"] },
  ai: { provider: "OpenAI", variables: ["OPENAI_API_KEY", "OPENAI_MODEL"] },
};
/** Names what the chosen provider needs; with none chosen, the choice itself is what is missing. */
function openFinanceDetails(env: Environment) {
  const provider = env.OPEN_FINANCE_PROVIDER?.trim();
  if (provider === "pluggy")
    return {
      provider: "Pluggy",
      variables: [
        "OPEN_FINANCE_PROVIDER",
        "PLUGGY_CLIENT_ID",
        "PLUGGY_CLIENT_SECRET",
        "PLUGGY_ITEMS",
        "PLUGGY_OWNER_EMAIL",
      ],
    };
  if (provider !== "polp")
    return { provider: "Open Finance", variables: ["OPEN_FINANCE_PROVIDER"] };
  const mode = env.POLP_MODE === "production" ? "PRODUCTION" : "SANDBOX";
  return {
    provider: "Polp / Celcoin v2",
    variables: [
      "OPEN_FINANCE_PROVIDER",
      "POLP_MODE",
      `POLP_${mode}_CLIENT_ID`,
      `POLP_${mode}_CLIENT_SECRET`,
    ],
  };
}
/** Asks the same port the product uses, so this screen cannot disagree with the "unavailable" notices. */
export class ConnectorProbe implements ServiceProbe {
  constructor(
    private readonly connector: Connector & { id: ProductConnectorId },
    private readonly env: Environment,
  ) {}
  async check(): Promise<ServiceCheck> {
    const details =
      this.connector.id === "open-finance"
        ? openFinanceDetails(this.env)
        : connectorDetails[this.connector.id];
    const base = {
      id: this.connector.id,
      group: "external",
      provider: details.provider,
      configuration: configurationOf(this.env, details.variables),
      latencyMs: null,
      failure: null,
    } as const;
    const started = performance.now();
    try {
      const status = await within(this.connector.status());
      if (status.available)
        return {
          ...base,
          state: "operational",
          latencyMs: Math.round(performance.now() - started),
        };
      if (status.reason === "provider-error")
        return { ...base, state: "unavailable", failure: "failed" };
      return {
        ...base,
        state:
          status.reason === "not-implemented"
            ? "notImplemented"
            : "notConfigured",
      };
    } catch (error) {
      return { ...base, state: "unavailable", failure: failureOf(error) };
    }
  }
}
