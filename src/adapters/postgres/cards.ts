import type {
  CardsRepository,
  CardsState,
} from "@/modules/cards/application/cards";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";

export class PostgresCards implements CardsRepository {
  private readonly store: PostgresStateStore<CardsState>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<CardsState>(
      database,
      keys,
      {
        cards: { table: "cards", purpose: "card", secret: ["creditLimit"] },
        charges: {
          table: "card_charges",
          purpose: "card-charge",
          secret: ["amount"],
          parent: { column: "card_id", field: "cardId" },
          softDelete: true,
        },
        obligations: {
          table: "card_obligations",
          purpose: "card-obligation",
          secret: ["financedAmount", "installmentAmount"],
          parent: { column: "card_id", field: "cardId" },
          softDelete: true,
        },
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
