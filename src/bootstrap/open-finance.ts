import { createHash, randomUUID } from "node:crypto";
import { PolpOpenFinanceConnector } from "@/adapters/connectors/polp-open-finance";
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
export function composeOpenFinance(
  access: IdentityAccess,
  database: TenantDatabase,
  keys: TenantKeyService,
  services: Pick<
    ReturnType<typeof financialServices>,
    "accounts" | "ledger" | "cards" | "investments"
  >,
  env: Readonly<Record<string, string | undefined>> = process.env,
  transport: typeof fetch = fetch,
) {
  const config = openFinanceConfiguration(env);
  const connector = new PolpOpenFinanceConnector(
    config.mode,
    config,
    transport,
  );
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
    ),
  };
}
