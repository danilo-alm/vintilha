"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AccountView } from "@/modules/accounts/domain/account";
import type { BalanceSummary } from "@/modules/balances/domain/balance";
import type { Cards } from "@/modules/cards/application/cards";
import type { Ledger } from "@/modules/transactions/application/ledger";
import type { ImportBatch, Label } from "@/modules/transactions/domain/ledger";
import {
  privateMutationResources,
  privateQueryKeys,
} from "./private-query-keys";

export type LedgerQueryResult = Awaited<ReturnType<Ledger["query"]>>;
export type CardsCollectionQueryResult = Awaited<
  ReturnType<Cards["collection"]>
> & {
  accounts: Array<Pick<AccountView, "id" | "nickname">>;
};
export type ImportBatchSummary = Pick<
  ImportBatch,
  "id" | "target" | "format" | "fileName" | "recordedAt" | "counts"
>;
export type ImportDestination = Pick<
  AccountView,
  "id" | "nickname" | "institutionId"
>;
export type ImportsQueryResult = {
  batches: ImportBatchSummary[];
  accounts: ImportDestination[];
  cards: ImportDestination[];
};

export class PrivateQueryError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | null,
  ) {
    super(`Private query failed: ${status}`);
  }
}

async function privateJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new PrivateQueryError(
      response.status,
      typeof body?.error === "string" ? body.error : null,
    );
  }
  return response.json() as Promise<T>;
}

export function useLedgerQuery(query: string) {
  const key = privateQueryKeys.ledger(query);
  return useQuery({
    queryKey: key,
    queryFn: () =>
      privateJson<LedgerQueryResult>(`/api/ledger/entries?${key[3]}`),
  });
}

export function useBalancesQuery() {
  return useQuery({
    queryKey: privateQueryKeys.balances,
    queryFn: () => privateJson<BalanceSummary[]>("/api/accounts/balances"),
  });
}

export function useLedgerLabelsQuery() {
  return useQuery({
    queryKey: privateQueryKeys.ledgerLabels,
    queryFn: async () =>
      (await privateJson<{ labels: Label[] }>("/api/ledger/labels")).labels,
  });
}

export function useLedgerViewsQuery() {
  return useQuery({
    queryKey: privateQueryKeys.ledgerViews,
    queryFn: async () =>
      (
        await privateJson<{ views: Awaited<ReturnType<Ledger["views"]>> }>(
          "/api/ledger/views",
        )
      ).views,
  });
}

export function useAccountsQuery() {
  return useQuery({
    queryKey: privateQueryKeys.accounts,
    queryFn: async () =>
      (await privateJson<{ accounts: AccountView[] }>("/api/accounts"))
        .accounts,
  });
}

export function useCardsCollectionQuery(month: string) {
  return useQuery({
    queryKey: privateQueryKeys.cards(month),
    queryFn: () =>
      privateJson<CardsCollectionQueryResult>(
        `/api/cards/collection?month=${encodeURIComponent(month)}`,
      ),
  });
}

export function useImportsQuery() {
  return useQuery({
    queryKey: privateQueryKeys.imports,
    queryFn: () => privateJson<ImportsQueryResult>("/api/imports"),
  });
}

/** Invalidate after the server confirms the write. Aggregates always come from a fresh read. */
export async function invalidatePrivateMutation(
  client: ReturnType<typeof useQueryClient>,
  path: string,
  method: string,
  body?: unknown,
) {
  await Promise.all(
    privateMutationResources(path, method, body).map(async (resource) => {
      const queryKey = ["private", resource];
      // Inactive results would otherwise flash old financial values on revisit.
      client.removeQueries({
        queryKey,
        predicate: (query) => !query.isActive(),
      });
      await client.invalidateQueries({ queryKey, refetchType: "active" });
    }),
  );
}

export { privateQueryKeys } from "./private-query-keys";
