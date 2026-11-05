import type {
  InvestmentsRepository,
  InvestmentsState,
} from "@/modules/investments/application/investments";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";

const byAsset = { column: "asset_id", field: "assetId" } as const;
export class PostgresInvestments implements InvestmentsRepository {
  private readonly store: PostgresStateStore<InvestmentsState>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<InvestmentsState>(
      database,
      keys,
      {
        assets: { table: "invest_assets", purpose: "invest-asset" },
        declarations: {
          table: "invest_declarations",
          purpose: "invest-declaration",
          secret: ["quantity", "costTotal", "history"],
          parent: byAsset,
        },
        quotes: {
          table: "invest_quotes",
          purpose: "invest-quote",
          parent: byAsset,
        },
        incomes: {
          table: "invest_incomes",
          purpose: "invest-income",
          secret: ["unitValue", "total", "eligibleQuantity"],
          parent: byAsset,
        },
        items: {
          table: "networth_items",
          purpose: "networth-item",
          secret: ["value", "principal", "history", "debt"],
        },
        operations: {
          table: "invest_operations",
          purpose: "invest-operation",
          secret: ["quantity", "unitPrice", "costs"],
          parent: byAsset,
          softDelete: true,
        },
        events: {
          table: "invest_events",
          purpose: "invest-event",
          parent: byAsset,
          softDelete: true,
        },
      },
      { read: "investments:read", write: "investments:write" },
      "investments",
    );
  }
  read(context: AccessContext) {
    return this.store.read(context);
  }
  change<T>(context: AccessContext, change: (state: InvestmentsState) => T) {
    return this.store.change(context, change);
  }
}
