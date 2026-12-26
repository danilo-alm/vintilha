import type { BalanceSummary } from "@/modules/balances/domain/balance";
import type { AccountView } from "../domain/account";
import type { ledgerQuery } from "@/modules/transactions/read-models/query";
import type { Label } from "@/modules/transactions/domain/ledger";

/**
 * The account detail screen: the account, its balance, its latest movements with the legs that
 * count for them, and what the forms on the page need. Only fields the screen shows leave it.
 */
export function accountDetailPage(
  parts: {
    account: AccountView;
    summary: BalanceSummary;
    result: ReturnType<typeof ledgerQuery>;
    allAccounts: readonly AccountView[];
    labels: readonly Label[];
    reconciliations: readonly { id: string; status: string }[];
    /** Whether the account has any movement, whatever the view of the history. */
    hasMovements: boolean;
  },
  options: {
    id: string;
    today: string;
    view: string;
    filter: Record<string, unknown>;
  },
) {
  const { account, summary, result, allAccounts, labels, reconciliations } =
    parts;
  const { id, today, view, filter } = options;
  const safeSummary = {
    balance: summary.balance,
    presentation: summary.presentation,
    reference: summary.reference
      ? {
          version: summary.reference.version,
          date: summary.reference.date,
          amount: summary.reference.amount,
          note: summary.reference.note,
        }
      : null,
    movementsCounted: summary.movementsCounted,
    pendingCount: summary.pendingCount,
    pendingAmount: summary.pendingAmount,
    latestMovement: summary.latestMovement,
    movementsBeforeReference: summary.movementsBeforeReference,
    currency: summary.currency,
    statement: summary.statement ?? null,
    positions: summary.positions ?? null,
  };
  const recent = result.entries.slice(0, 20);
  const entryIds = new Set(recent.map((entry) => entry.id));
  return {
    account,
    summary: safeSummary,
    today,
    view,
    entryCount: result.entries.length,
    result: {
      entries: recent.map((entry) => ({
        id: entry.id,
        kind: entry.kind,
        amount: entry.amount,
        currency: entry.currency,
        accountId: entry.accountId,
        destinationAccountId: entry.destinationAccountId,
        date: entry.date,
        destinationDate: entry.destinationDate,
        destinationAmount: entry.destinationAmount,
        destinationCurrency: entry.destinationCurrency,
        description: entry.description,
        payee: entry.payee,
        categoryId: entry.categoryId,
        tagIds: entry.tagIds,
        status: entry.status,
        direction: entry.direction,
        splits: entry.splits?.map(({ categoryId }) => ({ categoryId })) ?? null,
        cardPayment: Boolean(entry.cardPayment),
        origin: { method: entry.origin.method ?? null },
        reconciliationId: Boolean(entry.reconciliationId),
      })),
      evidence: result.evidence.filter((item) => entryIds.has(item.entryId)),
      pending: result.pending.filter((item) => entryIds.has(item.entryId)),
      unconverted: result.unconverted.filter((item) =>
        entryIds.has(item.entryId),
      ),
      filters: { accountId: id, ...filter },
    },
    accounts: allAccounts.map(
      ({
        id: accountId,
        nickname,
        institutionId,
        currency,
        archived,
        type,
      }) => ({
        id: accountId,
        nickname,
        institutionId,
        type,
        currency,
        archived,
      }),
    ),
    labels: labels.map(({ id: labelId, name, type, icon, parentId }) => ({
      id: labelId,
      name,
      type,
      icon,
      parentId,
    })),
    hasMovements: parts.hasMovements,
    openReconciliationId:
      reconciliations.find((item) => item.status === "open")?.id ?? null,
  };
}
