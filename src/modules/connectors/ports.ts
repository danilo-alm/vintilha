/**
 * Ports for external providers. Domain and use cases depend only on these interfaces: provider SDKs
 * and types stay in the adapters, wired by the bootstrap. Open Finance and AI have no real adapter yet: they answer "unavailable" through
 * `unavailableConnectors` and the interface says so. Market data has a brapi adapter, read through
 * the shared cache in `@/modules/market-data`. E-mail has a Brevo adapter, reachable only through
 * `EmailConnector`.
 */
export type ConnectorId = "open-finance" | "market-data" | "ai" | "email";
/** Providers a participant's feature depends on. E-mail is composed only in the worker. */
export type ProductConnectorId = Exclude<ConnectorId, "email">;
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
/**
 * Public data about a listed instrument. Carries no tenant, quantity or cost: a lookup needs the
 * symbol only. Prices are exact decimal strings; a missing figure is null, never zero.
 */
export interface MarketQuote {
  /** As the provider answers it; it may differ from the one asked after a renaming. */
  symbol: string;
  name: string | null;
  currency: string;
  price: string;
  previousClose: string | null;
  changePercent: string | null;
  /** Instant the price refers to (ISO 8601). Delayed data: never presented as live. */
  marketTime: string;
}
/**
 * One instrument a ticker search found. `category` is the provider's own classification, reduced
 * to what the providers tell apart: no ON/PN split, which only the ticker's suffix carries.
 */
export const marketTickerCategories = [
  "stock",
  "unit",
  "fii",
  "etf",
  "bdr",
  "fund",
  "other",
] as const;
export interface MarketTicker {
  symbol: string;
  name: string | null;
  category: (typeof marketTickerCategories)[number];
}
/** One trading session. `close` may be adjusted by the provider; `adjustedClose` says by how much. */
export interface MarketDailyPrice {
  /** Session date in the exchange's calendar (YYYY-MM-DD). */
  date: string;
  close: string;
  adjustedClose: string | null;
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
export const marketDataFailureCodes = [
  "authentication",
  /** The contracted plan does not cover the request (range, interval, feature). */
  "plan-restricted",
  "rate-limited",
  "provider-unavailable",
  "invalid-response",
  "timeout",
  "network",
] as const;
export type MarketDataFailureCode = (typeof marketDataFailureCodes)[number];
/** Carries a closed code only: a vendor's message is never shown, stored or logged. */
export class MarketDataFailure extends Error {
  constructor(
    readonly code: MarketDataFailureCode,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(`Market data failure: ${code}`);
    this.name = "MarketDataFailure";
  }
}
export interface MarketDataConnector extends Connector {
  readonly id: "market-data";
  /** Stable name of the source, stored with every cached figure and shown next to it. */
  readonly source: string;
  /** Answers without a network call: the screens read it on every visit. */
  readonly configured: boolean;
  /** Null when the provider has no quote for the symbol; failures throw `MarketDataFailure`. */
  quote(symbol: string): Promise<MarketQuote | null>;
  /**
   * Daily sessions over the whole window the plan allows, oldest first. One request whatever the
   * window, so it is never split in increments. Null when the provider has no such symbol.
   */
  dailyHistory(symbol: string): Promise<MarketDailyPrice[] | null>;
  events(
    ticker: string,
    range: { from: string; to: string },
  ): Promise<MarketEvent[]>;
}

/** Public catalog snapshot; unlike prices it changes infrequently and is refreshed by the worker. */
export interface MarketTickerCatalogConnector {
  readonly source: string;
  listTickers(): Promise<MarketTicker[]>;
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

// ---- Transactional e-mail: composed only where the key may exist, the worker ----
export interface OutboundEmail {
  /** Opaque and stable across attempts. Never derived from the recipient or the content. */
  reference: string;
  /** Generic type of the message, safe to appear in provider dashboards. */
  category: string;
  to: { address: string; name: string | null };
  subject: string;
  html: string;
  text: string;
}
export interface EmailAcceptance {
  /** "Accepted" means the provider took the message, never that it reached the mailbox. */
  providerMessageId: string | null;
}
export const emailFailureCodes = [
  "invalid-request",
  "authentication",
  "account-blocked",
  "duplicate-request",
  "rate-limited",
  "provider-unavailable",
  "timeout",
  "network",
] as const;
export type EmailFailureCode = (typeof emailFailureCodes)[number];
/** Carries a closed code only: a vendor's message can echo the recipient, the body or the key. */
export class EmailDeliveryFailure extends Error {
  constructor(
    readonly code: EmailFailureCode,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(`E-mail delivery failure: ${code}`);
    this.name = "EmailDeliveryFailure";
  }
}
export interface EmailSenderStatus {
  address: string;
  /** Null when it could not be determined: unknown is never reported as verified or as refused. */
  senderVerified: boolean | null;
  domainVerified: boolean | null;
}
export interface EmailConnector extends Connector {
  readonly id: "email";
  /** Answers without any network call, so a worker can hold messages instead of spending attempts. */
  readonly configured: boolean;
  send(message: OutboundEmail): Promise<EmailAcceptance>;
  sender(): Promise<EmailSenderStatus | null>;
}

export interface Connectors {
  openFinance: OpenFinanceConnector;
  marketData: MarketDataConnector;
  ai: AiConnector;
}
