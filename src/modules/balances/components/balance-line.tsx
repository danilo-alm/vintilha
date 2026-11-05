import { MoneyValue } from "@/modules/transactions/components/money-value";
import type { BalanceSummary } from "../domain/balance";

/**
 * Account row balance, in the account's own currency. Without a reference it is the neutral zero
 * state (D-37).
 */
export function BalanceLine({
  summary,
  className,
}: {
  summary?: BalanceSummary;
  className?: string;
}) {
  return (
    <MoneyValue
      value={summary?.balance ?? null}
      currency={summary?.currency}
      tone="auto"
      className={className}
    />
  );
}
