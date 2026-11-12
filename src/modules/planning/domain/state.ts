import type { Budget, Envelope } from "./budget";
import type { Goal } from "./goal";
import type { Adjustment } from "./projection";
import type { Recurrence } from "./recurrence";

export interface Scenario {
  id: string;
  version: number;
  name: string;
  horizon: number;
  adjustments: Adjustment[];
  archived: boolean;
}
export interface Dismissal {
  id: string;
  version: number;
  key: string;
  signature: string;
}
/** The planning collections, as stored and synced. */
export interface PlanningState {
  budgets: Budget[];
  goals: Goal[];
  recurrences: Recurrence[];
  scenarios: Scenario[];
  dismissals: Dismissal[];
  envelopes: Envelope[];
}
