import { sql } from "drizzle-orm";
import type {
  InvestmentsRepository,
  InvestmentsState,
} from "@/modules/investments/application/investments";
import type { AccessContext } from "@/modules/access/application/access";
import { investmentsFromStored } from "@/modules/investments/domain/state";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import type { LedgerNeeds } from "@/modules/transactions/commands/needs";
import type { LedgerState } from "@/modules/transactions/domain/ledger";
import { PostgresLedger } from "./ledger";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";
import { collectionSpecs as specs } from "./collection-specs";
import { changeWithLedger } from "./with-ledger";

export class PostgresInvestments implements InvestmentsRepository {
  private readonly store: PostgresStateStore<InvestmentsState>;
  private readonly ledger: PostgresLedger;
  constructor(
    private readonly database: TenantDatabase,
    keys: TenantKeyService,
  ) {
    this.ledger = new PostgresLedger(database, keys);
    this.store = new PostgresStateStore<InvestmentsState>(
      database,
      keys,
      {
        assets: specs["investments.assets"],
        declarations: specs["investments.declarations"],
        quotes: specs["investments.quotes"],
        incomes: specs["investments.incomes"],
        items: specs["investments.netWorthItems"],
        operations: specs["investments.operations"],
        events: specs["investments.events"],
      },
      { read: "investments:read", write: "investments:write" },
      "investments",
    );
  }
  async read(context: AccessContext) {
    return investmentsFromStored(await this.store.read(context));
  }
  activeTickerIds(context: AccessContext, tickers: readonly string[]) {
    return this.database.run(context, "investments:read", async (tx) => {
      if (!tickers.length) return new Map<string, string>();
      const { rows } = await tx.execute(sql`
        SELECT id::text AS id, data->>'ticker' AS ticker
        FROM vintilha.invest_assets
        WHERE tenant_id = ${context.tenantId}::uuid
          AND data->>'archived' = 'false'
          AND data->>'ticker' IN (${sql.join(
            tickers.map((ticker) => sql`${ticker}`),
            sql`, `,
          )})
      `);
      return new Map(rows.map((row) => [String(row.ticker), String(row.id)]));
    });
  }
  // Changes see the stored class: upgrading there would version every legacy asset on any write.
  change<T>(context: AccessContext, change: (state: InvestmentsState) => T) {
    return this.store.change(context, change);
  }
  changeWithLedger<T>(
    context: AccessContext,
    ledgerContext: AccessContext,
    change: (state: InvestmentsState, ledger: LedgerState) => T,
    needs?: LedgerNeeds | ((state: InvestmentsState) => LedgerNeeds),
  ) {
    return changeWithLedger(
      { database: this.database, store: this.store, ledger: this.ledger },
      "investments:write",
      context,
      ledgerContext,
      change,
      needs,
    );
  }
}
