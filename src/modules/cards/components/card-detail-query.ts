"use client";

import { useQuery } from "@tanstack/react-query";
import { PrivateQueryError } from "@/lib/private-query";
import type { Cards } from "../application/cards";
import type { Invoice } from "../domain/card";

type CardInvoiceView = Awaited<ReturnType<Cards["invoices"]>>;

type CardDetailInvoice = Omit<Invoice, "payments"> & {
  payments: Array<
    Pick<Invoice["payments"][number], "entryId" | "date" | "amount">
  >;
};

export type CardDetailQueryResult = Omit<
  CardInvoiceView,
  "card" | "invoices" | "charges"
> & {
  card: Omit<
    CardInvoiceView["card"],
    "connectionReference" | "connectionImports"
  >;
  invoices: CardDetailInvoice[];
  charges: Array<Omit<CardInvoiceView["charges"][number], "requestId">>;
  accounts: Array<{ id: string; nickname: string }>;
  categories: Array<{ id: string; name: string }>;
};

export class CardDetailQueryError extends PrivateQueryError {
  constructor(status: number, code: string | null) {
    super(status, code);
  }
}

export const cardDetailQueryKey = (id: string) =>
  ["private", "cards", "detail", id] as const;

async function loadCardDetail(id: string): Promise<CardDetailQueryResult> {
  const response = await fetch(`/api/cards/${encodeURIComponent(id)}/page`, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new CardDetailQueryError(
      response.status,
      typeof body?.error === "string" ? body.error : null,
    );
  }
  return response.json() as Promise<CardDetailQueryResult>;
}

export function useCardDetailQuery(id: string) {
  return useQuery({
    queryKey: cardDetailQueryKey(id),
    queryFn: () => loadCardDetail(id),
    enabled: Boolean(id),
  });
}
