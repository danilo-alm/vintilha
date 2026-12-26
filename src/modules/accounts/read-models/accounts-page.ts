import { sharesOf } from "@/modules/transactions/domain/shares";
import {
  dailyAccounts,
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
import type { StatementComparison } from "@/modules/balances/domain/balance";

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
  statement?: StatementComparison | null;
}

/** What the accounts are for: each group is a card of the page and a part of the bar. */
export const accountGroups = ["daily", "saved", "broker", "debt"] as const;
export type AccountGroup = (typeof accountGroups)[number];
const groupOf = (type: AccountType): AccountGroup =>
  dailyAccounts.has(type)
    ? "daily"
    : type === "investment"
      ? "broker"
      : type === "liability"
        ? "debt"
        : "saved";

/**
 * The accounts collection screen: the accounts of the chosen tab in display order, with their
 * balances and the consolidated total. Accounts without a balance or without a known rate are
 * counted and flagged, never added as zero (D-37 is presentation only).
 */
export function accountsPage<A extends ListedAccount, S extends AccountBalance>(
  accounts: readonly A[],
  summaries: readonly S[],
  options: {
    archived: boolean;
    /** What goals keep in each account, when they are known. */
    kept?: readonly { accountId: string; reserved: string }[];
  },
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
  const amountOf = (own: readonly A[]) => {
    const ids = new Set(own.map(({ id }) => id));
    const values = known.filter((item) => ids.has(item.accountId));
    return values.length
      ? values
          .reduce((sum, item) => sum.plus(item.presentation!), new Money(0))
          .toFixed(2)
      : null;
  };
  const keptIn = (own: readonly A[]) => {
    const ids = new Set(own.map(({ id }) => id));
    const total = (options.kept ?? [])
      .filter((item) => ids.has(item.accountId))
      .reduce((sum, item) => sum.plus(item.reserved), new Money(0));
    return total.isZero() ? null : total.toFixed(2);
  };
  const groups = accountGroups
    .map((key) => {
      const own = list.filter(({ type }) => groupOf(type) === key);
      return {
        key,
        accounts: own,
        /** Null while none of its accounts has a known balance. */
        amount: amountOf(own),
        kept: keptIn(own),
      };
    })
    .filter((group) => group.accounts.length > 0);
  const shares = sharesOf(
    Object.fromEntries(groups.map(({ key, amount }) => [key, amount])),
  );
  return {
    list,
    /** Each group with its part of the total; a debt has a value and no part. */
    groups: groups.map((group) => ({
      ...group,
      share: shares[group.key] ?? 0,
    })),
    /** Accounts whose last bank statement does not match, and by how much. */
    unmatched: list.flatMap((account) => {
      const { statement, currency } = byAccount.get(account.id) ?? {};
      return statement?.difference &&
        (statement.result === "above" || statement.result === "below")
        ? [
            {
              account,
              currency: currency!,
              bank: statement.amount,
              difference: new Money(statement.difference).abs().toFixed(2),
              result: statement.result,
            },
          ]
        : [];
    }),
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
