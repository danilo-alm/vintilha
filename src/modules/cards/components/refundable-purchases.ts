import { Money } from "@/modules/transactions/domain/ledger";
import type { Charge } from "../domain/card";

export interface RefundablePurchase {
  id: string;
  label: string;
  /** What this refund may still credit to the purchase. */
  available: string;
}
/**
 * Purchases a refund can point to. Labels carry the date rather than the amount: select options
 * are plain text and would otherwise reveal values in privacy mode.
 */
export function refundablePurchases(
  charges: readonly Pick<
    Charge,
    "id" | "kind" | "amount" | "refundOf" | "description" | "date"
  >[],
  formatDay: (date: string) => string,
  editing?: Pick<Charge, "id" | "refundOf">,
): RefundablePurchase[] {
  return charges
    .filter((charge) => charge.kind === "purchase")
    .map((charge) => {
      const refunded = charges
        .filter(
          (item) => item.refundOf === charge.id && item.id !== editing?.id,
        )
        .reduce((sum, item) => sum.plus(item.amount), new Money(0));
      return {
        id: charge.id,
        label: `${charge.description} · ${formatDay(charge.date)}`,
        remaining: new Money(charge.amount).minus(refunded),
      };
    })
    .filter(({ id, remaining }) => remaining.gt(0) || id === editing?.refundOf)
    .map(({ id, label, remaining }) => ({
      id,
      label,
      available: remaining.toFixed(2),
    }));
}
