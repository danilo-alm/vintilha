import { Money } from "@/modules/transactions/domain/ledger";
import type { Asset } from "./portfolio";

export type MarketIneligibility = "no-ticker" | "not-listed" | "crypto";
/** Only listed instruments with a ticker have a public quote to look up. */
export function marketIneligibility(
  asset: Pick<Asset, "ticker" | "assetClass" | "listed">,
): MarketIneligibility | null {
  if (!asset.ticker) return "no-ticker";
  if (asset.assetClass === "crypto") return "crypto";
  if (!asset.listed) return "not-listed";
  return null;
}

/**
 * How the closes of a window moved, from its first to its last session. The percentage has two
 * places; `trend` compares the exact closes, so a small move is never read as none.
 */
export function windowChange(points: readonly { close: string }[]) {
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last || points.length < 2) return null;
  const base = new Money(first.close);
  const moved = new Money(last.close).minus(base);
  return {
    trend: moved.isZero() ? "flat" : moved.gt(0) ? "up" : "down",
    percent: base.isZero() ? null : moved.div(base).times(100).toFixed(2),
  } as const;
}
