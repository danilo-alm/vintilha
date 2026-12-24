import type { Account } from "@/modules/accounts/domain/account";
import { ApplicationFailure } from "@/modules/access/contracts/failures";
import { createSchema } from "../contracts/validation";
import type { EntryDetails } from "../domain/ledger";

export type EntryAccount = Pick<Account, "id" | "currency">;

/** Each end of a movement names an account of the person, in the currency of that account. */
export function checkEntryAccounts(
  accounts: readonly EntryAccount[],
  details: EntryDetails,
) {
  for (const id of [details.accountId, details.destinationAccountId]) {
    if (!id) continue;
    const account = accounts.find((item) => item.id === id);
    if (!account) throw new ApplicationFailure("notFound");
    const expected =
      id === details.destinationAccountId
        ? (details.destinationCurrency ?? details.currency)
        : details.currency;
    if (account.currency !== expected) throw new ApplicationFailure("invalid");
  }
}

/** A movement another module writes obeys the same rules as one typed by the person. */
export function movementOf(
  accounts: readonly EntryAccount[],
  requestId: string,
  details: EntryDetails,
): EntryDetails {
  const parsed = createSchema.safeParse({ requestId, details });
  if (!parsed.success) throw new ApplicationFailure("invalid");
  const movement = parsed.data.details as EntryDetails;
  checkEntryAccounts(accounts, movement);
  return movement;
}
