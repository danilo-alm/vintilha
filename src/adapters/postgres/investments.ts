import { sql } from "drizzle-orm";
import type {
  InvestmentsRepository,
  InvestmentsState,
} from "@/modules/investments/application/investments";
import type { AccessContext } from "@/modules/access/application/access";
import { normalizeAssetClass } from "@/modules/investments/domain/portfolio";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";
import { collectionSpecs as specs } from "./collection-specs";

export class PostgresInvestments implements InvestmentsRepository {
  private readonly store: PostgresStateStore<InvestmentsState>;
  constructor(
    private readonly database: TenantDatabase,
    keys: TenantKeyService,
  ) {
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
    return upgrade(await this.store.read(context));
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
}

/** Records written before ON and PN shares merged into one class read as that class. */
function upgrade(state: InvestmentsState) {
  for (const asset of state.assets)
    asset.assetClass = normalizeAssetClass(asset.assetClass);
  return state;
}
