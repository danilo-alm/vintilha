"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { AccountView } from "@/modules/accounts/domain/account";
import type { BalanceSummary } from "@/modules/balances/domain/balance";
import type { Cards } from "@/modules/cards/application/cards";
import type { Overview } from "@/modules/overview/application/overview";
import type { Investments } from "@/modules/investments/application/investments";
import type { Planning } from "@/modules/planning/application/planning";
import type { Ledger } from "@/modules/transactions/application/ledger";
import type { ImportBatch, Label } from "@/modules/transactions/domain/ledger";
import { currentEntityStore } from "./private-query-client";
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
export type PlanningSummaryQueryResult = Awaited<
  ReturnType<Planning["summary"]>
>;
export type PlanningPageQueryResults = {
  agenda: Awaited<ReturnType<Planning["agendaPage"]>>;
  budgets: Awaited<ReturnType<Planning["budgetsPage"]>>;
  envelopes: Awaited<ReturnType<Planning["envelopesPage"]>>;
  goals: Awaited<ReturnType<Planning["goalsPage"]>>;
  projection: Awaited<ReturnType<Planning["projectionPage"]>>;
};
export type OverviewPageQueryResult = Awaited<ReturnType<Overview["page"]>>;
export type InvestmentsHomeQueryResult = Awaited<
  ReturnType<Investments["home"]>
> & {
  marketConfigured: boolean;
};
export type InvestmentsNetWorthQueryResult = Awaited<
  ReturnType<Investments["netWorthPage"]>
>;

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

export function usePlanningSummaryQuery() {
  return useQuery({
    queryKey: privateQueryKeys.planningSummary,
    queryFn: () =>
      privateJson<PlanningSummaryQueryResult>("/api/planning/summary"),
  });
}

export function usePlanningPageQuery<K extends keyof PlanningPageQueryResults>(
  section: K,
  query: string,
) {
  const key = privateQueryKeys.planningPage(section, query);
  return useQuery({
    queryKey: key,
    queryFn: () =>
      privateJson<PlanningPageQueryResults[K]>(
        `/api/planning/pages/${section}${key[4] ? `?${key[4]}` : ""}`,
      ),
  });
}

export function useOverviewPageQuery(query: string) {
  const key = privateQueryKeys.overview(query);
  return useQuery({
    queryKey: key,
    queryFn: () =>
      privateJson<OverviewPageQueryResult>(
        `/api/overview/page${key[2] ? `?${key[2]}` : ""}`,
      ),
  });
}

export function useInvestmentsHomeQuery() {
  return useQuery({
    queryKey: privateQueryKeys.investmentsHome,
    queryFn: () =>
      privateJson<InvestmentsHomeQueryResult>("/api/investments/home"),
  });
}

export function useInvestmentsNetWorthQuery() {
  return useQuery({
    queryKey: privateQueryKeys.investmentsNetWorth,
    queryFn: () =>
      privateJson<InvestmentsNetWorthQueryResult>(
        "/api/investments/net-worth/page",
      ),
  });
}

/**
 * After the server confirms a write. Screens on entities catch up through the change feed (writes
 * through `useMutation` already applied their own answer); the others refresh their reads.
 */
export async function invalidatePrivateMutation(
  client: ReturnType<typeof useQueryClient>,
  path: string,
  method: string,
  body?: unknown,
) {
  const entities = currentEntityStore();
  await Promise.all([
    privateMutationResources(path, method, body).length && entities
      ? entities.catchUp()
      : undefined,
    ...privateMutationResources(path, method, body).map(async (resource) => {
      const queryKey = ["private", ...resource.split("/")];
      // Inactive results would otherwise flash old financial values on revisit.
      client.removeQueries({
        queryKey,
        predicate: (query) => !query.isActive(),
      });
      await client.invalidateQueries({ queryKey, refetchType: "active" });
    }),
  ]);
}

export { privateQueryKeys } from "./private-query-keys";
