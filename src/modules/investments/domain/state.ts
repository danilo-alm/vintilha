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
