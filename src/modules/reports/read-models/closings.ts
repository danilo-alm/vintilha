import { Money } from "@/modules/transactions/domain/ledger";

/** How far the period's result moved after it was closed: current minus the closed result. */
export function closingDrift(closing: {
  currentResult: string;
  totals: { result: string };
}) {
  return new Money(closing.currentResult)
    .minus(closing.totals.result)
    .toFixed(2);
}
