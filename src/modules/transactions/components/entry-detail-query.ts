"use client";

import { useQuery } from "@tanstack/react-query";
import { PrivateQueryError } from "@/lib/private-query";
import type { AccountView } from "@/modules/accounts/domain/account";
import type { AttachmentItem } from "./attachments-panel";
import type { EntryFormRecord } from "./entry-form";
import type { Label, EntryDetails, EntryView } from "../domain/ledger";
import type { CurrencyCode } from "@/modules/currencies/domain/fx";

export type EntryDetailRecord = EntryFormRecord &
  Pick<EntryView, "cardPayment"> & {
    ruleId?: string | null;
    mergedFrom: Pick<
      EntryDetails,
      "amount" | "currency" | "description"
    > | null;
    mergedEnd: Pick<
      EntryView,
      "id" | "description" | "accountId" | "date" | "amount" | "currency"
    > | null;
    origin: { original: Pick<EntryDetails, "payee" | "description"> };
  };

export type EntryLegDetail = {
  accountId: string;
  date: string;
  amount: string;
  currency: CurrencyCode;
  converted: {
    value: string | null;
    rate: string | null;
    rateDate: string | null;
    source: string | null;
  };
};

export type EntryDetailQueryResult = {
  entry: EntryDetailRecord;
  accounts: Array<
    Pick<AccountView, "id" | "nickname" | "institutionId" | "currency">
  >;
  labels: Array<Pick<Label, "id" | "name" | "type" | "icon" | "parentId">>;
  legs: EntryLegDetail[];
  files: AttachmentItem[];
  match: {
    outflowId: string;
    inflowId: string;
    daysApart: number;
  } | null;
  other: Pick<
    EntryView,
    | "id"
    | "version"
    | "description"
    | "accountId"
    | "date"
    | "amount"
    | "currency"
  > | null;
  backHref: string;
};

export class EntryDetailQueryError extends PrivateQueryError {
  constructor(status: number, code: string | null) {
    super(status, code);
  }
}

export const entryDetailQueryKey = (id: string, backQuery: string) =>
  ["private", "ledger", "detail", id, backQuery] as const;

async function loadEntryDetail(id: string, backQuery: string) {
  const query = new URLSearchParams();
  if (backQuery) query.set("back", backQuery);
  const response = await fetch(
    `/api/ledger/entries/${encodeURIComponent(id)}/page${query.size ? `?${query}` : ""}`,
    { credentials: "same-origin", cache: "no-store" },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new EntryDetailQueryError(
      response.status,
      typeof body?.error === "string" ? body.error : null,
    );
  }
  return response.json() as Promise<EntryDetailQueryResult>;
}

export function useEntryDetailQuery(id: string, backQuery: string) {
  return useQuery({
    queryKey: entryDetailQueryKey(id, backQuery),
    queryFn: () => loadEntryDetail(id, backQuery),
    enabled: Boolean(id),
  });
}
