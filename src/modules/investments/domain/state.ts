import { normalizeAssetClass } from "./portfolio";
import type { CorporateEvent, Operation } from "./performance";
import type {
  Asset,
  Declaration,
  Income,
  NetWorthItem,
  Quote,
} from "./portfolio";

/** The investments and net worth collections, as stored and synced. */
export interface InvestmentsState {
  assets: Asset[];
  declarations: Declaration[];
  quotes: Quote[];
  incomes: Income[];
  items: NetWorthItem[];
  operations: Operation[];
  events: CorporateEvent[];
}

/** Records written before ON and PN shares merged into one class read as that class. */
export function investmentsFromStored(state: InvestmentsState) {
  for (const asset of state.assets)
    asset.assetClass = normalizeAssetClass(asset.assetClass);
  return state;
}
