/**
 * Complete catalog, grouped for navigation without claiming planned screens are available.
 * `status` is the persistent application's state: "partial" has real flows and says what is
 * missing; "connector" has its screen and ports, but the external service is not available.
 * `note` is the Modules message that describes it. No module is complete yet.
 */
export type ModuleStatus = "partial" | "connector";

export const moduleCatalog = [
  {
    key: "accounts",
    requirements: ["RF-01", "RF-26"],
    status: "partial",
    note: "persistentAccountsPartial",
  },
  {
    key: "transactions",
    requirements: ["RF-02", "RF-03"],
    status: "partial",
    note: "ledgerPersistent",
  },
  {
    key: "review",
    requirements: ["RF-04"],
    status: "partial",
    note: "reviewPersistent",
  },
  {
    key: "cards",
    requirements: ["RF-05"],
    status: "partial",
    note: "cardsPersistent",
  },
  {
    key: "dashboard",
    requirements: ["RF-06"],
    status: "partial",
    note: "dashboardPersistent",
  },
  {
    key: "budgets",
    requirements: ["RF-07"],
    status: "partial",
    note: "budgetsPersistent",
  },
  {
    key: "agenda",
    requirements: ["RF-08"],
    status: "partial",
    note: "agendaPersistent",
  },
  {
    key: "goals",
    requirements: ["RF-09"],
    status: "partial",
    note: "goalsPersistent",
  },
  {
    key: "cashFlow",
    requirements: ["RF-10"],
    status: "partial",
    note: "cashFlowPersistent",
  },
  {
    key: "investments",
    requirements: ["RF-11"],
    status: "partial",
    note: "investmentsPersistent",
  },
  {
    key: "imports",
    requirements: ["RF-12"],
    status: "partial",
    note: "importsPersistent",
  },
  {
    key: "sharing",
    requirements: ["RF-13"],
    status: "partial",
    note: "sharingPersistent",
  },
  {
    key: "currencies",
    requirements: ["RF-14"],
    status: "partial",
    note: "currenciesPersistent",
  },
  {
    key: "notifications",
    requirements: ["RF-15"],
    status: "partial",
    note: "notificationsPersistent",
  },
  {
    key: "connections",
    requirements: ["RF-16", "RF-17"],
    status: "connector",
    note: "connectionsConnector",
  },
  {
    key: "assistant",
    requirements: ["RF-18", "RF-19", "RF-20", "RF-22"],
    status: "connector",
    note: "assistantConnector",
  },
  {
    key: "reports",
    requirements: ["RF-21"],
    status: "partial",
    note: "reportsPersistent",
  },
  {
    key: "interface",
    requirements: ["RF-23", "RF-24", "RF-25"],
    status: "partial",
    note: "interfacePersistent",
  },
  {
    key: "operations",
    requirements: ["RF-27", "RF-28", "RF-29"],
    status: "partial",
    note: "persistentOperationsPartial",
  },
  {
    key: "api",
    requirements: ["RF-30"],
    status: "partial",
    note: "apiPersistent",
  },
] as const satisfies readonly {
  key: string;
  requirements: readonly string[];
  status: ModuleStatus;
  note: string;
}[];
