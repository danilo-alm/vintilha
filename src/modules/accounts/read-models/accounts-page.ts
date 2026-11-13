import {
  presentAccount,
  type Account,
  type AccountRecord,
} from "../domain/account";
import {
  presentationCurrency,
  type CurrencyCode,
} from "@/modules/currencies/domain/fx";
import { Money } from "@/modules/transactions/domain/ledger";

interface ListedAccount {
  id: string;
  archived: boolean;
  favorite: boolean;
  sortOrder: number;
}
interface AccountBalance {
  accountId: string;
  balance: string | null;
  presentation: string | null;
  currency: CurrencyCode;
}

/**
 * The accounts collection screen: the accounts of the chosen tab in display order, with their
 * balances and the consolidated total. Accounts without a balance or without a known rate are
 * counted and flagged, never added as zero (D-37 is presentation only).
 */
export function accountsPage<A extends ListedAccount, S extends AccountBalance>(
  accounts: readonly A[],
  summaries: readonly S[],
  options: { archived: boolean },
) {
  const filtered = accounts.filter(
    (account) => account.archived === options.archived,
  );
  const list = [...filtered].sort(
    filtered.some((account) => account.sortOrder > 0)
      ? (a, b) => Number(a.sortOrder === 0) - Number(b.sortOrder === 0)
      : (a, b) => Number(b.favorite) - Number(a.favorite),
  );
  const byAccount = new Map(summaries.map((item) => [item.accountId, item]));
  const shown = list.map((account) => byAccount.get(account.id));
  const known = shown.filter(
    (item): item is S => !!item && item.presentation !== null,
  );
  const withoutRate = shown.filter(
    (item): item is S => !!item?.balance && !item.presentation,
  );
  return {
    list,
    summaryOf: (id: string) => byAccount.get(id),
    /** Sum of the known balances in the presentation currency; null when none is known. */
    total: known.length
      ? known
          .reduce((sum, item) => sum.plus(item.presentation!), new Money(0))
          .toFixed(2)
      : null,
    /** Accounts of the tab still without a calculated balance. */
    missing: shown.filter((item) => !item?.balance).length,
    /** Foreign accounts with a balance but no rate: left out of the total. */
    withoutRate: withoutRate.length,
    missingCurrencies: [...new Set(withoutRate.map((item) => item.currency))],
    hasConverted: known.some((item) => item.currency !== presentationCurrency),
  };
}

/** Accounts as the lists show them: manual order first, then by nickname. */
export function accountList(
  accounts: readonly (
    Account | (AccountRecord & { id: string; version: number })
  )[],
) {
  return accounts
    .map((account) => presentAccount({ tenantId: "", ...account } as Account))
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder || a.nickname.localeCompare(b.nickname),
    );
}
