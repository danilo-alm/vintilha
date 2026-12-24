import type {
  CardsRepository,
  CardsState,
} from "@/modules/cards/application/cards";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import type { LedgerNeeds } from "@/modules/transactions/commands/needs";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import { PostgresLedger } from "./ledger";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";
import { collectionSpecs as specs } from "./collection-specs";
import { changeWithLedger } from "./with-ledger";

export class PostgresCards implements CardsRepository {
  private readonly store: PostgresStateStore<CardsState>;
  private readonly ledger: PostgresLedger;
  constructor(
    private readonly database: TenantDatabase,
    keys: TenantKeyService,
  ) {
    this.ledger = new PostgresLedger(database, keys);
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
  changeWithLedger<T>(
    context: AccessContext,
    ledgerContext: AccessContext,
    change: (state: CardsState, ledger: LedgerState) => T,
    needs?: LedgerNeeds | ((state: CardsState) => LedgerNeeds),
  ) {
    return changeWithLedger(
      { database: this.database, store: this.store, ledger: this.ledger },
      "cards:write",
      context,
      ledgerContext,
      change,
      needs,
    );
  }
}
