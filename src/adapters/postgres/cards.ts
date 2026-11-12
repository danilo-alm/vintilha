import type {
  CardsRepository,
  CardsState,
} from "@/modules/cards/application/cards";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";
import { collectionSpecs as specs } from "./collection-specs";

export class PostgresCards implements CardsRepository {
  private readonly store: PostgresStateStore<CardsState>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<CardsState>(
      database,
      keys,
      {
        cards: specs["cards.cards"],
        charges: specs["cards.charges"],
        obligations: specs["cards.obligations"],
      },
      { read: "cards:read", write: "cards:write" },
      "cards",
    );
  }
  read(context: AccessContext) {
    return this.store.read(context);
  }
  change<T>(context: AccessContext, change: (state: CardsState) => T) {
    return this.store.change(context, change);
  }
}
