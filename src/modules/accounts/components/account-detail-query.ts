"use client";

import { useQuery } from "@tanstack/react-query";
import { PrivateQueryError } from "@/lib/private-query";
import type { AccountView } from "../domain/account";
import type { BalanceSummary } from "@/modules/balances/domain/balance";
import type { AccountView as HistoryView } from "@/modules/transactions/presentation/account-history";
import type {
  Evidence,
  EntrySplit,
  EntryView,
  Label,
} from "@/modules/transactions/domain/ledger";

type MinimalEntry = Pick<
  EntryView,
  | "id"
  | "kind"
  | "amount"
  | "currency"
  | "accountId"
  | "destinationAccountId"
  | "date"
  | "destinationDate"
  | "destinationAmount"
  | "destinationCurrency"
  | "description"
  | "payee"
  | "categoryId"
  | "tagIds"
  | "status"
  | "direction"
> & {
  splits: Array<Pick<EntrySplit, "categoryId">> | null;
  cardPayment: boolean;
  reconciliationId: boolean;
};

export type AccountDetailQueryResult = {
  account: AccountView;
  summary: Pick<
    BalanceSummary,
    | "balance"
    | "presentation"
    | "reference"
    | "movementsCounted"
    | "movementsBeforeReference"
    | "pendingCount"
    | "pendingAmount"
    | "latestMovement"
    | "currency"
    | "statement"
  >;
  today: string;
  view: HistoryView;
  entryCount: number;
  result: {
    entries: MinimalEntry[];
    evidence: Evidence[];
    pending: Evidence[];
    unconverted: Evidence[];
    filters: { accountId: string };
  };
  accounts: Array<
    Pick<
      AccountView,
      "id" | "nickname" | "institutionId" | "currency" | "archived"
    >
  >;
  labels: Array<Pick<Label, "id" | "name" | "type" | "icon" | "parentId">>;
  openReconciliationId: string | null;
};

export class AccountDetailQueryError extends PrivateQueryError {
  constructor(status: number, code: string | null) {
    super(status, code);
  }
}

export const accountDetailQueryKey = (id: string, view: HistoryView) =>
  ["private", "accounts", "detail", id, view] as const;

async function loadAccountDetail(id: string, view: HistoryView) {
  const response = await fetch(
    `/api/accounts/${encodeURIComponent(id)}/page?view=${encodeURIComponent(view)}`,
    { credentials: "same-origin", cache: "no-store" },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new AccountDetailQueryError(
      response.status,
      typeof body?.error === "string" ? body.error : null,
    );
  }
  return response.json() as Promise<AccountDetailQueryResult>;
}

export function useAccountDetailQuery(id: string, view: HistoryView) {
  return useQuery({
    queryKey: accountDetailQueryKey(id, view),
    queryFn: () => loadAccountDetail(id, view),
    enabled: Boolean(id),
  });
}
