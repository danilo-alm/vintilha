import type { Connector } from "@/modules/connectors/ports";
import type { AccessContext } from "@/modules/access/application/access";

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
/** Whitelisted data only: no documents, account numbers, vendor errors or raw JSON. */
export interface FinanceTransaction {
  externalId: string;
  date: string;
  amount: string | null;
  currency: string;
  description: string;
  credit: boolean;
  status: "posted" | "pending";
  categoryHint: string | null;
  cycle: string | null;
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
}
export interface FinancePage<T> {
  data: T[];
  nextCursor: string | null;
}
export interface OpenFinanceConnector extends Connector {
  readonly id: "open-finance";
  readonly configured: boolean;
  readonly mode: "sandbox" | "production";
  institutions(
    cursor?: string | null,
  ): Promise<FinancePage<FinanceInstitution>>;
  createConsent(input: {
    institutionId: string;
    products: FinanceProduct[];
    cpf: string;
    ownerReference: string;
  }): Promise<FinanceConsent>;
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
  | "plan-restricted";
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
  partial: boolean;
}
export interface FinanceConnection extends FinanceConsent {
  id: string;
  version: number;
  institutionName: string;
  products: FinanceProduct[];
  mode: "sandbox" | "production";
  termsVersion: string;
  acceptedAt: string;
  confirmedAt: string | null;
  lastConsultedAt: string | null;
  lastResult: FinanceResult | null;
  nextSyncAt: string | null;
  revokePending: boolean;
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
  runs: { at: string; result: FinanceResult }[];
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
