"use client";

import type { AccountView } from "@/modules/accounts/domain/account";
import type { AttachmentItem } from "./attachments-panel";
import type { EntryFormRecord } from "./entry-form";
import type {
  Label,
  EntryDetails,
  EntryView,
  PaymentMethod,
} from "../domain/ledger";
import type { ledgerQuery } from "../read-models/query";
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
    origin: {
      method?: PaymentMethod | null;
      original: Pick<EntryDetails, "payee" | "description">;
    };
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
    Pick<AccountView, "id" | "nickname" | "institutionId" | "currency" | "type">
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
  related: {
    by: "payee" | "category";
    name: string;
    month: string | null;
    result: ReturnType<typeof ledgerQuery>;
  } | null;
  backHref: string;
};

export { useEntryDetail } from "@/lib/entity-selectors";
