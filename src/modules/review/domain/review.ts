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

/**
 * Which of the entries registered twice is the copy: never a conferred one, and the typed one
 * before the one the bank sent, which a new import would bring back. Between equals, the last
 * recorded. Null when all were conferred.
 */
export function duplicateCopy(entries: readonly Entry[]): string | null {
  const typed = (entry: Entry) => Number(entry.origin.type === "manual");
  const [copy] = entries
    .filter((entry) => !entry.reconciliationId)
    .sort(
      (a, b) =>
        typed(b) - typed(a) ||
        b.origin.recordedAt.localeCompare(a.origin.recordedAt) ||
        b.id.localeCompare(a.id),
    );
  return copy?.id ?? null;
}
