import {
  addOperation,
  createAsset,
} from "@/modules/investments/commands/investments";
import type { InvestmentsState } from "@/modules/investments/domain/state";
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

/**
 * One synthetic stock bought for 1,234.56 with its quote recorded, through the real commands, in a
 * checking account with a 5,000.00 reference.
 */
export function syntheticPortfolio() {
  const accountId = "0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a";
  const context = { now: "2026-11-01T10:00:00.000Z", newId };
  const state: InvestmentsState = {
    assets: [],
    declarations: [],
    quotes: [],
    incomes: [],
    items: [],
    operations: [],
    events: [],
  };
  const asset = createAsset(
    state,
    {
      details: {
        name: "Ativo sintético",
        ticker: "SINT3",
        assetClass: "stock",
        listed: true,
        currency: "BRL",
      } as never,
    },
    context,
  );
  addOperation(
    state,
    {
      assetId: asset.id,
      accountId,
      type: "buy",
      date: "2026-11-03",
      quantity: "10",
      unitPrice: "123.456",
      grossTotal: null,
      costs: "0.00",
      note: "",
      recordQuote: true,
    } as never,
    context,
  );
  const plain = JSON.parse(JSON.stringify(state)) as InvestmentsState;
  return {
    accountId,
    assetId: asset.id,
    collections: {
      "accounts.accounts": [syntheticAccount(accountId, "Conta sintética")],
      "balances.references": [syntheticReference(accountId, "5000.00")],
      "investments.assets": plain.assets,
      "investments.declarations": plain.declarations,
      "investments.quotes": plain.quotes,
      "investments.operations": plain.operations,
    } as Record<string, unknown[]>,
  };
}
