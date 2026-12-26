import type { CurrencyCode } from "@/modules/currencies/domain/fx";
/** Account identification only. Movements belong to the ledger; balances remain pending. */
export const accountTypes = [
  "checking",
  "savings",
  "payment",
  "cash",
  "investment",
  "liability",
] as const;
export type AccountType = (typeof accountTypes)[number];
/** Accounts people pay daily expenses from; savings and investments are not free to spend. */
export const dailyAccounts: ReadonlySet<AccountType> = new Set([
  "checking",
  "payment",
  "cash",
]);

export interface AccountDetails {
  nickname: string;
  institutionId: string | null;
  type: AccountType;
  currency: CurrencyCode;
  favorite: boolean;
  /** Final digits only, used to tell apart accounts of one institution. Never the full number. */
  maskedIdentifier?: string | null;
}

/** What is stored and synced for an account, besides its id and version. */
export interface AccountRecord extends AccountDetails {
  archived: boolean;
  /** Manual position in lists; ties fall back to the nickname. */
  sortOrder?: number;
}

export interface Account extends AccountDetails {
  readonly id: string;
  readonly tenantId: string;
  archived: boolean;
  version: number;
  /** Manual position in lists; ties fall back to the nickname. */
  sortOrder?: number;
}

export type AccountView = Omit<Account, "tenantId" | "sortOrder"> & {
  sortOrder: number;
};

export function presentAccount(account: Account): AccountView {
  return {
    id: account.id,
    nickname: account.nickname,
    institutionId: account.institutionId,
    type: account.type,
    currency: account.currency,
    favorite: account.favorite,
    maskedIdentifier: account.maskedIdentifier ?? null,
    sortOrder: account.sortOrder ?? 0,
    archived: account.archived,
    version: account.version,
  };
}
