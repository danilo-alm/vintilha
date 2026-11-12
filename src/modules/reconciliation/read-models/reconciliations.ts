import { balanceAt } from "@/modules/balances/domain/balance";
import { movementLegs } from "@/modules/balances/read-models/balances";
import {
  Money,
  legs,
  presentEntry,
  type Entry,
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
