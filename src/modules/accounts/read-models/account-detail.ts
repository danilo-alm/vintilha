import type { BalanceSummary } from "@/modules/balances/domain/balance";
import type { TrailStep } from "@/modules/balances/read-models/trail";
import { ledgerRows } from "@/modules/transactions/read-models/ledger-rows";
import type { AccountView } from "../domain/account";
import type { ledgerQuery } from "@/modules/transactions/read-models/query";
import { Money, type Label } from "@/modules/transactions/domain/ledger";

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
    /** The balance of each day of the current month, in the currency of the account. */
    trail?: readonly TrailStep[];
  },
  options: {
    id: string;
    today: string;
    view: string;
    filter: Record<string, unknown>;
    /** How many months of the history are open, from the latest one with records. */
    months?: number;
  },
) {
  const { account, summary, result, allAccounts, labels, reconciliations } =
    parts;
  const { id, today, view, filter, months: open = 1 } = options;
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
    aheadCount: summary.aheadCount,
    aheadAmount: summary.aheadAmount,
    latestMovement: summary.latestMovement,
    movementsBeforeReference: summary.movementsBeforeReference,
    earlierOpening: summary.earlierOpening,
    currency: summary.currency,
    statement: summary.statement ?? null,
    positions: summary.positions ?? null,
  };
  // The month of a record is the one of the day it has on this account.
  const rows = ledgerRows(result.entries, [
    ...result.evidence,
    ...result.pending,
    ...result.unconverted,
  ]);
  const monthOf = (row: (typeof rows)[number]) => row.date.slice(0, 7);
  const allMonths = [...new Set(rows.map(monthOf))];
  const shownMonths = allMonths.slice(0, open);
  const recent = rows
    .filter((row) => shownMonths.includes(monthOf(row)))
    .map(({ entry }) => entry);
  const entryIds = new Set(recent.map((entry) => entry.id));
  const income = result.entries
    .filter(
      (entry) =>
        entry.kind === "income" &&
        entry.status === "posted" &&
        entry.date.startsWith(today.slice(0, 7)),
    )
    .sort((a, b) => new Money(b.amount).comparedTo(a.amount))[0];
  return {
    account,
    summary: safeSummary,
    today,
    view,
    trail: parts.trail ?? [],
    /** The largest income of the month, to name the step it makes in the trail. */
    income: income
      ? { date: income.date, name: income.description || income.payee || "" }
      : null,
    entryCount: result.entries.length,
    months: shownMonths.map((month) => ({
      month,
      entryIds: rows
        .filter((row) => monthOf(row) === month)
        .map(({ entry }) => entry.id),
    })),
    /** The month that "see more" opens next; null when the whole history is open. */
    nextMonth: allMonths[open] ?? null,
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
