import { amount } from "../contracts/validation";
import { Money } from "../domain/ledger";
import { normalizeAmount } from "./split-balance";

/** A typed amount, normalized, when it is a valid positive value; otherwise null. */
export function positiveAmount(value: string) {
  const normalized = normalizeAmount(value).replace(/\s/g, "");
  return amount.safeParse(normalized).success ? normalized : null;
}

/** Whether a decimal value is above zero; an absent value is not. */
export function isPositive(value: string | null | undefined) {
  return !!value && new Money(value).gt(0);
}

/** Whether two decimal strings are the same value ("10" and "10.00" are); invalid ones are not. */
export function sameDecimal(a: string, b: string) {
  try {
    return new Money(a).eq(b);
  } catch {
    return false;
  }
}
