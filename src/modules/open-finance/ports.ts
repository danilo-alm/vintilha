import type { PaymentMethod } from "@/modules/transactions/domain/ledger";
import type { Connector } from "@/modules/connectors/ports";
import type { AccessContext } from "@/modules/access/application/access";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";

export const financeProducts = ["accounts", "cards", "investments"] as const;
export type FinanceProduct = (typeof financeProducts)[number];
export type ConsentStatus =
  "authorised" | "pending" | "expired" | "revoked" | "rejected";
export interface FinanceInstitution {
  id: string;
  name: string;
  type: "personal" | "business" | "both";
  products: FinanceProduct[];
  organizationName?: string | null;
  parentOrganizationName?: string | null;
}
export interface FinanceConsent {
  externalId: string;
  institutionId: string;
  status: ConsentStatus;
  partial: boolean;
  awaitingResources: boolean;
}
export type FinanceProvider = "polp" | "pluggy";
/** The link to the bank is single use and short lived: it goes to the browser and is never stored. */
export type CreatedFinanceConsent = FinanceConsent & {
  authorizationUrl?: string | null;
};
/** Whitelisted data only: no documents, account numbers, vendor errors or raw JSON. */
export interface FinanceTransaction {
  externalId: string;
  date: string;
  amount: string | null;
  currency: string;
  description: string;
  /** Who paid or was paid, when the bank tells. */
  payee?: string;
  /** The bank's own text, when `description` is only the name taken from it. */
  statement?: string;
  method?: PaymentMethod;
  credit: boolean;
  status: "posted" | "pending";
  categoryHint: string | null;
  cycle: string | null;
  /** The provider names no bill: the card's own closing day places the charge by its date. */
  cycleFromDate?: boolean;
  /** Month (YYYY-MM) the invoice of this charge is due, as the provider assigns it. */
  dueMonth?: string | null;
  /**
   * What the movement is when it is neither income nor consumption: paying a card invoice, moving
   * money between the person's own banks, or into and out of their investments.
   */
  role?: "invoice-payment" | "own-transfer" | "investment";
  /** Subject suggested by the provider's classification, in the ready-made categories. */
  category?: LabelIconKey | null;
  installments: number;
  installmentNumber: number | null;
  review: boolean;
  investment?: {
    type: "buy" | "sell" | null;
    quantity: string | null;
    unitPrice: string | null;
    costs: string | null;
  };
}
export interface FinanceResource {
  externalId: string;
  kind: "account" | "card" | "investment";
  name: string;
  currency: string;
  balance: string | null;
  balanceAt: string | null;
  providerUpdatedAt: string | null;
  quantity: string | null;
  unitPrice: string | null;
  ticker: string | null;
  assetClass: "fixed-income" | "stock" | "fund" | "treasury";
  transactions: FinanceTransaction[];
  partial: boolean;
  /** Fully redeemed or sold: only followed when it was already being tracked. */
  closed?: boolean;
  creditLimit?: string | null;
  /** Closed invoices of a card, with the total the bank charged. */
  bills?: { dueMonth: string; closing: string; total: string }[];
  /** Closing and due days of the latest invoice, offered when creating the card. */
  terms?: { closingDay: number; dueDay: number } | null;
}
export interface FinancePage<T> {
  data: T[];
  nextCursor: string | null;
}
export interface OpenFinanceConnector extends Connector {
  readonly id: "open-finance";
  readonly configured: boolean;
  readonly provider: FinanceProvider;
  /** `consent`: the person authorizes here. `linked`: the bank was authorized at the provider. */
  readonly linkage: "consent" | "linked";
  readonly mode: "sandbox" | "production";
  institutions(
    cursor?: string | null,
  ): Promise<FinancePage<FinanceInstitution>>;
  createConsent(input: {
    institutionId: string;
    products: FinanceProduct[];
    /** Null when the connector is `linked`. */
    cpf: string | null;
    ownerReference: string;
  }): Promise<CreatedFinanceConsent>;
  consent(externalId: string): Promise<FinanceConsent>;
  /** Recover an ambiguous creation by the opaque local reference; never by CPF or shared credentials. */
  findConsent(ownerReference: string): Promise<FinanceConsent | null>;
  resources(
    externalId: string,
    product: FinanceProduct,
    cursor?: string | null,
  ): Promise<FinancePage<FinanceResource>>;
  transactions(
    resource: FinanceResource,
    cursor?: string | null,
  ): Promise<FinancePage<FinanceTransaction>>;
  revoke(externalId: string): Promise<void>;
}
export type FinanceFailureCode =
  | "authentication"
  | "rate-limited"
  | "not-found"
  | "invalid-response"
  | "provider-unavailable"
  | "timeout"
  | "network"
  | "plan-restricted"
  /** The provider refuses a second authorization: one is active, or its link is still unused. */
  | "consent-conflict";
export class FinanceFailure extends Error {
  constructor(
    readonly code: FinanceFailureCode,
    readonly retryAfterSeconds: number | null = null,
  ) {
    super(`Open Finance failure: ${code}`);
  }
}
export interface FinanceResult {
  created: number;
  associated: number;
  updated: number;
  duplicates: number;
  review: number;
  failed: number;
  /** What the failed resources are called; absent when nothing failed or the bank did not answer. */
  failedNames?: string[];
  partial: boolean;
}
export interface FinanceConnection extends FinanceConsent {
  id: string;
  version: number;
  institutionName: string;
  products: FinanceProduct[];
  /** Absent on connections made before there was a second provider: Polp. */
  provider?: FinanceProvider;
  mode: "sandbox" | "production";
  termsVersion: string;
  acceptedAt: string;
  confirmedAt: string | null;
  lastConsultedAt: string | null;
  lastResult: FinanceResult | null;
  nextSyncAt: string | null;
  revokePending: boolean;
  /** Links from before the bank was disconnected, so reconnecting asks nothing twice. */
  earlier?: FinanceConnection["selections"];
  selections: {
    externalId: string;
    localId: string;
    kind: FinanceResource["kind"];
  }[];
  preview: {
    revision: string;
    queriedAt: string;
    resources: FinanceResource[];
    warnings: string[];
  } | null;
  collection?: {
    queriedAt: string;
    productIndex: number;
    resourceCursor: string | null;
    resources: FinanceResource[];
    transactionIndex: number;
    transactionCursor: string | null;
    seen: string[];
  } | null;
  /** First day the bank has told about, kept after the snapshot is gone. */
  since?: string | null;
  /** `entries`: movements that came in, without the accounts and positions `created` also counts. */
  runs: { at: string; result: FinanceResult; entries?: number }[];
}
export interface FinanceState {
  connections: FinanceConnection[];
}
export interface FinanceRepository {
  read(context: AccessContext): Promise<FinanceState>;
  /** Lock spans provider calls and internal use cases; tenant deletion is serialized against it. */
  exclusive<T>(
    context: AccessContext,
    readContext: AccessContext,
    operation: (
      read: () => Promise<FinanceState>,
      save: (state: FinanceState) => Promise<void>,
    ) => Promise<T>,
  ): Promise<T>;
}
