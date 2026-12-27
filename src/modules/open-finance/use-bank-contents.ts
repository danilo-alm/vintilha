import { useTranslations } from "next-intl";
import { todayInBrazil } from "@/lib/brazil-date";
import {
  useAccounts,
  useBalances,
  useCardsCollection,
} from "@/lib/entity-selectors";
import { useDayMonth } from "@/lib/use-day-month";
import type { ConnectionLink } from "./read-models/connections";

export interface BankContent {
  id: string;
  kind: ConnectionLink["kind"];
  href: string;
  name: string;
  note: string;
  value: string | null;
  currency?: string;
}

/** The accounts and cards that a bank feeds, with their values; null while they are read. */
export function useBankContents(
  links: readonly ConnectionLink[],
  /** The bank stopped telling: the values are from that day, and each one says so. */
  staleSince: string | null,
): BankContent[] | null {
  const t = useTranslations("Connections");
  const kinds = useTranslations("PersistentAccounts");
  const extras = useTranslations("AccountsExtras");
  const day = useDayMonth();
  const accounts = useAccounts().data;
  const balances = useBalances().data;
  const cards = useCardsCollection(todayInBrazil().slice(0, 7)).data;
  if (!accounts || !balances || !cards) return null;
  return links.flatMap(({ kind, localId, count }): BankContent[] => {
    if (kind === "card") {
      const card = cards.overview.find((item) => item.card.id === localId);
      if (!card) return [];
      const invoice = cards.due.invoices.find(
        (item) => item.cardId === localId,
      );
      return [
        {
          id: localId,
          kind,
          href: `/app/cards/${localId}`,
          name: card.card.nickname,
          note: invoice
            ? t("invoiceDue", { day: day(invoice.due) })
            : staleSince
              ? t("balanceOf", { day: staleSince })
              : t("nothingDue"),
          value: invoice?.amount ?? "0.00",
        },
      ];
    }
    const account = accounts.find((item) => item.id === localId);
    if (!account) return [];
    const summary = balances.find((item) => item.accountId === localId);
    return [
      {
        id: localId,
        kind,
        href: `/app/accounts/${localId}`,
        name: account.nickname,
        note: staleSince
          ? t("balanceOf", { day: staleSince })
          : kind === "investment"
            ? t("count_investment", { count })
            : account.maskedIdentifier
              ? extras("identifierShort", { value: account.maskedIdentifier })
              : kinds(account.type),
        value: summary?.balance ?? null,
        currency: summary?.currency,
      },
    ];
  });
}
