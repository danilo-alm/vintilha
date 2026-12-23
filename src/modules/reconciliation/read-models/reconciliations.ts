import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { AccountView } from "@/modules/accounts/domain/account";
import { balanceAt } from "@/modules/balances/domain/balance";
import { filtersSchema } from "@/modules/transactions/contracts/validation";
import { ledgerQuery } from "@/modules/transactions/read-models/query";
import { movementLegs } from "@/modules/balances/read-models/balances";
import {
  Money,
  legs,
  presentEntry,
  type Entry,
  type LedgerState,
  type Reconciliation,
} from "@/modules/transactions/domain/ledger";

/** Latest closed or started conciliation of each account; the bank figure lives there. */
export function latestStatements(reconciliations: readonly Reconciliation[]) {
  const latest = new Map<string, Reconciliation>();
  for (const item of reconciliations) {
    const known = latest.get(item.accountId);
    if (!known || item.to > known.to) latest.set(item.accountId, item);
  }
  return [...latest.values()].map((item) => ({
    accountId: item.accountId,
    amount: item.statementBalance,
    date: item.to,
  }));
}

/** Movements with a leg on the conciliated account inside its period, in stored order. */
export function entriesInPeriod(
  entries: readonly Entry[],
  item: Pick<Reconciliation, "accountId" | "from" | "to">,
) {
  return entries.filter((entry) =>
    legs(entry).some(
      (leg) =>
        leg.accountId === item.accountId &&
        leg.date >= item.from &&
        leg.date <= item.to,
    ),
  );
}

/**
 * Where a conciliation stands: the calculated balance on its last day, the difference to the
 * bank's figure, its movements and whether it can close. Without a reference the account cannot
 * be declared as conferred by inference.
 */
export function reconciliationSituation(
  entries: readonly Entry[],
  item: Reconciliation,
  reference: { date: string; amount: string } | null,
) {
  const calculated = balanceAt(
    reference,
    movementLegs(entries),
    item.accountId,
    item.to,
  );
  const inPeriod = entriesInPeriod(entries, item).sort((a, b) =>
    a.date.localeCompare(b.date),
  );
  const pending = inPeriod.filter((entry) => entry.status === "pending");
  const difference =
    calculated === null
      ? null
      : new Money(item.statementBalance).minus(calculated).toFixed(2);
  return {
    calculated,
    difference,
    movements: inPeriod.map(presentEntry),
    pendingCount: pending.length,
    limitation: reference === null ? ("noReference" as const) : null,
    referenceDate: reference?.date ?? null,
    canClose:
      item.status === "open" &&
      difference !== null &&
      new Money(difference).isZero() &&
      pending.length === 0,
  };
}

/** What the adjustment would do. Nothing is written; the user reads this before confirming. */
export function adjustmentPreview(
  detail: Pick<Reconciliation, "statementBalance" | "to"> &
    Pick<
      ReturnType<typeof reconciliationSituation>,
      "difference" | "calculated" | "pendingCount"
    >,
) {
  if (detail.difference === null) return null;
  const value = new Money(detail.difference);
  return {
    difference: detail.difference,
    direction: value.gte(0) ? ("in" as const) : ("out" as const),
    amount: value.abs().toFixed(2),
    balanceBefore: detail.calculated,
    balanceAfter: detail.statementBalance,
    date: detail.to,
    pendingCount: detail.pendingCount,
  };
}

/** Movements of the period listed on the reconciliation screen. */
export const shownReconciliationMovements = 50;

/**
 * One reconciliation's screen: its situation (calculated balance, difference, pending), the
 * account, the first movements of its period with their legs, and the accounts and labels the
 * inline movement form needs even when the period is empty. Unknown reconciliation or account is
 * `notFound`.
 */
export function reconciliationDetailPage(
  sources: {
    ledger: LedgerState;
    accounts: readonly AccountView[];
    references: readonly { accountId: string; date: string; amount: string }[];
    today: string;
  },
  id: string,
) {
  const { ledger, accounts, references, today } = sources;
  const found = ledger.reconciliations.find((item) => item.id === id);
  if (!found) throw new ApplicationFailure("notFound");
  const reconciliation = {
    ...found,
    ...reconciliationSituation(
      ledger.entries,
      found,
      references.find((ref) => ref.accountId === found.accountId) ?? null,
    ),
  };
  const account = accounts.find(
    (candidate) => candidate.id === reconciliation.accountId,
  );
  if (!account) throw new ApplicationFailure("notFound");
  const result = ledgerQuery(
    ledger,
    accounts,
    filtersSchema.parse({
      accountId: reconciliation.accountId,
      from: reconciliation.from,
      to: reconciliation.to,
    }),
  );
  const entries = result.entries.slice(0, shownReconciliationMovements);
  const entryIds = new Set(entries.map((entry) => entry.id));
  const relevantLegs = (values: typeof result.evidence) =>
    values.filter((value) => entryIds.has(value.entryId));
  return {
    item: {
      id: reconciliation.id,
      version: reconciliation.version,
      accountId: reconciliation.accountId,
      from: reconciliation.from,
      to: reconciliation.to,
      statementBalance: reconciliation.statementBalance,
      calculated: reconciliation.calculated,
      difference: reconciliation.difference,
      status: reconciliation.status,
      note: reconciliation.note,
      limitation: reconciliation.limitation,
      referenceDate: reconciliation.referenceDate,
      pendingCount: reconciliation.pendingCount,
      canClose: reconciliation.canClose,
      adjustmentEntryId: reconciliation.adjustmentEntryId,
      entryCount: reconciliation.entryIds.length,
      movementCount: reconciliation.movements.length,
    },
    account: {
      id: account.id,
      nickname: account.nickname,
      currency: account.currency,
      institutionId: account.institutionId,
      type: account.type,
    },
    accounts: accounts.map(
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
        currency,
        archived,
        type,
      }),
    ),
    labels: ledger.labels.map(
      ({ id: labelId, name, type, icon, parentId }) => ({
        id: labelId,
        name,
        type,
        icon,
        parentId,
      }),
    ),
    today,
    result: {
      filters: result.filters,
      entries: entries.map((entry) => ({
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
        reconciliationId: Boolean(entry.reconciliationId),
      })),
      evidence: relevantLegs(result.evidence),
      pending: relevantLegs(result.pending),
      unconverted: relevantLegs(result.unconverted),
      entryCount: result.entries.length,
    },
  };
}

/**
 * Reconciliations, latest period first, each with its situation against the account's balance
 * reference; `accountId` keeps one account's.
 */
export function reconciliationList(
  ledger: Pick<LedgerState, "entries" | "reconciliations">,
  references: readonly { accountId: string; date: string; amount: string }[],
  accountId?: string,
) {
  return ledger.reconciliations
    .filter((item) => !accountId || item.accountId === accountId)
    .sort((a, b) => b.to.localeCompare(a.to))
    .map((item) => {
      const { calculated, difference, pendingCount, limitation } =
        reconciliationSituation(
          ledger.entries,
          item,
          references.find((ref) => ref.accountId === item.accountId) ?? null,
        );
      return { ...item, calculated, difference, pendingCount, limitation };
    });
}
