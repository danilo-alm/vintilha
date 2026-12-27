import type { PaymentMethod } from "@/modules/transactions/domain/ledger";
import type { AccessContext } from "@/modules/access/application/access";
import type { LabelIconKey } from "@/modules/transactions/domain/label-icon";

export const financeProducts = ["accounts", "cards", "investments"] as const;
export type FinanceProduct = (typeof financeProducts)[number];
/** `authorised`: readable now. `pending` and `expired`: the bank waits for the person at Pluggy. */
export type ConsentStatus = "authorised" | "pending" | "expired" | "revoked";
/** A bank as Pluggy holds it; the identifier is the `itemId` the person copied there. */
export interface FinanceConsent {
  externalId: string;
  status: ConsentStatus;
  partial: boolean;
  awaitingResources: boolean;
}
/** The pair that a person creates in their own Pluggy account. It never leaves the server. */
export interface FinanceKeys {
  clientId: string;
  clientSecret: string;
}
export interface StoredFinanceKeys extends FinanceKeys {
  /** The end of the Client ID: the only part a screen may show. */
  hint: string;
  savedAt: string;
  /** When Pluggy stopped accepting them; nothing is asked with them after that. */
  refusedAt: string | null;
}
/** Every method runs in the space of `context`, one pair per space. */
export interface FinanceKeyStore {
  read(context: AccessContext): Promise<StoredFinanceKeys | null>;
  /** The state without opening the secret, for the screens. */
  status(
    context: AccessContext,
  ): Promise<Omit<StoredFinanceKeys, keyof FinanceKeys> | null>;
  save(context: AccessContext, keys: StoredFinanceKeys): Promise<void>;
  /** Only the pair saved at `savedAt`: a newer one was not refused. */
  refuse(context: AccessContext, savedAt: string, at: string): Promise<void>;
  remove(context: AccessContext): Promise<void>;
}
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
/** Reads with the keys of one person. It lives for one operation and is never shared. */
export interface OpenFinanceConnector {
  /** Signs in and nothing else: whether the keys are accepted. */
  verify(): Promise<void>;
  consent(externalId: string): Promise<FinanceConsent>;
  resources(
    externalId: string,
    product: FinanceProduct,
    cursor?: string | null,
  ): Promise<FinancePage<FinanceResource>>;
  transactions(
    resource: FinanceResource,
    cursor?: string | null,
  ): Promise<FinancePage<FinanceTransaction>>;
}
export type FinanceFailureCode =
  | "authentication"
  | "rate-limited"
  | "not-found"
  | "invalid-request"
  | "invalid-response"
  | "provider-unavailable"
  | "timeout"
  | "network"
  | "plan-restricted"
  /** A real bank in an installation that only takes made-up data (D-50). */
  | "test-only";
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
  /** The bank of the catalog the person chose, or the name they gave to one outside it. */
  institutionId: string;
  institutionName: string;
  /** When the person brought the bank here. */
  acceptedAt: string;
  confirmedAt: string | null;
  lastConsultedAt: string | null;
  lastResult: FinanceResult | null;
  nextSyncAt: string | null;
  /** Links from before the bank was disconnected or changed, so nothing is asked twice. */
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
