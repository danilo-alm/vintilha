import { createHash, randomUUID } from "node:crypto";
import { PolpOpenFinanceConnector } from "@/adapters/connectors/polp-open-finance";
import { PluggyOpenFinanceConnector } from "@/adapters/connectors/pluggy-open-finance";
import { PostgresOpenFinance } from "@/adapters/postgres/open-finance";
import { OpenFinance } from "@/modules/open-finance/application";
import type { IdentityAccess } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import type { TenantDatabase } from "@/adapters/postgres/tenant-database";
import type { financialServices } from "./financial-services";
import { openFinanceConfiguration } from "./open-finance-config";

export function financeReferenceId(value: string) {
  const hex = createHash("sha256")
    .update(`vintilha:open-finance:v1:${value}`)
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
/** With no provider chosen the connector stays unconfigured: it never reaches the network. */
export function createOpenFinanceConnector(
  env: Readonly<Record<string, string | undefined>> = process.env,
  transport: typeof fetch = fetch,
) {
  const config = openFinanceConfiguration(env);
  return config.provider === "pluggy"
    ? new PluggyOpenFinanceConnector(config, transport)
    : new PolpOpenFinanceConnector(config.mode, config, transport);
}
/**
 * `isUser` answers whether an actor is the person behind an e-mail. The worker has no access to
 * identities and passes none: it only continues what the web already let that person link.
 */
export function composeOpenFinance(
  access: IdentityAccess,
  database: TenantDatabase,
  keys: TenantKeyService,
  services: Pick<
    ReturnType<typeof financialServices>,
    "accounts" | "ledger" | "cards" | "investments" | "balances"
  >,
  env: Readonly<Record<string, string | undefined>> = process.env,
  transport: typeof fetch = fetch,
  isUser?: (actorId: string, email: string) => Promise<boolean>,
) {
  const config = openFinanceConfiguration(env);
  const connector = createOpenFinanceConnector(env, transport);
  const ownerEmail = config.provider === "pluggy" ? config.ownerEmail : null;
  return {
    connector,
    service: new OpenFinance(
      access,
      new PostgresOpenFinance(database, keys),
      connector,
      services,
      {
        id: randomUUID,
        now: () => new Date().toISOString(),
        referenceId: financeReferenceId,
      },
      ownerEmail && isUser
        ? (context) => isUser(context.actorId, ownerEmail)
        : undefined,
    ),
  };
}
