import { ApplicationFailure } from "@/modules/access/contracts/failures";
import type { AccountDetails, AccountRecord } from "../domain/account";

const subject = (id: string) =>
  ({ collection: "accounts.accounts", id }) as const;

/** Every change writes the optional fields explicitly, as they are read back. */
const normalized = (current: AccountRecord): AccountRecord => ({
  ...current,
  maskedIdentifier: current.maskedIdentifier ?? null,
  sortOrder: current.sortOrder ?? 0,
});

/** A new account starts active, after the ordered ones. */
export function newAccount(details: AccountDetails): AccountRecord {
  return { ...details, archived: false };
}

/** Existing movements are denominated in the account's currency: editing never changes it. */
export function editAccount(
  current: AccountRecord,
  details: AccountDetails,
): AccountRecord {
  if (current.currency !== details.currency)
    throw new ApplicationFailure("invalid");
  return { ...normalized(current), ...details };
}

export function archiveAccount(
  current: AccountRecord,
  archived: boolean,
): AccountRecord {
  return { ...normalized(current), archived };
}

export function placeAccount(
  current: AccountRecord,
  sortOrder: number,
): AccountRecord {
  return { ...normalized(current), sortOrder };
}

/**
 * The order chosen by the person, as a position for each account. A stale version rejects the
 * whole list, so a reorder never mixes two views of the accounts.
 */
export function orderAccounts(
  current: readonly { id: string; version: number }[],
  order: readonly { id: string; version: number }[],
) {
  for (const item of order) {
    const account = current.find((candidate) => candidate.id === item.id);
    if (!account) throw new ApplicationFailure("notFound");
    if (account.version !== item.version)
      throw new ApplicationFailure("conflict", subject(item.id));
  }
  return order.map((item, index) => ({ ...item, sortOrder: index + 1 }));
}
