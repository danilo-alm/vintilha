import type { LedgerRepository } from "@/modules/transactions/application/ledger";
import type {
  Attachment,
  BatchChange,
  Dismissal,
  Entry,
  EntrySplit,
  ImportBatch,
  Label,
  Reconciliation,
  LedgerState,
  Rule,
  SavedView,
} from "@/modules/transactions/domain/ledger";
import type { FxRate } from "@/modules/currencies/domain/fx";
import type { AccessContext } from "@/modules/access/application/access";
import type { TenantKeyService } from "@/modules/protection/application/encryption";
import { PostgresStateStore, type Versioned } from "./state-store";
import type { TenantDatabase, TenantTransaction } from "./tenant-database";
import { collectionSpecs as specs, internalSpecs } from "./collection-specs";

/**
 * Readable part of a divided entry (category and note) stays in `data`, as D-36 requires; only the
 * value of each part goes to the envelope, keyed by the part's id.
 */
type StoredEntry = Omit<Entry, "tenantId" | "splits"> &
  Versioned & {
    splits?: Omit<EntrySplit, "amount">[] | null;
    splitAmounts?: Record<string, string> | null;
  };
type StoredLabel = Label & Versioned;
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
function toStored({ tenantId, splits, ...entry }: Entry): StoredEntry {
  void tenantId;
  return {
    ...entry,
    splits:
      splits?.map(({ id, categoryId, note }) => ({ id, categoryId, note })) ??
      null,
    splitAmounts: splits
      ? Object.fromEntries(splits.map((part) => [part.id, part.amount]))
      : null,
  } as StoredEntry;
}
function fromStored(
  { splits, splitAmounts, ...entry }: StoredEntry,
  tenantId: string,
): Entry {
  return {
    ...entry,
    tenantId,
    splits:
      splits?.map((part) => ({
        ...part,
        amount: splitAmounts?.[part.id] ?? "0.00",
      })) ?? null,
  };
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
      entries: rows.entries.map((e) => fromStored(e, context.tenantId)),
      requests: {},
    };
  }
  async changeLedger<T>(
    context: AccessContext,
    change: (state: LedgerState) => T,
  ): Promise<T> {
    return this.store.change(context, (rows) =>
      this.applyChange(context, rows, change),
    );
  }
  /** Called only inside an authorized unit of work that also holds the ledger lock. */
  async changeLedgerIn<T>(
    tx: TenantTransaction,
    context: AccessContext,
    change: (state: LedgerState) => T,
  ): Promise<T> {
    return this.store.changeIn(tx, context, (rows) =>
      this.applyChange(context, rows, change),
    );
  }
  private applyChange<T>(
    context: AccessContext,
    rows: Rows,
    change: (state: LedgerState) => T,
  ): T {
    const state: LedgerState = {
      ...rows,
      entries: rows.entries.map((e) => fromStored(e, context.tenantId)),
      requests: Object.fromEntries(
        rows.requests.map((r) => [
          r.id,
          { fingerprint: r.fingerprint, entryId: r.entryId },
        ]),
      ),
    };
    const result = change(state);
    rows.entries = state.entries.map(toStored);
    rows.labels = state.labels as StoredLabel[];
    rows.rules = state.rules;
    rows.views = state.views;
    rows.batches = state.batches;
    rows.rates = state.rates;
    rows.dismissals = state.dismissals;
    rows.attachments = state.attachments;
    rows.reconciliations = state.reconciliations;
    rows.imports = state.imports;
    const known = new Map(rows.requests.map((r) => [r.id, r]));
    rows.requests = Object.entries(state.requests).map(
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
}
