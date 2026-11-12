import type { BalanceRepository } from "@/modules/balances/application/balances";
import {
  toBalanceReference,
  type BalancesState,
} from "@/modules/balances/domain/balance";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";
import { collectionSpecs as specs } from "./collection-specs";

export class PostgresBalances implements BalanceRepository {
  private readonly store: PostgresStateStore<BalancesState>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<BalancesState>(
      database,
      keys,
      { references: specs["balances.references"] },
      { read: "balances:read", write: "balances:write" },
      "balances",
    );
  }
  async list(context: AccessContext) {
    return (await this.store.read(context)).references.map(toBalanceReference);
  }
  change<T>(context: AccessContext, change: (state: BalancesState) => T) {
    return this.store.change(context, change);
  }
}
