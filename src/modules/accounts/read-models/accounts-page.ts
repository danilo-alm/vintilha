import { sharesOf } from "@/modules/transactions/domain/shares";
import {
  presentAccount,
  type Account,
  type AccountRecord,
  type AccountType,
} from "../domain/account";
import {
  presentationCurrency,
  type CurrencyCode,
} from "@/modules/currencies/domain/fx";
import { Money } from "@/modules/transactions/domain/ledger";

interface ListedAccount {
  id: string;
  type: AccountType;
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
  const sumOf = (belongs: (type: AccountType) => boolean) => {
    const own = new Set(
      list.filter(({ type }) => belongs(type)).map(({ id }) => id),
    );
    return known
      .filter((item) => own.has(item.accountId))
      .reduce((sum, item) => sum.plus(item.presentation!), new Money(0));
  };
  const parts = {
    cash: sumOf((type) => type !== "investment" && type !== "liability"),
    investment: sumOf((type) => type === "investment"),
    liability: sumOf((type) => type === "liability"),
  };
  const partShares = sharesOf({
    cash: parts.cash.toFixed(2),
    investment: parts.investment.toFixed(2),
    liability: parts.liability.toFixed(2),
  });
  const shares = sharesOf(
    Object.fromEntries(
      known.map((item) => [item.accountId, item.presentation]),
    ),
  );
  return {
    list,
    /** Part of the total held by each known positive balance, from the largest to the smallest. */
    composition: Object.entries(shares)
      .filter(([, share]) => share > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([id, share]) => ({ id, share })),
    summaryOf: (id: string) => byAccount.get(id),
    /** Sum of the known balances in the presentation currency; null when none is known. */
    total: known.length
      ? known
          .reduce((sum, item) => sum.plus(item.presentation!), new Money(0))
          .toFixed(2)
      : null,
    /**
     * What forms the total when it is not only cash: net worth shows the same cash, and counts
     * investment and debt accounts in other lines. A debt has no share of the bar, only its value.
     * Empty when the total is all cash.
     */
    parts:
      parts.investment.isZero() && parts.liability.isZero()
        ? []
        : (["cash", "investment", "liability"] as const)
            .filter((key) => key === "cash" || !parts[key].isZero())
            .map((key) => ({
              key,
              amount: parts[key].toFixed(2),
              share: partShares[key],
            })),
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
