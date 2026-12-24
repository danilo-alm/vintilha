/** The parts of the reports page, for the page and for its strip. The first is the default. */
export const reportTabs = [
  "build",
  "versions",
  "closing",
  "schedules",
] as const;
export type ReportTab = (typeof reportTabs)[number];

export const reportTab = (value: unknown): ReportTab =>
  reportTabs.find((tab) => tab === value) ?? "build";
