import { isApplicationFailure } from "@/modules/access/application/access";
import { ProvisioningFailure } from "@/modules/access/application/provisioning";
import { ProtectionFailure } from "@/modules/protection/application/encryption";

/** Translate allowlisted pg metadata; never preserve message, detail, SQL or cause. */
export function provisioningPersistenceFailure(
  error: unknown,
): ProvisioningFailure {
  if (error instanceof ProvisioningFailure) return error;
  if (error instanceof ProtectionFailure)
    return new ProvisioningFailure(["protectionUnavailable"]);
  if (isApplicationFailure(error))
    return new ProvisioningFailure([
      error.code === "conflict"
        ? "emailExists"
        : error.code === "forbidden"
          ? "operationalIdentity"
          : "unavailable",
    ]);
  const metadata =
    error && typeof error === "object"
      ? (error as { code?: unknown; constraint?: unknown })
      : {};
  switch (metadata.code) {
    case "23505":
      return new ProvisioningFailure([
        metadata.constraint === "one_platform_administrator"
          ? "administratorExists"
          : metadata.constraint === "records_model_lookup_key"
            ? "emailExists"
            : "unavailable",
      ]);
    case "42P01":
    case "3F000":
    case "42703":
      return new ProvisioningFailure(["schemaOutdated"]);
    case "42501":
      return new ProvisioningFailure(["databasePermissions"]);
    case "28P01":
    case "28000":
      return new ProvisioningFailure(["databaseAuthentication"]);
    case "ECONNREFUSED":
    case "ENOTFOUND":
    case "EAI_AGAIN":
    case "ETIMEDOUT":
    case "ECONNRESET":
    case "EHOSTUNREACH":
    case "EPIPE":
    case "57P01":
    case "57P02":
    case "57P03":
      return new ProvisioningFailure(["databaseUnavailable"]);
  }
  if (
    typeof metadata.code === "string" &&
    /^08[A-Z0-9]{3}$/.test(metadata.code)
  )
    return new ProvisioningFailure(["databaseUnavailable"]);
  return new ProvisioningFailure(["unavailable"]);
}
