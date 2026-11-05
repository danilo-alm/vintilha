import { Money } from "../domain/ledger";

const moneyPattern = /^(0|[1-9]\d{0,11})(\.\d{1,2})?$/;

/** Accepts the decimal comma people type; never goes through a floating point number. */
export const normalizeAmount = (value: string) =>
  value.trim().replace(",", ".");

const cents = (value: string) => {
  const amount = normalizeAmount(value);
  return moneyPattern.test(amount) ? new Money(amount).times(100) : null;
};

export type SplitBalance =
  | { state: "noTotal" | "invalidPart"; difference: null; ready: false }
  | {
      state: "closed" | "missing" | "over";
      /** Absolute difference between the total and the parts, as a two-decimal string. */
      difference: string;
      /** The parts close exactly and every part has a positive value. */
      ready: boolean;
    };

/**
 * How far the parts are from the total, in whole centavos. It only guides the form while the user
 * types: the server validates the sum again. A part still empty counts as nothing typed yet.
 */
export function splitBalance(
  total: string,
  parts: readonly { amount: string }[],
): SplitBalance {
  const whole = cents(total);
  if (!whole || whole.lte(0))
    return { state: "noTotal", difference: null, ready: false };
  let sum = new Money(0);
  let complete = true;
  for (const part of parts) {
    if (!part.amount.trim()) {
      complete = false;
      continue;
    }
    const value = cents(part.amount);
    if (!value) return { state: "invalidPart", difference: null, ready: false };
    if (value.lte(0)) complete = false;
    sum = sum.plus(value);
  }
  const difference = whole.minus(sum);
  const absolute = difference.abs().div(100).toFixed(2);
  if (difference.isZero())
    return {
      state: "closed",
      difference: absolute,
      ready: complete && parts.length >= 2,
    };
  return {
    state: difference.gt(0) ? "missing" : "over",
    difference: absolute,
    ready: false,
  };
}
