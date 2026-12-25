import { sql } from "drizzle-orm";
import type { AccessContext } from "@/modules/access/application/access";
import type {
  FinanceConnection,
  FinanceRepository,
  FinanceState,
} from "@/modules/open-finance/ports";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore } from "./state-store";
import type { TenantDatabase } from "./tenant-database";
import { internalSpecs } from "./collection-specs";
type StoredConnection = FinanceConnection & { values: Record<string, string> };
/** Metadata remains queryable; exact financial strings live only in the envelope. */
export function splitFinanceConnection(
  connection: FinanceConnection,
): StoredConnection {
  const copy = structuredClone(connection) as StoredConnection;
  copy.values = {};
  const split = (
    resources: import("@/modules/open-finance/ports").FinanceResource[],
    prefix: string,
  ) =>
    resources.forEach((resource, index) => {
      for (const key of ["balance", "quantity", "unitPrice"] as const) {
        if (resource[key] !== null)
          copy.values[`${prefix}${index}:${key}`] = resource[key];
        resource[key] = null;
      }
      if (resource.creditLimit != null) {
        copy.values[`${prefix}${index}:creditLimit`] = resource.creditLimit;
        resource.creditLimit = null;
      }
      resource.bills?.forEach((bill, billIndex) => {
        copy.values[`${prefix}${index}:bill:${billIndex}`] = bill.total;
        bill.total = "";
      });
      resource.transactions.forEach((transaction, txIndex) => {
        if (transaction.amount !== null)
          copy.values[`${prefix}${index}:transaction:${txIndex}`] =
            transaction.amount;
        transaction.amount = null;
        if (transaction.investment)
          for (const key of ["quantity", "unitPrice", "costs"] as const) {
            const value = transaction.investment[key];
            if (value !== null)
              copy.values[`${prefix}${index}:transaction:${txIndex}:${key}`] =
                value;
            transaction.investment[key] = null;
          }
      });
    });
  split(copy.preview?.resources ?? [], "");
  split(copy.collection?.resources ?? [], "work:");
  return copy;
}
export function joinFinanceConnection(
  stored: StoredConnection,
): FinanceConnection {
  const { values, ...connection } = structuredClone(stored);
  const join = (
    resources: import("@/modules/open-finance/ports").FinanceResource[],
    prefix: string,
  ) =>
    resources.forEach((resource, index) => {
      for (const key of ["balance", "quantity", "unitPrice"] as const)
        resource[key] = values[`${prefix}${index}:${key}`] ?? null;
      if (resource.creditLimit !== undefined)
        resource.creditLimit = values[`${prefix}${index}:creditLimit`] ?? null;
      resource.bills?.forEach((bill, billIndex) => {
        bill.total = values[`${prefix}${index}:bill:${billIndex}`]!;
      });
      resource.transactions.forEach((transaction, txIndex) => {
        transaction.amount =
          values[`${prefix}${index}:transaction:${txIndex}`] ?? null;
        if (transaction.investment)
          for (const key of ["quantity", "unitPrice", "costs"] as const)
            transaction.investment[key] =
              values[`${prefix}${index}:transaction:${txIndex}:${key}`] ?? null;
      });
    });
  join(connection.preview?.resources ?? [], "");
  join(connection.collection?.resources ?? [], "work:");
  return connection;
}
export class PostgresOpenFinance implements FinanceRepository {
  private readonly store: PostgresStateStore<{
    connections: StoredConnection[];
  }>;
  constructor(
    private readonly database: TenantDatabase,
    keys: TenantKeyService,
  ) {
    this.store = new PostgresStateStore<{ connections: StoredConnection[] }>(
      database,
      keys,
      { connections: internalSpecs.financeConnections },
      { read: "accounts:read", write: "accounts:write" },
      "finance-state",
    );
  }
  async read(context: AccessContext): Promise<FinanceState> {
    const state = await this.store.read(context);
    return { connections: state.connections.map(joinFinanceConnection) };
  }
  exclusive<T>(
    context: AccessContext,
    readContext: AccessContext,
    operation: (
      read: () => Promise<FinanceState>,
      save: (state: FinanceState) => Promise<void>,
    ) => Promise<T>,
  ): Promise<T> {
    return this.database.run(
      context,
      "accounts:write",
      async (tx) => {
        // Separate store transactions keep the lock while application services use their repositories.
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${context.tenantId}:finance-flow`},0))`,
        );
        return operation(
          () => this.read(readContext),
          (state) =>
            this.store.change(context, (next) => {
              next.connections = state.connections.map(splitFinanceConnection);
            }),
        );
      },
      [{ context: readContext, capability: "accounts:read" }],
    );
  }
}
