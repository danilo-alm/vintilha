import { createHash, randomUUID } from "node:crypto";
import { PluggyOpenFinanceConnector } from "@/adapters/connectors/pluggy-open-finance";
import { PostgresFinanceKeys } from "@/adapters/postgres/finance-keys";
import { PostgresOpenFinance } from "@/adapters/postgres/open-finance";
import { OpenFinance } from "@/modules/open-finance/application";
import type { FinanceKeys } from "@/modules/open-finance/ports";
import type { IdentityAccess } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import type { TenantDatabase } from "@/adapters/postgres/tenant-database";
import type { financialServices } from "./financial-services";
import { isProductionHomologation } from "./private-runtime";

type Environment = Readonly<Record<string, string | undefined>>;

export function financeReferenceId(value: string) {
  const hex = createHash("sha256")
    .update(`vintilha:open-finance:v1:${value}`)
    .digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
/** D-50: development and homologation hold made-up data, so they take only Pluggy's test banks. */
export const financeTestOnly = (env: Environment = process.env) =>
  env.NODE_ENV !== "production" || isProductionHomologation(env);

/** No key comes from the environment: each person saves their own, and only their space uses them. */
export function composeOpenFinance(
  access: IdentityAccess,
  database: TenantDatabase,
  keys: TenantKeyService,
  services: Pick<
    ReturnType<typeof financialServices>,
    "accounts" | "ledger" | "cards" | "investments" | "balances"
  >,
  env: Environment = process.env,
  transport: typeof fetch = fetch,
) {
  const testOnly = financeTestOnly(env);
  return new OpenFinance(
    access,
    new PostgresOpenFinance(database, keys),
    new PostgresFinanceKeys(database, keys),
    (own: FinanceKeys) =>
      new PluggyOpenFinanceConnector(own, { testOnly }, transport),
    services,
    {
      id: randomUUID,
      now: () => new Date().toISOString(),
      referenceId: financeReferenceId,
      testOnly,
    },
  );
}
