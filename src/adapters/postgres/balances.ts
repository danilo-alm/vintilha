import type { BalanceRepository } from "@/modules/balances/application/balances";
import type {
  BalanceReference,
  BalanceReferenceDetails,
  BalanceReferenceRevision,
} from "@/modules/balances/domain/balance";
import {
  ApplicationFailure,
  type AccessContext,
} from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore, type Versioned } from "./state-store";
import type { TenantDatabase } from "./tenant-database";

/** The reference id is the account id (one reference per account). */
interface Stored extends Versioned {
  date: string;
  amount: string;
  note: string;
  recordedAt: string;
  history: BalanceReferenceRevision[];
}
export class PostgresBalances implements BalanceRepository {
  private readonly store: PostgresStateStore<{ references: Stored[] }>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<{ references: Stored[] }>(
      database,
      keys,
      {
        references: {
          table: "balance_references",
          purpose: "balance-reference",
          // The date is readable; the balance and the revisions (which repeat balances) are sealed.
          secret: ["amount", "history"],
        },
      },
      { read: "balances:read", write: "balances:write" },
      "balances",
    );
  }
  private view(item: Stored): BalanceReference {
    return {
      accountId: item.id,
      version: item.version,
      date: item.date,
      amount: item.amount,
      note: item.note,
      recordedAt: item.recordedAt,
      history: item.history,
    };
  }
  async list(context: AccessContext) {
    return (await this.store.read(context)).references.map((i) => this.view(i));
  }
  async save(
    context: AccessContext,
    accountId: string,
    expectedVersion: number | null,
    details: BalanceReferenceDetails,
    recordedAt: string,
  ) {
    return this.store
      .change(context, (state) => {
        const found = state.references.find((i) => i.id === accountId);
        if (!found) {
          if (expectedVersion !== null)
            throw new ApplicationFailure("conflict");
          const item: Stored = {
            id: accountId,
            version: 0,
            ...details,
            recordedAt,
            history: [],
          };
          state.references.push(item);
          return item;
        }
        if (found.version !== expectedVersion)
          throw new ApplicationFailure("conflict");
        found.history = [
          ...found.history,
          {
            version: found.version,
            recordedAt: found.recordedAt,
            date: found.date,
            amount: found.amount,
            note: found.note,
          },
        ];
        Object.assign(found, details, { recordedAt });
        return found;
      })
      .then((item) => this.view(item));
  }
}
