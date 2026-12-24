import { sql, type SQL } from "drizzle-orm";
import type {
  EntryNeeds,
  LedgerNeeds,
} from "@/modules/transactions/commands/needs";
import type { LedgerRepository } from "@/modules/transactions/application/ledger";
import type {
  Attachment,
  BatchChange,
  Dismissal,
  ImportBatch,
  Label,
  Reconciliation,
  LedgerState,
  RemovedEntry,
  Rule,
  SavedView,
} from "@/modules/transactions/domain/ledger";
import type { FxRate } from "@/modules/currencies/domain/fx";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import {
  PostgresStateStore,
  type LoadPlan,
  type Versioned,
} from "./state-store";
import {
  partialRows,
  partialState,
  rowsOf,
  UndeclaredRead,
} from "./partial-state";
import type { TenantDatabase, TenantTransaction } from "./tenant-database";
import { collectionSpecs as specs, internalSpecs } from "./collection-specs";
import {
  entryFromRecord,
  entryToRecord,
  type EntryRecord,
} from "@/modules/transactions/domain/ledger";

type StoredEntry = EntryRecord & Versioned;
type StoredLabel = Label & Versioned;
interface Tombstone {
  deletedAt: string;
}
interface StoredRequest extends Versioned {
  entryId: string;
  fingerprint: string;
}
interface Rows {
  entries: StoredEntry[];
  labels: StoredLabel[];
  requests: StoredRequest[];
  rules: Rule[];
  views: SavedView[];
  batches: BatchChange[];
  rates: FxRate[];
  dismissals: Dismissal[];
  attachments: Attachment[];
  reconciliations: Reconciliation[];
  imports: ImportBatch[];
}

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu;
/** Ids come from a request; one that is not an id names nothing, as in a whole read. */
const ids = (values: readonly (string | undefined)[]) =>
  values.filter((value): value is string => !!value && uuid.test(value));
const within = (values: readonly string[]) =>
  values.length
    ? sql`id IN (${sql.join(
        values.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})`
    : sql`false`;

/**
 * The declared entries in SQL. It may bring more rows than the command keeps, never fewer: each
 * condition repeats the command's own over readable columns, and row security still applies.
 */
function entriesWhere(needs: EntryNeeds, tenantId: string): SQL {
  const own = sql`tenant_id = ${tenantId}::uuid`;
  const any: SQL[] = [within(ids(needs.ids ?? []))];
  const [request] = ids([needs.request]);
  if (request)
    any.push(
      sql`id IN (SELECT entry_id FROM vintilha.ledger_requests WHERE ${own} AND id = ${request}::uuid)`,
    );
  if (needs.payment)
    any.push(
      sql`(data->'cardPayment'->>'cardId' = ${needs.payment.cardId} AND data->'cardPayment'->>'cycle' = ${needs.payment.cycle})`,
    );
  if (needs.label)
    any.push(
      sql`(data->>'categoryId' = ${needs.label} OR data->'tagIds' @> ${JSON.stringify([needs.label])}::jsonb OR data->'splits' @> ${JSON.stringify([{ categoryId: needs.label }])}::jsonb)`,
    );
  const [batch] = ids([needs.batch]);
  if (batch)
    any.push(
      sql`id::text IN (SELECT item->>'entryId' FROM vintilha.ledger_batches, jsonb_array_elements(data->'items') AS item WHERE ${own} AND id = ${batch}::uuid)`,
    );
  if (needs.conferredBy)
    any.push(sql`data->>'reconciliationId' = ${needs.conferredBy}`);
  const [period] = ids([needs.periodOf]);
  if (period) {
    const of = (field: string) =>
      sql`(SELECT data->>${field}::text FROM vintilha.reconciliations WHERE ${own} AND id = ${period}::uuid)`;
    const inside = (account: SQL, date: SQL) =>
      sql`(${account} = ${of("accountId")} AND ${date} >= ${of("from")} AND ${date} <= ${of("to")})`;
    any.push(
      inside(sql`account_id::text`, sql`entry_date`),
      inside(sql`data->>'destinationAccountId'`, sql`dest_date`),
    );
  }
  return sql.join(any, sql` OR `);
}
/** The fields the entries were chosen by, as an entry nobody has: what a search may look at. */
function entryFields(needs: EntryNeeds) {
  return {
    ...(needs.payment ? { cardPayment: null } : {}),
    ...(needs.label ? { categoryId: null, tagIds: [], splits: null } : {}),
    ...(needs.conferredBy ? { reconciliationId: null } : {}),
    ...(needs.periodOf
      ? {
          kind: "expense",
          amount: "0",
          currency: "BRL",
          accountId: "",
          date: "",
          direction: null,
        }
      : {}),
  };
}
function planOf(needs: LedgerNeeds, tenantId: string): LoadPlan<Rows> {
  const plan: LoadPlan<Rows> = {};
  for (const key of needs.whole ?? []) plan[key] = "all";
  if (needs.entries)
    plan.entries = { matching: entriesWhere(needs.entries, tenantId) };
  if (needs.request) plan.requests = { ids: ids([needs.request]) };
  if (needs.importBatch) plan.imports = { ids: ids([needs.importBatch]) };
  return plan;
}

/**
 * Dates, categories, accounts, kinds, status and descriptions are readable columns so SQL can filter
 * them. Only the amount and the audit snapshots (which repeat amounts) are sealed.
 */
export class PostgresLedger implements LedgerRepository {
  private readonly store: PostgresStateStore<Rows>;
  constructor(database: TenantDatabase, keys: TenantKeyService) {
    this.store = new PostgresStateStore<Rows>(
      database,
      keys,
      {
        entries: specs["ledger.entries"],
        labels: specs["ledger.labels"],
        requests: internalSpecs.ledgerRequests,
        rules: specs["ledger.rules"],
        views: specs["ledger.views"],
        batches: specs["ledger.batches"],
        rates: specs["ledger.rates"],
        dismissals: specs["ledger.reviewDismissals"],
        attachments: specs["ledger.attachments"],
        reconciliations: specs["ledger.reconciliations"],
        imports: specs["ledger.imports"],
      },
      { read: "ledger:read", write: "ledger:write" },
      "ledger",
    );
  }
  async readLedger(
    context: AccessContext,
    range?: { from?: string; to?: string },
    include?: readonly "imports"[],
  ): Promise<LedgerState> {
    const rows = await this.store.read(context, { range, include });
    return {
      ...rows,
      entries: rows.entries.map((e) => entryFromRecord(e, context.tenantId)),
      requests: {},
    };
  }
  async changeLedger<T>(
    context: AccessContext,
    change: (state: LedgerState, removed: RemovedEntry | null) => T,
    options?: { removedEntryId?: string; needs?: LedgerNeeds },
  ): Promise<T> {
    const id = options?.removedEntryId;
    const needs = options?.needs;
    return this.store.change(
      context,
      async (rows, tombstones, tx) =>
        this.applyChange(
          context,
          rows,
          (state) => change(state, this.removedEntry(context, tombstones)),
          needs && { needs, held: await this.held(tx, context, needs) },
        ),
      id
        ? {
            entries: { ids: [id] },
            attachments: { where: { field: "entryId", value: id } },
          }
        : undefined,
      needs && planOf(needs, context.tenantId),
    );
  }
  /** Entries the tenant holds, for the limit; counting opens nothing. */
  private async held(
    tx: TenantTransaction,
    context: AccessContext,
    needs: LedgerNeeds,
  ) {
    if (!needs.entryRoom) return 0;
    const { rows } = await tx.execute(
      sql`SELECT count(*)::int AS held FROM vintilha.ledger_entries WHERE tenant_id = ${context.tenantId}::uuid AND data->>'deletedAt' IS NULL`,
    );
    return Number(rows[0]!.held);
  }
  /** Attachments removed on their own, at another moment, stay removed: their file is gone. */
  private removedEntry(
    context: AccessContext,
    { entries, attachments }: Partial<Rows>,
  ): RemovedEntry | null {
    const row = entries?.[0] as (StoredEntry & Tombstone) | undefined;
    if (!row) return null;
    const { deletedAt: removedAt, ...record } = row;
    return {
      entry: entryFromRecord(record, context.tenantId),
      attachments: ((attachments ?? []) as (Attachment & Tombstone)[])
        .filter((item) => item.deletedAt === removedAt)
        .map(({ deletedAt, ...item }) => {
          void deletedAt;
          return item;
        }),
      removedAt,
    };
  }
  /** Called only inside an authorized unit of work that also holds the ledger lock. */
  async changeLedgerIn<T>(
    tx: TenantTransaction,
    context: AccessContext,
    change: (state: LedgerState) => T,
    needs?: LedgerNeeds,
  ): Promise<T> {
    return this.store.changeIn(
      tx,
      context,
      async (rows) =>
        this.applyChange(
          context,
          rows,
          change,
          needs && { needs, held: await this.held(tx, context, needs) },
        ),
      undefined,
      needs && planOf(needs, context.tenantId),
    );
  }
  private applyChange<T>(
    context: AccessContext,
    rows: Rows,
    change: (state: LedgerState) => T,
    partial?: { needs: LedgerNeeds; held: number },
  ): T {
    const { entries, requests, ...rest } = rows;
    const state: Partial<LedgerState> = { ...rest };
    if (entries)
      state.entries = entries.map((e) => entryFromRecord(e, context.tenantId));
    const known = new Map(requests?.map((r) => [r.id, r]));
    const answered: LedgerState["requests"] = Object.fromEntries(
      [...known].map(([id, r]) => [
        id,
        { fingerprint: r.fingerprint, entryId: r.entryId },
      ]),
    );
    if (requests) state.requests = answered;
    const result = change(
      partial ? this.guarded(state, partial) : (state as LedgerState),
    );
    const { entries: next, requests: ignored, entryCount, ...others } = state;
    void ignored;
    void entryCount;
    for (const [key, items] of Object.entries(others))
      Object.assign(rows, { [key]: rowsOf<unknown>(items) });
    if (next) rows.entries = rowsOf(next).map(entryToRecord);
    if (requests)
      rows.requests = Object.entries(answered).map(
        ([id, request]) =>
          known.get(id) ?? {
            id,
            version: 0,
            entryId: request.entryId,
            fingerprint: request.fingerprint,
          },
      );
    return result;
  }
  /** Only what was declared answers; anything else fails instead of looking empty. */
  private guarded(
    state: Partial<LedgerState>,
    { needs, held }: { needs: LedgerNeeds; held: number },
  ): LedgerState {
    if (needs.entries) {
      const loaded = state.entries!;
      const before = loaded.length;
      state.entries = partialRows(
        "entries",
        loaded,
        entryFields(needs.entries),
      );
      if (needs.entryRoom)
        state.entryCount = () => held + loaded.length - before;
    }
    if (needs.importBatch)
      state.imports = partialRows("imports", state.imports!);
    if (needs.request)
      state.requests = new Proxy(state.requests!, {
        get(target, id) {
          if (id !== needs.request)
            throw new UndeclaredRead(`requests.${String(id)}`);
          return target[id];
        },
      });
    return partialState("ledger", state);
  }
}
