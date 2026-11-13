/** Report versions, schedules and period closings, as stored and synced. */
export const reportTypes = [
  "summary",
  "categories",
  "cash-flow",
  "card-bases",
  "budgets",
  "net-worth",
] as const;
export type ReportType = (typeof reportTypes)[number];
export interface ReportCell {
  /** `money` values are exact decimal strings; the interface formats them. */
  kind: "text" | "money" | "number" | "date";
  value: string | null;
}
export interface ReportSection {
  key: string;
  /** Translation keys under the Reports namespace. */
  columns: string[];
  rows: ReportCell[][];
}
/** Everything a reader needs to reproduce the numbers: nothing depends on the screen state. */
export interface ReportDocument {
  type: ReportType;
  from: string;
  to: string;
  currency: "BRL";
  basis: string;
  accountNames: string[];
  generatedAt: string;
  sections: ReportSection[];
  limitations: string[];
}
export interface ReportVersion {
  id: string;
  version: number;
  type: ReportType;
  from: string;
  to: string;
  /** Sequential per type and period: regenerating adds a version, never replaces one. */
  number: number;
  generatedAt: string;
  origin: "manual" | "schedule" | "closing";
  document: ReportDocument;
}
export interface ReportSchedule {
  id: string;
  version: number;
  type: ReportType;
  frequency: "weekly" | "monthly";
  nextRun: string;
  active: boolean;
}
export interface PeriodClosing {
  id: string;
  version: number;
  month: string;
  status: "closed" | "reopened";
  closedAt: string;
  note: string;
  reportVersionId: string;
  /** Totals when closed; later changes appear as a difference, never overwrite this. */
  totals: { income: string; expense: string; result: string };
}
export interface ReportsState {
  versions: ReportVersion[];
  schedules: ReportSchedule[];
  closings: PeriodClosing[];
}
