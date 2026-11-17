import { insertEntry } from "@/modules/transactions/commands/ledger";
import {
  emptyLedgerState,
  entryToRecord,
  type EntryDetails,
} from "@/modules/transactions/domain/ledger";

/** Synthetic entities as `/api/sync/snapshot` serves them, for screens that read the store. */
export const syntheticAccount = (
  id: string,
  nickname: string,
  over: Record<string, unknown> = {},
) => ({
  id,
  version: 1,
  nickname,
  institutionId: null,
  type: "checking",
  currency: "BRL",
  favorite: false,
  maskedIdentifier: null,
  archived: false,
  sortOrder: 0,
  ...over,
});

export const syntheticReference = (
  accountId: string,
  amount: string,
  date = "2026-01-01",
) => ({
  id: accountId,
  version: 1,
  date,
  amount,
  note: "",
  recordedAt: `${date}T12:00:00.000Z`,
  history: [],
});

let counter = 0;
const newId = () =>
  `0e0e0e0e-0000-4000-8000-${String(++counter).padStart(12, "0")}`;

/** Movements recorded by the real command, then stored as their sync records. */
export function syntheticEntries(
  ...details: (Partial<EntryDetails> & {
    accountId: string;
    amount: string;
    id?: string;
  })[]
) {
  const state = emptyLedgerState();
  // The command checks that categories exist; the screen gets its labels from its own collection.
  for (const categoryId of new Set(details.map((item) => item.categoryId)))
    if (categoryId)
      state.labels.push({ id: categoryId, type: "category" } as never);
  for (const { id, ...detail } of details) {
    insertEntry(
      state,
      {
        tenantId: "synthetic-tenant",
        requestId: newId(),
        payment: null,
        details: {
          kind: "expense",
          currency: "BRL",
          destinationAccountId: null,
          date: "2026-11-10",
          destinationDate: null,
          description: "Movimento sintético",
          payee: "",
          notes: "",
          categoryId: null,
          tagIds: [],
          status: "posted",
          ...detail,
        } as EntryDetails,
      },
      { now: "2026-11-10T12:00:00.000Z", newId: id ? () => id : newId },
    );
  }
  return state.entries.map(entryToRecord);
}
