/**
 * Ports for external providers. Domain and use cases depend only on these interfaces: provider SDKs
 * and types stay in the adapters, wired by the bootstrap. No real adapter exists yet; every
 * capability answers "unavailable" through `UnavailableConnectors` and the interface says so.
 */
export type ConnectorId = "open-finance" | "market-data" | "ai";
export type ConnectorStatus =
  | { available: true }
  | {
      available: false;
      /** `not-implemented`: no adapter is written yet, whatever the configuration says. */
      reason: "not-implemented" | "not-configured" | "provider-error";
    };
export interface Connector {
  readonly id: ConnectorId;
  status(): Promise<ConnectorStatus>;
}

// ---- Open Finance (RF-16/17): Meu Pluggy + API ----
export interface ConnectionItem {
  /** Provider's item id. Never exposes bank credentials, which only the provider handles. */
  externalId: string;
  institutionName: string;
  status: "active" | "syncing" | "needs-renewal" | "error";
  lastSyncedAt: string | null;
  /** Consent expiry when the provider reports it. */
  consentExpiresAt: string | null;
  /** What the source covers. Missing data is reported, never assumed empty. */
  coverage: {
    accounts: boolean;
    transactions: boolean;
    cards: boolean;
    investments: boolean;
  };
}
export interface ExternalAccount {
  externalId: string;
  itemExternalId: string;
  name: string;
  maskedIdentifier: string | null;
  type: "checking" | "savings" | "credit" | "investment" | "other";
  currency: string;
  balance: string | null;
  balanceAt: string | null;
}
export interface ExternalTransaction {
  /** Stable provider id: repeated syncs update the same record. */
  externalId: string;
  accountExternalId: string;
  date: string;
  amount: string;
  currency: string;
  description: string;
  merchant: string | null;
  status: "posted" | "pending";
  /** Provider's own category. A hint only; manual and rule choices win. */
  categoryHint: string | null;
}
export interface SyncPage {
  transactions: ExternalTransaction[];
  /** Absent when finished. An empty page is not proof that history was removed. */
  nextCursor: string | null;
}
export interface OpenFinanceConnector extends Connector {
  readonly id: "open-finance";
  /** Short-lived token for the provider's own connection screen. */
  createConnectToken(
    tenantId: string,
  ): Promise<{ token: string; expiresAt: string }>;
  listItems(tenantId: string): Promise<ConnectionItem[]>;
  listAccounts(
    tenantId: string,
    itemExternalId: string,
  ): Promise<ExternalAccount[]>;
  fetchTransactions(
    tenantId: string,
    accountExternalId: string,
    range: { from: string; to: string },
    cursor?: string | null,
  ): Promise<SyncPage>;
  requestSync(tenantId: string, itemExternalId: string): Promise<void>;
  /** Removes the link only. Local history stays: unlinking and deleting are distinct operations. */
  disconnect(tenantId: string, itemExternalId: string): Promise<void>;
}

// ---- Market data (RF-11): brapi ----
export interface MarketQuote {
  ticker: string;
  price: string;
  currency: string;
  /** When the provider says the price refers to, and whether it is delayed. */
  date: string;
  nature: "close" | "delayed" | "nav";
  source: string;
}
export interface MarketEvent {
  ticker: string;
  type: "split" | "reverse-split" | "bonus" | "dividend" | "jcp" | "yield";
  rightsDate: string | null;
  paymentDate: string | null;
  factorFrom: string | null;
  factorTo: string | null;
  unitValue: string | null;
}
export interface MarketDataConnector extends Connector {
  readonly id: "market-data";
  quotes(tickers: readonly string[], date?: string): Promise<MarketQuote[]>;
  events(
    ticker: string,
    range: { from: string; to: string },
  ): Promise<MarketEvent[]>;
}

// ---- AI (RF-18 to RF-22): OpenAI with the server's own key ----
export interface CategorySuggestion {
  entryId: string;
  categoryId: string | null;
  confidence: "low" | "medium" | "high";
  rationale: string;
}
export interface AssistantEvidence {
  label: string;
  /** Internal link to the records that support this number. */
  href: string;
}
export interface AssistantAnswer {
  text: string;
  /** Every figure in `text` was computed by the application and comes with its evidence. */
  evidence: AssistantEvidence[];
  /** Hypotheses are labeled as such and never presented as data. */
  hypotheses: string[];
}
export interface InsightDraft {
  key: string;
  text: string;
  evidence: AssistantEvidence[];
}
export interface AiUsage {
  month: string;
  estimatedCost: string | null;
  limit: string | null;
}
export interface AiConnector extends Connector {
  readonly id: "ai";
  /** Only suggests. A confirmed user rule always outranks the model. */
  suggestCategories(
    items: readonly { entryId: string; description: string; payee: string }[],
    categories: readonly { id: string; name: string }[],
  ): Promise<CategorySuggestion[]>;
  /** The application runs the calculations; the model only explains the provided facts. */
  answer(
    question: string,
    facts: readonly { name: string; value: string; href: string }[],
  ): Promise<AssistantAnswer>;
  insights(
    facts: readonly { name: string; value: string; href: string }[],
  ): Promise<InsightDraft[]>;
  usage(): Promise<AiUsage>;
}

export interface Connectors {
  openFinance: OpenFinanceConnector;
  marketData: MarketDataConnector;
  ai: AiConnector;
}
