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
