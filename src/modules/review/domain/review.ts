import type { Entry } from "@/modules/transactions/domain/ledger";

export const reviewTypes = [
  "uncategorized",
  "transfer-match",
  "balance-difference",
  "possible-duplicate",
  "import-incomplete",
  "recurrence-suggestion",
] as const;
export type ReviewType = (typeof reviewTypes)[number];
export interface ReviewItem {
  key: string;
  type: ReviewType;
  signature: string;
  /** Entries this item is about, with the fields the decision needs. */
  entries: Pick<
    Entry,
    | "id"
    | "version"
    | "date"
    | "amount"
    | "currency"
    | "description"
    | "payee"
    | "accountId"
    | "kind"
  >[];
  detail: Record<string, string | number | null>;
}

/** Only what the decision needs from a movement. */
export const brief = ({
  id,
  version,
  date,
  amount,
  currency,
  description,
  payee,
  accountId,
  kind,
}: Entry) => ({
  id,
  version,
  date,
  amount,
  currency,
  description,
  payee,
  accountId,
  kind,
});
